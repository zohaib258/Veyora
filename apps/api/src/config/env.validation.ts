/**
 * Veyora API Environment Validation
 * Validated with Zod (shared validation stack from @veyora/contracts style).
 * The API fails fast at boot when required configuration is missing/invalid.
 */

import { z } from 'zod';

export function storefrontOrigins(value: string | undefined, production: boolean): string[] {
  if (!value?.trim()) {
    if (production) throw new Error('CORS_ORIGINS is required in production');
    return ['http://localhost:3000'];
  }
  const origins = value.split(',').map((origin) => origin.trim());
  for (const origin of origins) {
    const url = URL.canParse(origin) ? new URL(origin) : undefined;
    if (
      !url ||
      url.origin !== origin ||
      origin.includes('*') ||
      !['http:', 'https:'].includes(url.protocol) ||
      (production && url.protocol !== 'https:')
    ) {
      throw new Error('CORS_ORIGINS requires explicit origins and HTTPS in production');
    }
  }
  return [...new Set(origins)];
}

export const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),

  // PostgreSQL (Prisma driver adapter + CLI migrations use DIRECT_URL)
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  DIRECT_URL: z.string().min(1).optional(),

  // Redis (BullMQ queues land in later phases; health checks use it now)
  REDIS_URL: z.string().min(1).optional(),
  REDIS_HOST: z.string().default('localhost'),
  REDIS_PORT: z.coerce.number().int().positive().default(6379),
  REDIS_PASSWORD: z.string().optional(),

  // Public endpoints
  API_BASE_URL: z.string().default('http://localhost:4000'),
  WEB_BASE_URL: z.string().default('http://localhost:3000'),

  // IAM (Phase 3, ADR-024/025) - secrets are generated, never committed
  JWT_ACCESS_SECRET: z
    .string()
    .min(
      32,
      'JWT_ACCESS_SECRET is required (minimum 32 characters). Generate with: openssl rand -base64 48',
    ),
  JWT_ACCESS_EXPIRES_IN: z.string().default('15m'),
  JWT_MFA_CHALLENGE_EXPIRES_IN: z.string().default('5m'),
  MFA_ENCRYPTION_KEY: z
    .string()
    .min(
      1,
      'MFA_ENCRYPTION_KEY is required (base64 of 32 bytes). Generate with: openssl rand -base64 32',
    ),
  MFA_ENCRYPTION_KEY_PREVIOUS: z.string().optional(),
  MFA_APP_NAME: z.string().default('Veyora'),

  // Email delivery (ADR-026). Production must not use the dev sink.
  EMAIL_PROVIDER: z.enum(['dev-sink', 'smtp']).default('dev-sink'),
  OPENAI_API_KEY: z.string().optional(),
  OPENAI_CHAT_MODEL: z.string().optional(),
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().int().min(1).max(65535).optional(),
  SMTP_SECURE: z.enum(['true', 'false']).optional(),
  SMTP_USER: z.string().optional(),
  SMTP_PASSWORD: z.string().optional(),
  MAIL_FROM: z.string().default('Veyora <no-reply@veyora.pk>'),
  CHECKOUT_PICKUP_ADDRESS: z.string().trim().min(5).max(300).optional(),
  CHECKOUT_PICKUP_WAREHOUSE_CODE: z.string().trim().min(1).max(30).optional(),

  CORS_ORIGINS: z.string().optional(),
});

export type Env = z.infer<typeof EnvSchema>;

/** ConfigModule `validate` hook: parse with Zod, fail fast with a readable error. */
export function validateEnv(rawEnv: Record<string, unknown>): Env {
  const result = EnvSchema.safeParse(rawEnv);
  if (!result.success) {
    const issues = result.error.issues
      .map((issue) => `  - ${issue.path.join('.') || '(root)'}: ${issue.message}`)
      .join('\n');
    throw new Error(`Environment validation failed:\n${issues}`);
  }
  const env = result.data;
  const production = env.NODE_ENV === 'production';
  if (Boolean(env.CHECKOUT_PICKUP_ADDRESS) !== Boolean(env.CHECKOUT_PICKUP_WAREHOUSE_CODE)) {
    throw new Error('Configure both pickup address and warehouse code to enable pickup checkout.');
  }
  const allowedOrigins = storefrontOrigins(env.CORS_ORIGINS, production);
  if (production && env.EMAIL_PROVIDER !== 'smtp') {
    throw new Error('EMAIL_PROVIDER must be smtp in production.');
  }
  if (production) {
    const web = URL.parse(env.WEB_BASE_URL);
    if (web?.protocol !== 'https:' || web.origin !== env.WEB_BASE_URL.replace(/\/$/, '')) {
      throw new Error('Production email requires an HTTPS WEB_BASE_URL origin.');
    }
    if (!allowedOrigins.includes(web.origin)) {
      throw new Error('CORS_ORIGINS must include the storefront WEB_BASE_URL.');
    }
    const sender = typeof rawEnv['MAIL_FROM'] === 'string' ? rawEnv['MAIL_FROM'] : '';
    const from = sender.trim();
    const address = /^(?:[^<>,\r\n]+\s)?<([^<>\r\n]+)>$/.exec(from)?.[1] ?? from;
    if (/[\r\n]/.test(sender) || !z.string().email().safeParse(address).success)
      throw new Error('Production email requires an explicit MAIL_FROM with one valid address.');
  }
  if (env.EMAIL_PROVIDER === 'smtp') {
    if (!env.SMTP_HOST?.trim()) throw new Error('SMTP_HOST is required for SMTP delivery.');
    if (production && rawEnv['VERCEL'] === '1' && env.SMTP_PORT === 25)
      throw new Error('Vercel blocks SMTP port 25. Use the relay’s authenticated TLS port.');
    if (Boolean(env.SMTP_USER?.trim()) !== Boolean(env.SMTP_PASSWORD?.trim())) {
      throw new Error('SMTP_USER and SMTP_PASSWORD must be configured together.');
    }
    if (production && !env.SMTP_USER?.trim())
      throw new Error('Production SMTP requires credentials.');
  }
  return env;
}
