/**
 * Veyora Environment Validation Tests
 */

import { describe, it, expect } from 'vitest';
import { EnvSchema, validateEnv } from '../src/config/env.validation';

describe('EnvSchema / validateEnv', () => {
  const validEnv = {
    NODE_ENV: 'development',
    PORT: '4000',
    DATABASE_URL: 'postgresql://postgres:postgres@localhost:5433/veyora_dev?schema=public',
    REDIS_HOST: 'localhost',
    REDIS_PORT: '6379',
  };

  it('accepts a minimal valid environment and applies defaults', () => {
    const env = validateEnv(validEnv);
    expect(env.PORT).toBe(4000);
    expect(env.NODE_ENV).toBe('development');
    expect(env.REDIS_HOST).toBe('localhost');
    expect(env.REDIS_PORT).toBe(6379);
    expect(env.API_BASE_URL).toBe('http://localhost:4000');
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

  it('rejects invalid NODE_ENV values', () => {
    expect(() =>
      validateEnv({ ...validEnv, NODE_ENV: 'staging' } as Record<string, unknown>),
    ).toThrow(/Environment validation failed/);
  });
});
