/**
 * Veyora Environment Validation Tests
 */

import { describe, it, expect } from 'vitest';
import { EnvSchema, storefrontOrigins, validateEnv } from '../src/config/env.validation';

describe('EnvSchema / validateEnv', () => {
  const validEnv = {
    NODE_ENV: 'development',
    PORT: '4000',
    DATABASE_URL: 'postgresql://postgres:postgres@localhost:5433/veyora_dev?schema=public',
    REDIS_HOST: 'localhost',
    REDIS_PORT: '6379',
    JWT_ACCESS_SECRET: 'unit-test-access-secret-that-is-at-least-32-chars',
    MFA_ENCRYPTION_KEY: 'aGVsbG8gd29ybGQgaGVsbG8gd29ybGQgMTIzNA==', // base64 of 32 bytes
  };

  it('accepts a minimal valid environment and applies defaults', () => {
    const env = validateEnv(validEnv);
    expect(env.PORT).toBe(4000);
    expect(env.NODE_ENV).toBe('development');
    expect(env.REDIS_HOST).toBe('localhost');
    expect(env.REDIS_PORT).toBe(6379);
    expect(env.API_BASE_URL).toBe('http://localhost:4000');
    expect(env.EMAIL_PROVIDER).toBe('dev-sink');
  });

  it('rejects an environment without JWT_ACCESS_SECRET (Phase 3)', () => {
    const invalid = { ...validEnv } as Record<string, unknown>;
    delete invalid['JWT_ACCESS_SECRET'];
    expect(() => validateEnv(invalid)).toThrow(/JWT_ACCESS_SECRET/);
  });

  it('rejects an environment without MFA_ENCRYPTION_KEY (Phase 3)', () => {
    const invalid = { ...validEnv } as Record<string, unknown>;
    delete invalid['MFA_ENCRYPTION_KEY'];
    expect(() => validateEnv(invalid)).toThrow(/MFA_ENCRYPTION_KEY/);
  });

  it('rejects an invalid EMAIL_PROVIDER (ADR-026)', () => {
    expect(() =>
      validateEnv({ ...validEnv, EMAIL_PROVIDER: 'carrier-pigeon' } as Record<string, unknown>),
    ).toThrow(/EMAIL_PROVIDER/);
  });

  it('requires a real mail relay and HTTPS links in production', () => {
    const production = {
      ...validEnv,
      NODE_ENV: 'production',
      CORS_ORIGINS: 'https://shop.example.test',
    };
    expect(() => validateEnv(production)).toThrow(/EMAIL_PROVIDER/);
    const smtp = {
      ...production,
      EMAIL_PROVIDER: 'smtp',
      WEB_BASE_URL: 'https://shop.example.test',
      MAIL_FROM: 'Veyora <mail@example.test>',
      SMTP_HOST: 'relay.example.test',
      SMTP_USER: 'fixture-sender',
      SMTP_PASSWORD: 'fixture-password',
    };
    expect(validateEnv(smtp).EMAIL_PROVIDER).toBe('smtp');
    expect(() => validateEnv({ ...smtp, SMTP_PASSWORD: '' })).toThrow(/SMTP_PASSWORD/);
    expect(() => validateEnv({ ...smtp, WEB_BASE_URL: 'http://localhost:3000' })).toThrow(
      /WEB_BASE_URL/,
    );
    expect(() => validateEnv({ ...smtp, CORS_ORIGINS: 'https://other.example.test' })).toThrow(
      /CORS_ORIGINS must include/,
    );
    expect(() => validateEnv({ ...smtp, MAIL_FROM: 'invalid sender' })).toThrow(/MAIL_FROM/);
    expect(() => validateEnv({ ...smtp, VERCEL: '1', SMTP_PORT: '25' })).toThrow(/port 25/);
    expect(
      validateEnv({ ...smtp, VERCEL: '1', SMTP_PORT: '465', SMTP_SECURE: 'true' }).SMTP_PORT,
    ).toBe(465);
  });

  it('rejects an environment without DATABASE_URL', () => {
    const invalid = { ...validEnv } as Record<string, unknown>;
    delete invalid['DATABASE_URL'];
    expect(() => validateEnv(invalid)).toThrow(/DATABASE_URL/);
  });

  it('rejects a non-numeric PORT', () => {
    expect(() =>
      validateEnv({ ...validEnv, PORT: 'not-a-number' } as Record<string, unknown>),
    ).toThrow(/Environment validation failed/);
  });

  it('coerces PORT strings into numbers', () => {
    const parsed = EnvSchema.parse({ ...validEnv, PORT: '4100' });
    expect(parsed.PORT).toBe(4100);
  });

  it.each([
    undefined,
    '',
    ' ',
    '*',
    'null',
    'https://*.example.test',
    'https://shop.test/path',
    'http://shop.test',
  ])('fails closed for invalid production CORS setting %s', (value) => {
    expect(() => validateEnv({ ...validEnv, NODE_ENV: 'production', CORS_ORIGINS: value })).toThrow(
      /CORS_ORIGINS/,
    );
  });

  it('uses explicit storefront origins', () => {
    expect(storefrontOrigins(undefined, false)).toEqual(['http://localhost:3000']);
    expect(storefrontOrigins('https://shop.test, https://admin.test', true)).toEqual([
      'https://shop.test',
      'https://admin.test',
    ]);
  });

  it('rejects invalid NODE_ENV values', () => {
    expect(() =>
      validateEnv({ ...validEnv, NODE_ENV: 'staging' } as Record<string, unknown>),
    ).toThrow(/Environment validation failed/);
  });
});
