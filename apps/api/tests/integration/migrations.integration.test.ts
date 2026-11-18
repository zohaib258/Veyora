/**
 * Fresh-Database Migration, Append-Only Enforcement & Seed Idempotency Tests
 * The database was created from empty and migrated with `prisma migrate deploy`
 * by global-setup.ts; these tests assert the resulting structure and the two
 * runtime guarantees that migrations are responsible for (FR-021, ADR-027).
 */

import { execFileSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { INestApplication } from '@nestjs/common';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '../../src/database/prisma.service';
import { createTestApp } from './helpers';

const apiDir = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const databaseDir = resolve(apiDir, '../../packages/database');

describe('Fresh database migrations (integration)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    await app.close();
  });

  it('applied every migration cleanly with no rollbacks', async () => {
    const migrations = await prisma.$queryRawUnsafe<
      { migration_name: string; finished_at: Date | null; rolled_back_at: Date | null }[]
    >(
      'SELECT migration_name, finished_at, rolled_back_at FROM _prisma_migrations ORDER BY started_at',
    );
    expect(migrations.length).toBeGreaterThanOrEqual(3);
    expect(migrations.every((migration) => migration.finished_at !== null)).toBe(true);
    expect(migrations.every((migration) => migration.rolled_back_at === null)).toBe(true);
    expect(migrations.some((migration) => migration.migration_name.includes('phase3_iam'))).toBe(
      true,
    );
  });

  it('created the Phase 3 IAM tables', async () => {
    const tables = await prisma.$queryRawUnsafe<{ table_name: string }[]>(
      `SELECT table_name FROM information_schema.tables
       WHERE table_schema = 'public' AND table_name IN
       ('permissions', 'role_permissions', 'user_sessions', 'user_tokens')`,
    );
    expect(tables.map((table) => table.table_name).sort()).toEqual([
      'permissions',
      'role_permissions',
      'user_sessions',
      'user_tokens',
    ]);
  });

  it('installed the append-only triggers on the ledgers (ADR-027)', async () => {
    const triggers = await prisma.$queryRawUnsafe<{ tgname: string; table_name: string }[]>(
      `SELECT t.tgname, c.relname AS table_name
       FROM pg_trigger t JOIN pg_class c ON c.oid = t.tgrelid
       WHERE NOT t.tgisinternal AND t.tgname IN
       ('trg_audit_events_append_only', 'trg_stock_movements_append_only')`,
    );
    expect(triggers).toHaveLength(2);
  });

  it('rejects UPDATE and DELETE on audit_events and stock_movements', async () => {
    const inserted = await prisma.$queryRawUnsafe<{ id: string }[]>(
      `INSERT INTO audit_events (actor_type, action, resource_type, resource_id, correlation_id)
       VALUES ('SYSTEM', 'INTEGRATION_TEST', 'TEST', 'append-only', 'integration-suite')
       RETURNING id`,
    );
    const id = inserted[0]?.id;
    expect(id).toBeTruthy();

    await expect(
      prisma.$executeRawUnsafe(`UPDATE audit_events SET action = 'tampered' WHERE id = $1`, id),
    ).rejects.toThrow(/append-only/i);

    await expect(
      prisma.$executeRawUnsafe(`DELETE FROM audit_events WHERE id = $1`, id),
    ).rejects.toThrow(/append-only/i);

    // The append-only guarantee extends to stock movements.
    await expect(
      prisma.$executeRawUnsafe('DELETE FROM stock_movements WHERE false'),
    ).rejects.toThrow(/append-only/i);
  });

  it('is idempotent when the seed is re-run against the same database', async () => {
    const countAll = async () => ({
      countries: await prisma.country.count(),
      currencies: await prisma.currency.count(),
      markets: await prisma.market.count(),
      roles: await prisma.role.count(),
      permissions: await prisma.permission.count(),
      rolePermissions: await prisma.rolePermission.count(),
      brands: await prisma.brand.count(),
      warehouses: await prisma.warehouse.count(),
    });

    const before = await countAll();

    execFileSync('pnpm', ['exec', 'prisma', 'db', 'seed'], {
      cwd: databaseDir,
      env: {
        ...process.env,
        DATABASE_URL: process.env['DATABASE_URL'],
        DIRECT_URL: process.env['DATABASE_URL'],
      },
      stdio: 'pipe',
      encoding: 'utf8',
    });

    expect(await countAll()).toEqual(before);
    expect(before.permissions).toBe(26);
    expect(before.rolePermissions).toBe(107);
  });
});
