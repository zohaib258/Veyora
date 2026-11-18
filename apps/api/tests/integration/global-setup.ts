/**
 * Veyora Integration Test Global Setup
 * 1. Creates an isolated, disposable PostgreSQL database (veyora_test_*).
 * 2. Applies ALL migrations from scratch with `prisma migrate deploy`
 *    (this is the fresh-database migration test).
 * 3. Seeds the reference data + RBAC matrix.
 * 4. Publishes the connection URL to the test workers via .test-db.json.
 * 5. Drops the database afterwards.
 */

import { execFileSync } from 'node:child_process';
import { rmSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { config as loadEnv } from 'dotenv';
import { Client } from 'pg';

const integrationDir = dirname(fileURLToPath(import.meta.url));
const apiDir = resolve(integrationDir, '../..');
const repoRoot = resolve(apiDir, '../..');
const databaseDir = resolve(repoRoot, 'packages/database');
const markerPath = resolve(apiDir, '.test-db.json');

loadEnv({ path: resolve(repoRoot, '.env') });
loadEnv({ path: resolve(apiDir, '.env') });

const BASE_DATABASE_URL =
  process.env['TEST_DATABASE_URL'] ||
  process.env['DATABASE_URL'] ||
  'postgresql://postgres:postgres@localhost:5433/veyora_dev?schema=public';

const databaseName = `veyora_test_${Date.now()}_${Math.floor(Math.random() * 1_000_000)}`;

function buildUrl(database: string): string {
  const url = new URL(BASE_DATABASE_URL);
  url.pathname = `/${database}`;
  return url.toString();
}

const testDatabaseUrl = buildUrl(databaseName);
const adminDatabaseUrl = buildUrl('postgres');

function run(command: string, args: string[], env: NodeJS.ProcessEnv): void {
  execFileSync(command, args, {
    cwd: databaseDir,
    env,
    stdio: 'pipe',
    encoding: 'utf8',
  });
}

export async function setup(): Promise<() => Promise<void>> {
  if (!/^[a-z0-9_]+$/.test(databaseName)) {
    throw new Error(`Unsafe test database name: ${databaseName}`);
  }

  const admin = new Client({ connectionString: adminDatabaseUrl });
  await admin.connect();
  try {
    await admin.query(`CREATE DATABASE "${databaseName}"`);
  } finally {
    await admin.end();
  }

  const migrationEnv = {
    ...process.env,
    DATABASE_URL: testDatabaseUrl,
    // The Prisma CLI prefers DIRECT_URL for migrations; both must point at
    // the disposable database.
    DIRECT_URL: testDatabaseUrl,
    NODE_ENV: 'test',
  };
  try {
    // Fresh-database migration: every migration applied in order.
    run('pnpm', ['exec', 'prisma', 'migrate', 'deploy'], migrationEnv);
    // Reference data + RBAC permission matrix (idempotent seed).
    run('pnpm', ['exec', 'prisma', 'db', 'seed'], migrationEnv);
  } catch (error) {
    const detail = error as { stdout?: string; stderr?: string; message?: string };
    throw new Error(
      `Fresh-database preparation failed.\n${detail.stdout ?? ''}\n${detail.stderr ?? ''}\n${detail.message ?? ''}`,
    );
  }

  writeFileSync(
    markerPath,
    JSON.stringify({
      databaseUrl: testDatabaseUrl,
      databaseName,
      createdAt: new Date().toISOString(),
    }),
  );

  return async () => {
    const teardown = new Client({ connectionString: adminDatabaseUrl });
    await teardown.connect();
    try {
      await teardown.query(
        'SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = $1 AND pid <> pg_backend_pid()',
        [databaseName],
      );
      await teardown.query(`DROP DATABASE IF EXISTS "${databaseName}"`);
    } finally {
      await teardown.end();
      rmSync(markerPath, { force: true });
    }
  };
}
