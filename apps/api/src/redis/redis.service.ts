/**
 * Veyora Redis Service
 * Shared ioredis client. Queue consumers (BullMQ, ADR-008) land in later
 * phases; today the connection backs cache readiness and health checks.
 */

import { Injectable, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import Redis from 'ioredis';

@Injectable()
export class RedisService implements OnModuleInit, OnModuleDestroy {
  private client: Redis | undefined;

  onModuleInit(): void {
    const url = process.env['REDIS_URL'];
    const host = process.env['REDIS_HOST'] || 'localhost';
    const port = Number(process.env['REDIS_PORT'] || 6379);
    const password = process.env['REDIS_PASSWORD'];

    this.client = url
      ? new Redis(url, { maxRetriesPerRequest: 2 })
      : new Redis({
          host,
          port,
          ...(password ? { password } : {}),
          maxRetriesPerRequest: 2,
        });
  }

  async onModuleDestroy(): Promise<void> {
    await this.client?.quit();
  }

  getClient(): Redis {
    if (!this.client) {
      throw new Error('Redis client is not initialized.');
    }
    return this.client;
  }

  /** Latency probe for readiness checks. */
  async ping(): Promise<number> {
    const startedAt = Date.now();
    const reply = await this.getClient().ping();
    if (reply !== 'PONG') {
      throw new Error(`Redis ping returned unexpected reply: ${reply}`);
    }
    return Date.now() - startedAt;
  }
}
