/**
 * Veyora Web API Client Tests (Phase 3)
 * Access tokens stay in memory, refresh is single-flight, concurrent 401
 * retries share one rotation, and a stale failure cannot clobber a newer
 * successful login (ADR-024).
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  API_BASE_URL,
  ApiError,
  apiRequest,
  getAccessToken,
  setAccessToken,
  setUnauthorizedHandler,
  tryRefresh,
} from '../src/lib/api';

function jsonResponse<T>(data: T, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => ({
      success: status >= 200 && status < 300,
      statusCode: status,
      message: status >= 200 && status < 300 ? 'ok' : 'request failed',
      data,
    }),
  } as Response;
}

function errorResponse(status: number, message = 'Unauthorized'): Response {
  return {
    ok: false,
    status,
    json: async () => ({
      success: false,
      statusCode: status,
      message,
      data: null,
    }),
  } as Response;
}

function refreshCalls(fetchMock: ReturnType<typeof vi.fn>): number {
  return fetchMock.mock.calls.filter(([input]) => String(input).endsWith('/auth/refresh')).length;
}

beforeEach(() => {
  setAccessToken(null);
  setUnauthorizedHandler(null);
});

afterEach(() => {
  setAccessToken(null);
  setUnauthorizedHandler(null);
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('Web API client', () => {
  it('keeps the access token in memory only', () => {
    expect(getAccessToken()).toBeNull();
    setAccessToken('token-123');
    expect(getAccessToken()).toBe('token-123');
    setAccessToken(null);
    expect(getAccessToken()).toBeNull();
  });

  it('exposes status, message and details through ApiError', () => {
    const error = new ApiError(403, 'Forbidden operation.', [{ field: 'code', issue: 'Invalid' }]);
    expect(error).toBeInstanceOf(Error);
    expect(error.status).toBe(403);
    expect(error.message).toBe('Forbidden operation.');
    expect(error.details?.[0]?.field).toBe('code');
  });

  it('shares one refresh request across concurrent tryRefresh callers', async () => {
    let resolveRefresh!: (value: Response) => void;
    const fetchMock = vi.fn(
      () =>
        new Promise<Response>((resolve) => {
          resolveRefresh = resolve;
        }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const first = tryRefresh();
    const second = tryRefresh();
    expect(fetchMock).toHaveBeenCalledTimes(1);

    resolveRefresh(jsonResponse({ accessToken: 'fresh-token' }));
    await expect(first).resolves.toBe(true);
    await expect(second).resolves.toBe(true);
    expect(getAccessToken()).toBe('fresh-token');

    fetchMock.mockResolvedValueOnce(jsonResponse({ accessToken: 'next-token' }));
    await expect(tryRefresh()).resolves.toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(getAccessToken()).toBe('next-token');
  });

  it('shares one refresh across concurrent 401 retries', async () => {
    let refreshStarted = false;
    let resolveRefresh!: (value: Response) => void;
    let protectedAttempts = 0;

    const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith('/auth/refresh')) {
        refreshStarted = true;
        return new Promise<Response>((resolve) => {
          resolveRefresh = resolve;
        });
      }

      protectedAttempts += 1;
      const headers = (init?.headers ?? {}) as Record<string, string>;
      if (headers.authorization === 'Bearer refreshed') {
        return Promise.resolve(jsonResponse({ url }));
      }
      return Promise.resolve(errorResponse(401));
    });
    vi.stubGlobal('fetch', fetchMock);

    const first = apiRequest<{ url: string }>('/one');
    const second = apiRequest<{ url: string }>('/two');

    await vi.waitFor(() => {
      expect(refreshStarted).toBe(true);
      expect(protectedAttempts).toBe(2);
    });
    // Let both 401 handlers join the in-flight refresh before it resolves.
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(refreshCalls(fetchMock)).toBe(1);

    resolveRefresh(jsonResponse({ accessToken: 'refreshed' }));

    await expect(first).resolves.toEqual({ url: `${API_BASE_URL}/one` });
    await expect(second).resolves.toEqual({ url: `${API_BASE_URL}/two` });
    expect(refreshCalls(fetchMock)).toBe(1);
    expect(getAccessToken()).toBe('refreshed');
  });

  it('does not clear a token set by a successful login when a refresh fails', async () => {
    let rejectRefresh!: (reason?: unknown) => void;
    const fetchMock = vi.fn(
      () =>
        new Promise<Response>((_resolve, reject) => {
          rejectRefresh = reject;
        }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const pending = tryRefresh();
    setAccessToken('login-token');
    rejectRefresh(new Error('network unavailable'));

    await expect(pending).resolves.toBe(false);
    expect(getAccessToken()).toBe('login-token');
  });

  it('does not sign the user out when a login wins a race with a failed 401 refresh', async () => {
    let rejectRefresh!: (reason?: unknown) => void;
    const fetchMock = vi.fn((input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/auth/refresh')) {
        return new Promise<Response>((_resolve, reject) => {
          rejectRefresh = reject;
        });
      }
      return Promise.resolve(errorResponse(401));
    });
    vi.stubGlobal('fetch', fetchMock);

    const unauthorized = vi.fn();
    setUnauthorizedHandler(unauthorized);

    const pending = apiRequest('/protected');
    await vi.waitFor(() => expect(refreshCalls(fetchMock)).toBe(1));

    setAccessToken('login-token');
    rejectRefresh(new Error('network unavailable'));

    await expect(pending).rejects.toMatchObject({ status: 401 });
    expect(getAccessToken()).toBe('login-token');
    expect(unauthorized).not.toHaveBeenCalled();
  });

  it('clears the access token when a failed refresh owns the auth state', async () => {
    const fetchMock = vi.fn(() => Promise.reject(new Error('network unavailable')));
    vi.stubGlobal('fetch', fetchMock);

    await expect(tryRefresh()).resolves.toBe(false);
    expect(getAccessToken()).toBeNull();
  });

  it('uses the Web Locks API to serialize refreshes across tabs', async () => {
    const request = vi.fn(
      async (_name: string, callback: () => Promise<unknown>): Promise<unknown> => callback(),
    );
    vi.stubGlobal('navigator', { locks: { request } });
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ accessToken: 'locked-token' }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(tryRefresh()).resolves.toBe(true);
    expect(request).toHaveBeenCalledWith('veyora:auth:refresh', expect.any(Function));
    expect(getAccessToken()).toBe('locked-token');
  });

  it('falls back safely when Web Locks is unavailable', async () => {
    vi.stubGlobal('navigator', {});
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ accessToken: 'fallback-token' }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(tryRefresh()).resolves.toBe(true);
    expect(getAccessToken()).toBe('fallback-token');
  });
});
