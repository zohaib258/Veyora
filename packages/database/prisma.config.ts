/**
 * Veyora Prisma ORM 7 CLI Configuration
 * Loaded automatically by the Prisma CLI when commands run from this package.
 *
 * The `directUrl` (bypassing any transaction-mode pooler such as PgBouncer)
 * must be used by the CLI for migrations, matching the previous Prisma 5
 * `directUrl` datasource behaviour.
 */
import { config as loadEnv } from 'dotenv';
import { resolve } from 'node:path';
import { defineConfig } from 'prisma/config';

// Load environment variables for the Prisma CLI.
// 1. A package-local `.env` (packages/database/.env) takes precedence.
// 2. The monorepo root `.env` supplies shared defaults (Postgres, Redis, ports).
// `override` stays false so already-set shell variables always win.
loadEnv({ path: resolve(process.cwd(), '.env') });
loadEnv({ path: resolve(process.cwd(), '../../.env') });

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
  },
  datasource: {
    // CLI operations (migrate dev/deploy, db push) require a direct connection.
    url: process.env['DIRECT_URL'] ?? process.env['DATABASE_URL'] ?? '',
  },
});
