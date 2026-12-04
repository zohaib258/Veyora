import { afterEach, expect, it, vi } from 'vitest';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.resetModules();
});

it('does not make a network request when production API configuration is missing', async () => {
  vi.stubEnv('NODE_ENV', 'production');
  vi.stubEnv('NEXT_PUBLIC_API_URL', '');
  vi.resetModules();
  const { apiRequest, API_BASE_URL } = await import('../src/lib/api');
  const fetchSpy = vi.fn();
  vi.stubGlobal('fetch', fetchSpy);
  expect(API_BASE_URL).toBe('');
  await expect(apiRequest('/auth/me')).rejects.toMatchObject({
    status: 0,
    message: 'The Veyora API is not configured.',
  });
  expect(fetchSpy).not.toHaveBeenCalled();
});
