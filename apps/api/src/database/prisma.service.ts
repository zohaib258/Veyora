/**
 * Veyora Prisma Service
 * Application-wide Prisma client bound to the Nest lifecycle. PostgreSQL
 * connectivity is provided by the @prisma/adapter-pg driver adapter (ADR-017).
 */

import { Injectable, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { PrismaClient, createPgAdapter } from '@veyora/database';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  constructor() {
    const connectionString = process.env['DATABASE_URL'];
    if (!connectionString) {
      throw new Error(
        'DATABASE_URL is not set. Provide it via the environment (monorepo root .env in development).',
      );
    }

    super({
      adapter: createPgAdapter(connectionString),
      log: process.env['NODE_ENV'] === 'development' ? ['warn', 'error'] : ['error'],
    });
  }

  async onModuleInit(): Promise<void> {
    await this.$connect();
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }

  /** Simple connectivity probe for health checks. */
  async pingDatabase(): Promise<number> {
    const startedAt = Date.now();
    await this.$queryRaw`SELECT 1`;
    return Date.now() - startedAt;
  }
}
