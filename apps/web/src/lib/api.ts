/**
 * Veyora Web API Client (Phase 3)
 * - Bearer access token kept in memory only (never localStorage).
 * - Refresh token lives in an HttpOnly cookie, so every request uses
 *   credentials: 'include'.
 * - A 401 triggers exactly one silent refresh + retry (session rotation).
 * - Refresh is single-flight within a tab and serialized across tabs with the
 *   Web Locks API where available (ADR-024); the server's strict reuse
 *   detection is never weakened.
 * - Errors surface as ApiError with the standard envelope message.
 */

const localApiUrl = 'http://localhost:4000/api/v1';

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL?.trim().replace(/\/+$/, '') ||
  (process.env.NODE_ENV === 'production' ? '' : localApiUrl);

export interface ApiErrorDetail {
  field?: string;
  issue: string;
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly details?: ApiErrorDetail[],
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

interface Envelope<T> {
  success: boolean;
  statusCode: number;
  message: string;
  data: T;
  details?: ApiErrorDetail[];
}

const REFRESH_LOCK_NAME = 'veyora:auth:refresh';

let accessToken: string | null = null;
let authVersion = 0;
let unauthorizedHandler: (() => void) | null = null;
let refreshInFlight: Promise<boolean> | null = null;

export function setAccessToken(token: string | null): void {
  // Any real auth transition invalidates a refresh that started earlier.
  if (accessToken !== token) {
    authVersion += 1;
  }
  accessToken = token;
}

export function getAccessToken(): string | null {
  return accessToken;
}

export function setUnauthorizedHandler(handler: (() => void) | null): void {
  unauthorizedHandler = handler;
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'DELETE' | 'PATCH' | 'PUT';
  body?: unknown;
  imageBytes?: Blob;
  /** Attach the bearer token and attempt silent refresh on 401 (default true). */
  auth?: boolean;
}

async function rawRequest<T>(path: string, options: RequestOptions): Promise<T> {
  const base =
    typeof window === 'undefined' && API_BASE_URL === '/api/v1' && process.env.VEYORA_API_ORIGIN
      ? process.env.VEYORA_API_ORIGIN + API_BASE_URL
      : API_BASE_URL;
  if (!base) throw new ApiError(0, 'The Veyora API is not configured.');
  const headers: Record<string, string> = { accept: 'application/json' };
  if (options.method && options.method !== 'GET') {
    headers['content-type'] = options.imageBytes ? 'application/octet-stream' : 'application/json';
  }
  if (typeof document !== 'undefined' && (path === '/auth/refresh' || path === '/auth/logout')) {
    const token = document.cookie.split('; ').find((entry) => entry.startsWith('veyora_csrf_v2='));
    if (token) headers['x-csrf-token'] = token.slice('veyora_csrf_v2='.length);
  }
  if (options.auth !== false && accessToken) {
    headers.authorization = `Bearer ${accessToken}`;
  }

  let response: Response;
  try {
    response = await fetch(`${base}${path}`, {
      method: options.method ?? 'GET',
      headers,
      credentials: 'include',
      body:
        options.imageBytes ??
        (options.body !== undefined ? JSON.stringify(options.body) : undefined),
      cache: 'no-store',
    });
  } catch {
    throw new ApiError(0, 'Cannot reach the Veyora API. Is it running?');
  }

  const payload = (await response.json().catch(() => null)) as Envelope<T> | null;
  if (!response.ok || payload?.success === false) {
    throw new ApiError(
      payload?.statusCode ?? response.status,
      payload?.message ?? `Request failed (${response.status})`,
      payload?.details,
    );
  }
  if (!payload) {
    throw new ApiError(response.status, 'The Veyora API returned an empty response.');
  }
  return payload.data;
}

/**
 * Serializes refresh across tabs of the same origin where Web Locks is
 * available. Browsers without it still get in-tab single-flight below; the
 * fallback keeps working exactly as before (best-effort cross-tab safety).
 */
async function withRefreshLock<T>(task: () => Promise<T>): Promise<T> {
  const lockManager =
    typeof navigator !== 'undefined'
      ? (navigator as Navigator & { locks?: LockManager }).locks
      : undefined;
  if (!lockManager?.request) {
    return task();
  }
  // The DOM typings model the callback result imprecisely; the lock manager
  // adopts the callback's promise, so awaiting unwraps the task result.
  const result: unknown = await lockManager.request(REFRESH_LOCK_NAME, () => task());
  return result as T;
}

async function performRefresh(): Promise<boolean> {
  const versionAtStart = authVersion;
  try {
    const data = await withRefreshLock(() =>
      rawRequest<{ accessToken: string }>('/auth/refresh', {
        method: 'POST',
        auth: false,
      }),
    );
    // A login/logout that completed while this request was in flight owns the
    // newer auth state; never overwrite it with a stale refresh result.
    if (authVersion === versionAtStart) {
      setAccessToken(data.accessToken);
    }
    return true;
  } catch {
    // Only clear a token this refresh attempt still owns. A concurrent
    // successful login must survive a failed refresh.
    if (authVersion === versionAtStart) {
      setAccessToken(null);
    }
    return false;
  }
}

/**
 * Silent rotation: exchanges the refresh cookie for a new access token.
 * All concurrent callers share one network request; the promise is cleared
 * only after it settles so a later refresh can start normally.
 */
export function tryRefresh(): Promise<boolean> {
  if (refreshInFlight) {
    return refreshInFlight;
  }

  const pending = performRefresh().finally(() => {
    if (refreshInFlight === pending) {
      refreshInFlight = null;
    }
  });
  refreshInFlight = pending;
  return pending;
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  try {
    return await rawRequest<T>(path, options);
  } catch (error) {
    if (error instanceof ApiError && error.status === 401 && options.auth !== false) {
      const tokenBefore = accessToken;
      const refreshed = await tryRefresh();
      if (refreshed) {
        return rawRequest<T>(path, options);
      }
      // A login that completed while the refresh was in flight owns the newer
      // authenticated state; a stale 401 must not sign the user out.
      if (accessToken === tokenBefore) {
        setAccessToken(null);
        unauthorizedHandler?.();
      } else if (accessToken === null) {
        unauthorizedHandler?.();
      }
    }
    throw error;
  }
}
