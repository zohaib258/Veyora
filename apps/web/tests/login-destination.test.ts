import { describe, expect, it } from 'vitest';
import { loginDestination } from '../src/lib/login-destination';

describe('Login destinations', () => {
  it('keeps local account and admin destinations', () => {
    expect(loginDestination('/admin/staff/invitations')).toBe('/admin/staff/invitations');
    expect(loginDestination('/shop?market=PK#products')).toBe('/shop?market=PK#products');
  });

  it.each([null, '//example.test', '/\\example.test', '/\n/example.test', 'https://example.test'])(
    'falls back to account for %s',
    (destination) => expect(loginDestination(destination)).toBe('/account'),
  );
});
