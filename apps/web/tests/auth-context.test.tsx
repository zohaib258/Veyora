// @vitest-environment jsdom
/**
 * Auth bootstrap tests: React StrictMode must not duplicate the refresh
 * request, and public pages must not probe for a session without a hint.
 */

import { StrictMode, act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider, useAuth } from '../src/lib/auth-context';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const testUser = {
  id: 'user-1',
  email: 'user@example.test',
  firstName: 'Test',
  lastName: 'User',
  isEmailVerified: true,
  mfaEnabled: false,
  roles: ['CUSTOMER'],
};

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

function Probe() {
  const { status, user, enterAdminPreview, exitAdminPreview } = useAuth();
  return (
    <div>
      <span data-testid="status">{`${status}:${user?.email ?? ''}`}</span>
      <button aria-label="Enter preview" onClick={enterAdminPreview} />
      <button aria-label="Exit preview" onClick={exitAdminPreview} />
    </div>
  );
}

let container: HTMLDivElement;
let root: Root | null = null;

async function renderProvider(): Promise<void> {
  root = createRoot(container);
  await act(async () => {
    root!.render(
      <StrictMode>
        <AuthProvider>
          <Probe />
        </AuthProvider>
      </StrictMode>,
    );
  });
}

async function waitForText(expected: string): Promise<void> {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 5));
    });
    if (container.textContent === expected) {
      return;
    }
  }
  throw new Error(`Timed out waiting for "${expected}"; got "${container.textContent}"`);
}

beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
  window.sessionStorage.clear();
  window.history.replaceState({}, '', '/account');
  document.cookie = 'veyora_has_session=; Max-Age=0; path=/';
});

afterEach(async () => {
  if (root) {
    await act(async () => {
      root?.unmount();
    });
    root = null;
  }
  container.remove();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('Admin preview lifecycle', () => {
  it('clears the development preview identity and flag on exit without calling auth', async () => {
    vi.stubEnv('NODE_ENV', 'development');
    window.history.replaceState({}, '', '/shop/sample');
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    await renderProvider();
    await waitForText('anonymous:');
    await act(async () =>
      container.querySelector<HTMLButtonElement>('[aria-label="Enter preview"]')?.click(),
    );
    await waitForText('authenticated:preview.admin@veyora.local');
    expect(window.sessionStorage.length).toBe(1);
    await act(async () =>
      container.querySelector<HTMLButtonElement>('[aria-label="Exit preview"]')?.click(),
    );
    await waitForText('anonymous:');
    expect(window.sessionStorage.length).toBe(0);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('ignores stored preview flags and entry attempts in production', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    window.history.replaceState({}, '', '/shop');
    window.sessionStorage.setItem('veyora_admin_preview_v1', '1');
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    await renderProvider();
    await waitForText('anonymous:');
    await act(async () =>
      container.querySelector<HTMLButtonElement>('[aria-label="Enter preview"]')?.click(),
    );
    await waitForText('anonymous:');
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('AuthProvider bootstrap', () => {
  it('performs exactly one refresh under React StrictMode', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/auth/refresh')) {
        return jsonResponse({ accessToken: 'access-token' });
      }
      if (url.endsWith('/auth/me')) {
        return jsonResponse(testUser);
      }
      throw new Error(`Unexpected request: ${url}`);
    });
    vi.stubGlobal('fetch', fetchMock);

    await renderProvider();
    await waitForText(`authenticated:${testUser.email}`);

    const refreshCalls = fetchMock.mock.calls.filter(([input]) =>
      String(input).endsWith('/auth/refresh'),
    );
    expect(refreshCalls).toHaveLength(1);
  });

  it('skips refresh on a public page when no session hint exists', async () => {
    window.history.replaceState({}, '', '/verify-email');
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    await renderProvider();
    await waitForText('anonymous:');

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('bootstraps on a public page when the session hint exists', async () => {
    window.history.replaceState({}, '', '/verify-email');
    document.cookie = 'veyora_has_session=1; path=/';
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/auth/refresh')) {
        return jsonResponse({ accessToken: 'access-token' });
      }
      if (url.endsWith('/auth/me')) {
        return jsonResponse(testUser);
      }
      throw new Error(`Unexpected request: ${url}`);
    });
    vi.stubGlobal('fetch', fetchMock);

    await renderProvider();
    await waitForText(`authenticated:${testUser.email}`);

    expect(
      fetchMock.mock.calls.filter(([input]) => String(input).endsWith('/auth/refresh')),
    ).toHaveLength(1);
  });
});
