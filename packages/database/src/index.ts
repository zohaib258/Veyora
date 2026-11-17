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
