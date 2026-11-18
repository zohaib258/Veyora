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

export interface AuthUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  phoneNumber?: string | null;
  isEmailVerified: boolean;
  mfaEnabled: boolean;
  roles: string[];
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
  login: (
    email: string,
    password: string,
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
]);

function isPublicPath(pathname: string): boolean {
  return PUBLIC_PATHS.has(pathname);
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
  const authEpochRef = useRef(0);
  const bootstrapRef = useRef<BootstrapState | null>(null);

  const fetchMe = useCallback(async () => apiRequest<AuthUser>('/auth/me'), []);

  const loadMe = useCallback(async () => {
    const epochAtStart = authEpochRef.current;
    const me = await fetchMe();
    // A logout (or another auth transition) while /auth/me was in flight owns
    // the newer state; do not resurrect an old session.
    if (authEpochRef.current !== epochAtStart) {
      return;
    }
    setUser(me);
    setStatus('authenticated');
  }, [fetchMe]);

  useEffect(() => {
    let cancelled = false;

    if (!bootstrapRef.current) {
      bootstrapRef.current = {
        epoch: authEpochRef.current,
        promise: (async () => {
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
        setUser(me);
        setStatus('authenticated');
      } else {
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
      authEpochRef.current += 1;
      setUser(null);
      setStatus('anonymous');
    });
    return () => setUnauthorizedHandler(null);
  }, []);

  const login = useCallback(
    async (email: string, password: string) => {
      const result = await apiRequest<LoginResponse>('/auth/login', {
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
    [loadMe],
  );

  const completeMfa = useCallback(
    async (challengeToken: string, code: string) => {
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
    [loadMe],
  );

  const logout = useCallback(async () => {
    // Invalidate any in-flight bootstrap or /auth/me response immediately.
    authEpochRef.current += 1;
    try {
      await apiRequest('/auth/logout', { method: 'POST', auth: false });
    } finally {
      setAccessToken(null);
      setUser(null);
      setStatus('anonymous');
    }
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({ user, status, login, completeMfa, logout, refreshUser: loadMe }),
    [user, status, login, completeMfa, logout, loadMe],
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
