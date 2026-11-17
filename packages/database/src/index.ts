/**
 * Veyora Prisma Database Client Factory
 * Phase 1 Monorepo Baseline
 *
 * Prisma ORM 7 uses the Rust-free client with driver adapters.
 * PostgreSQL connectivity is provided by `@prisma/adapter-pg`.
 */

import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from './generated/prisma/client';

export * from './generated/prisma/client';

/**
 * Creates the PostgreSQL driver adapter for Prisma 7 (ADR-017). Kept here so
 * application packages never depend on the adapter implementation directly.
 */
export function createPgAdapter(connectionString: string): PrismaPg {
  if (!connectionString) {
    throw new Error('createPgAdapter requires a non-empty connection string.');
  }
  return new PrismaPg({ connectionString });
}

let prismaInstance: PrismaClient | undefined;

export function getPrismaClient(): PrismaClient {
  if (!prismaInstance) {
    const adapter = new PrismaPg({
      connectionString: process.env['DATABASE_URL'],
    });

    prismaInstance = new PrismaClient({
      adapter,
      log:
        process.env['NODE_ENV'] === 'development'
          ? ['query', 'info', 'warn', 'error']
          : ['error', 'warn'],
    });
  }
  return prismaInstance;
}
