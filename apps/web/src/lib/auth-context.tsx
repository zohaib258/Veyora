/**
 * Veyora Auth Context (Phase 3)
 * Bootstraps the session by silently rotating the refresh cookie, keeps the
 * access token in memory and exposes login/MFA/logout actions to pages.
 */

'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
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

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [status, setStatus] = useState<Status>('loading');

  const loadMe = useCallback(async () => {
    const me = await apiRequest<AuthUser>('/auth/me');
    setUser(me);
    setStatus('authenticated');
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const refreshed = await tryRefresh();
      if (cancelled) return;
      if (refreshed) {
        try {
          await loadMe();
          return;
        } catch {
          /* fall through to anonymous */
        }
      }
      if (!cancelled) {
        setUser(null);
        setStatus('anonymous');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [loadMe]);

  useEffect(() => {
    setUnauthorizedHandler(() => {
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
        setAccessToken(result.accessToken);
      }
      await loadMe();
    },
    [loadMe],
  );

  const logout = useCallback(async () => {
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
