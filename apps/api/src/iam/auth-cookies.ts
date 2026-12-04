/**
 * Veyora Auth Cookie Utilities
 * Refresh tokens travel as HttpOnly, Secure, SameSite=Strict cookies scoped to
 * /api/v1/auth (ADR-024). A non-HttpOnly CSRF cookie enables the double-submit
 * check on the refresh endpoint. A non-secret session-hint cookie lets the
 * storefront skip silent refresh on public pages when no session exists.
 */

import { createHash } from 'node:crypto';
import type { Response } from 'express';
import {
  CSRF_COOKIE_NAME,
  REFRESH_COOKIE_NAME,
  REFRESH_COOKIE_PATH,
  SESSION_HINT_COOKIE_NAME,
  SESSION_HINT_COOKIE_PATH,
} from './iam.constants';

interface CookieMeta {
  ipAddress?: string;
  userAgent?: string;
}

function isProduction(): boolean {
  return process.env['NODE_ENV'] === 'production';
}

export function csrfForRefresh(rawToken: string): string {
  return createHash('sha256').update('veyora-csrf-v1:').update(rawToken).digest('base64url');
}

export function setRefreshCookies(res: Response, rawToken: string, _meta?: CookieMeta): void {
  const maxAge = 7 * 24 * 60 * 60 * 1000; // SECURITY.md §4: 7-day TTL
  res.cookie(REFRESH_COOKIE_NAME, rawToken, {
    httpOnly: true,
    secure: isProduction(),
    sameSite: 'strict',
    path: REFRESH_COOKIE_PATH,
    maxAge,
  });
  res.cookie(CSRF_COOKIE_NAME, csrfForRefresh(rawToken), {
    httpOnly: false,
    secure: isProduction(),
    sameSite: 'strict',
    path: '/',
    maxAge,
  });
  // Readable by the storefront (no token material); same lifetime as the session.
  res.cookie(SESSION_HINT_COOKIE_NAME, '1', {
    httpOnly: false,
    secure: isProduction(),
    sameSite: 'strict',
    path: SESSION_HINT_COOKIE_PATH,
    maxAge,
  });
}

export function clearRefreshCookies(res: Response): void {
  res.clearCookie(REFRESH_COOKIE_NAME, { path: REFRESH_COOKIE_PATH });
  res.clearCookie(CSRF_COOKIE_NAME, { path: '/' });
  res.clearCookie(SESSION_HINT_COOKIE_NAME, { path: SESSION_HINT_COOKIE_PATH });
}

export function readRefreshCookie(cookies: Record<string, string> | undefined): string | undefined {
  const token = cookies?.[REFRESH_COOKIE_NAME];
  return typeof token === 'string' && token.length > 0 ? token : undefined;
}
