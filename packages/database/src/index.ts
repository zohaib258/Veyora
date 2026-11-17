/**
 * Veyora Prisma Database Client Factory
 * Phase 1 Monorepo Baseline
 */

import { PrismaClient } from '@prisma/client';

export * from '@prisma/client';

let prismaInstance: PrismaClient | undefined;

export function getPrismaClient(): PrismaClient {
  if (!prismaInstance) {
    prismaInstance = new PrismaClient({
      log:
        process.env['NODE_ENV'] === 'development'
          ? ['query', 'info', 'warn', 'error']
          : ['error', 'warn'],
    });
  }
  return prismaInstance;
}
