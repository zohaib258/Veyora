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
    // Verify the runtime schema and customer provisioning prerequisites used by IAM.
    const [ready] = await this.$queryRaw<{ ready: boolean }[]>`
      SELECT EXISTS (SELECT 1 FROM role_permissions WHERE role_id = 'CUSTOMER' AND permission_id = 'profile:read-own')
        AND NOT EXISTS (SELECT mfa_verified_at FROM user_sessions WHERE false)
        AND NOT EXISTS (SELECT id FROM users WHERE false) AS ready
    `;
    if (!ready?.ready) throw new Error('Local IAM reference data is unavailable.');
    return Date.now() - startedAt;
  }
}
