/**
 * Veyora Auth Context (Phase 3)
 * Bootstraps the session by silently rotating the refresh cookie, keeps the
 * access token in memory and exposes login/MFA/logout actions to pages.
 *
 * Bootstrap is coordinated so React StrictMode's development-only double
 * effect and concurrent callers share one refresh. Public pages skip the
 * silent refresh when the non-secret session-hint cookie is absent.
 */

'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { apiRequest, setAccessToken, setUnauthorizedHandler, tryRefresh } from './api';
import {
  ADMIN_PREVIEW_USER,
  isAdminPreviewAllowed,
  readAdminPreviewFlag,
  writeAdminPreviewFlag,
} from './admin-preview';

export interface AuthUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  phoneNumber?: string | null;
  isEmailVerified: boolean;
  mfaEnabled: boolean;
  roles: string[];
  sessionMfaVerified?: boolean;
  permissions?: string[];
}

interface LoginResponse {
  accessToken?: string;
  mfaRequired?: boolean;
  challengeToken?: string;
  user?: AuthUser;
}

type Status = 'loading' | 'authenticated' | 'anonymous';

interface AuthContextValue {
  user: AuthUser | null;
  status: Status;
  /** True only while a development-only mock admin identity is active. */
  isAdminPreview: boolean;
  /** Available only in local development; a hard no-op in production builds. */
  enterAdminPreview: () => boolean;
  exitAdminPreview: () => void;
  login: (
    email: string,
    password: string,
    audience?: 'customer' | 'staff',
  ) => Promise<{ mfaRequired: true; challengeToken: string } | { mfaRequired: false }>;
  completeMfa: (challengeToken: string, code: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const SESSION_HINT_COOKIE = 'veyora_has_session';
const PUBLIC_PATHS = new Set([
  '/',
  '/login',
  '/register',
  '/forgot-password',
  '/reset-password',
  '/verify-email',
  '/staff/accept-invitation',
  '/staff/sign-in',
  '/about',
  '/contact',
  '/faq',
  '/shipping-returns',
  '/privacy',
  '/shop',
  '/lifestyle',
  '/cart',
  '/checkout',
  '/wishlist',
  '/orders',
  '/account/profile',
  '/account/addresses',
]);

function isPublicPath(pathname: string): boolean {
  return (
    PUBLIC_PATHS.has(pathname) || pathname.startsWith('/shop/') || pathname.startsWith('/orders/')
  );
}

/** Non-secret marker set by the API with the refresh cookie (no token material). */
function hasSessionHint(): boolean {
  if (typeof document === 'undefined') {
    return false;
  }
  return document.cookie.split(';').some((cookie) => cookie.trim() === `${SESSION_HINT_COOKIE}=1`);
}

interface BootstrapState {
  epoch: number;
  promise: Promise<AuthUser | null>;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [status, setStatus] = useState<Status>('loading');
  const [isAdminPreview, setIsAdminPreview] = useState(false);
  const authEpochRef = useRef(0);
  const bootstrapRef = useRef<BootstrapState | null>(null);

  const fetchMe = useCallback(async () => apiRequest<AuthUser>('/auth/me'), []);

  const clearAdminPreview = useCallback(() => {
    writeAdminPreviewFlag(false);
    setIsAdminPreview(false);
  }, []);

  const exitAdminPreview = useCallback(() => {
    if (!isAdminPreview) return;
    authEpochRef.current += 1;
    clearAdminPreview();
    setAccessToken(null);
    setUser(null);
    setStatus('anonymous');
  }, [clearAdminPreview, isAdminPreview]);

  const enterAdminPreview = useCallback(() => {
    if (!isAdminPreviewAllowed()) return false;
    // Never mix a real access token with the mock preview identity.
    setAccessToken(null);
    writeAdminPreviewFlag(true);
    authEpochRef.current += 1;
    setIsAdminPreview(true);
    setUser(ADMIN_PREVIEW_USER);
    setStatus('authenticated');
    return true;
  }, []);

  const loadMe = useCallback(async () => {
    const epochAtStart = authEpochRef.current;
    const me = await fetchMe();
    // A logout (or another auth transition) while /auth/me was in flight owns
    // the newer state; do not resurrect an old session.
    if (authEpochRef.current !== epochAtStart) {
      return;
    }
    clearAdminPreview();
    setUser(me);
    setStatus('authenticated');
  }, [fetchMe, clearAdminPreview]);

  useEffect(() => {
    let cancelled = false;

    if (!bootstrapRef.current) {
      bootstrapRef.current = {
        epoch: authEpochRef.current,
        promise: (async () => {
          if (readAdminPreviewFlag()) {
            return ADMIN_PREVIEW_USER;
          }
          const pathname = typeof window === 'undefined' ? '/' : window.location.pathname;
          // Never probe for a session on public pages when the browser has no
          // hint of one. Protected pages still bootstrap defensively.
          if (isPublicPath(pathname) && !hasSessionHint()) {
            return null;
          }
          const refreshed = await tryRefresh();
          if (!refreshed) {
            return null;
          }
          try {
            return await fetchMe();
          } catch {
            return null;
          }
        })(),
      };
    }

    const bootstrap = bootstrapRef.current;
    void bootstrap.promise.then((me) => {
      // StrictMode runs this effect twice; only the live invocation and an
      // unchanged auth generation may apply the result.
      if (cancelled || authEpochRef.current !== bootstrap.epoch) {
        return;
      }
      if (me) {
        const preview = me.id === ADMIN_PREVIEW_USER.id && isAdminPreviewAllowed();
        setIsAdminPreview(preview);
        setUser(me);
        setStatus('authenticated');
      } else {
        setIsAdminPreview(false);
        setUser(null);
        setStatus('anonymous');
      }
    });

    return () => {
      cancelled = true;
    };
  }, [fetchMe]);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      if (readAdminPreviewFlag() && isAdminPreviewAllowed()) {
        // Preview identity is local-only; do not clear it on API 401 noise.
        return;
      }
      authEpochRef.current += 1;
      setIsAdminPreview(false);
      setUser(null);
      setStatus('anonymous');
    });
    return () => setUnauthorizedHandler(null);
  }, []);

  const login = useCallback(
    async (email: string, password: string, audience: 'customer' | 'staff' = 'customer') => {
      exitAdminPreview();
      const path = audience === 'staff' ? '/auth/staff/login' : '/auth/login';
      const result = await apiRequest<LoginResponse>(path, {
        method: 'POST',
        body: { email, password },
        auth: false,
      });
      if (result.mfaRequired && result.challengeToken) {
        return { mfaRequired: true as const, challengeToken: result.challengeToken };
      }
      if (result.accessToken) {
        authEpochRef.current += 1;
        setAccessToken(result.accessToken);
      }
      await loadMe();
      return { mfaRequired: false as const };
    },
    [loadMe, exitAdminPreview],
  );

  const completeMfa = useCallback(
    async (challengeToken: string, code: string) => {
      exitAdminPreview();
      const result = await apiRequest<LoginResponse>('/auth/mfa/challenge', {
        method: 'POST',
        body: { challengeToken, code },
        auth: false,
      });
      if (result.accessToken) {
        authEpochRef.current += 1;
        setAccessToken(result.accessToken);
      }
      await loadMe();
    },
    [loadMe, exitAdminPreview],
  );

  const logout = useCallback(async () => {
    // Invalidate any in-flight bootstrap or /auth/me response immediately.
    authEpochRef.current += 1;
    if (isAdminPreview) {
      exitAdminPreview();
      return;
    }
    try {
      await apiRequest('/auth/logout', { method: 'POST', auth: false });
    } finally {
      clearAdminPreview();
      setAccessToken(null);
      setUser(null);
      setStatus('anonymous');
    }
  }, [isAdminPreview, exitAdminPreview, clearAdminPreview]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      status,
      isAdminPreview,
      enterAdminPreview,
      exitAdminPreview,
      login,
      completeMfa,
      logout,
      refreshUser: loadMe,
    }),
    [
      user,
      status,
      isAdminPreview,
      enterAdminPreview,
      exitAdminPreview,
      login,
      completeMfa,
      logout,
      loadMe,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used inside <AuthProvider>.');
  }
  return context;
}
