/**
 * Veyora Web API Client (Phase 3)
 * - Bearer access token kept in memory only (never localStorage).
 * - Refresh token lives in an HttpOnly cookie, so every request uses
 *   credentials: 'include'.
 * - A 401 triggers exactly one silent refresh + retry (session rotation).
 * - Errors surface as ApiError with the standard envelope message.
 */

export const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api/v1';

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

let accessToken: string | null = null;
let unauthorizedHandler: (() => void) | null = null;

export function setAccessToken(token: string | null): void {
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
  /** Attach the bearer token and attempt silent refresh on 401 (default true). */
  auth?: boolean;
}

async function rawRequest<T>(path: string, options: RequestOptions): Promise<T> {
  const headers: Record<string, string> = { accept: 'application/json' };
  if (options.body !== undefined) {
    headers['content-type'] = 'application/json';
  }
  if (options.auth !== false && accessToken) {
    headers.authorization = `Bearer ${accessToken}`;
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method: options.method ?? 'GET',
      headers,
      credentials: 'include',
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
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

/** Silent rotation: exchanges the refresh cookie for a new access token. */
export async function tryRefresh(): Promise<boolean> {
  try {
    const data = await rawRequest<{ accessToken: string }>('/auth/refresh', {
      method: 'POST',
      auth: false,
    });
    setAccessToken(data.accessToken);
    return true;
  } catch {
    setAccessToken(null);
    return false;
  }
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  try {
    return await rawRequest<T>(path, options);
  } catch (error) {
    if (error instanceof ApiError && error.status === 401 && options.auth !== false) {
      const refreshed = await tryRefresh();
      if (refreshed) {
        return rawRequest<T>(path, options);
      }
      setAccessToken(null);
      unauthorizedHandler?.();
    }
    throw error;
  }
}
