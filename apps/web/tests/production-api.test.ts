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

it.each([
  ['browser', {}, '/api/v1/storefront/markets'],
  ['server', undefined, 'https://api.example.test/api/v1/storefront/markets'],
])('routes %s API requests to the configured destination', async (_name, windowValue, url) => {
  vi.stubEnv('NODE_ENV', 'production');
  vi.stubEnv('NEXT_PUBLIC_API_URL', '/api/v1');
  vi.stubEnv('VEYORA_API_ORIGIN', 'https://api.example.test');
  vi.stubGlobal('window', windowValue);
  const fetchSpy = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ data: [] }) });
  vi.stubGlobal('fetch', fetchSpy);
  const { apiRequest } = await import('../src/lib/api');
  await expect(apiRequest('/storefront/markets', { auth: false })).resolves.toEqual([]);
  expect(fetchSpy).toHaveBeenCalledWith(url, expect.any(Object));
});
