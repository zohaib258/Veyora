/**
 * Veyora Health Service
 * Liveness is process-local; readiness probes real infrastructure
 * dependencies (PostgreSQL via Prisma, Redis via ioredis).
 */

import { Injectable } from '@nestjs/common';
import { MarketCode } from '@veyora/types';
import { PrismaService } from '../database/prisma.service';
import { RedisService } from '../redis/redis.service';

export interface ComponentHealth {
  component: string;
  status: 'up' | 'down';
  latencyMs: number;
  error?: string;
}

export interface ReadinessReport {
  status: 'ok' | 'unavailable';
  components: ComponentHealth[];
}

export interface ApplicationHealth {
  status: 'ok';
  service: string;
  version: string;
  environment: string;
  defaultMarket: MarketCode;
  uptimeSeconds: number;
  startedAt: string;
}

@Injectable()
export class HealthService {
  private readonly startedAt = new Date();

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  getApplicationHealth(): ApplicationHealth {
    return {
      status: 'ok',
      service: 'veyora-api',
      version: '1.2.0',
      environment: process.env['NODE_ENV'] || 'development',
      defaultMarket: MarketCode.PK,
      uptimeSeconds: Math.floor((Date.now() - this.startedAt.getTime()) / 1000),
      startedAt: this.startedAt.toISOString(),
    };
  }

  getLiveness(): { status: 'ok' } {
    return { status: 'ok' };
  }

  async getReadiness(): Promise<ReadinessReport> {
    const [database, redis] = await Promise.allSettled([
      this.prisma.pingDatabase(),
      this.redis.ping(),
    ]);

    const components: ComponentHealth[] = [
      this.toComponent('postgres', database),
      this.toComponent('redis', redis),
    ];

    const allUp = components.every((component) => component.status === 'up');
    return { status: allUp ? 'ok' : 'unavailable', components };
  }

  private toComponent(component: string, result: PromiseSettledResult<number>): ComponentHealth {
    if (result.status === 'fulfilled') {
      return { component, status: 'up', latencyMs: result.value };
    }
    return {
      component,
      status: 'down',
      latencyMs: 0,
      error: result.reason instanceof Error ? result.reason.message : String(result.reason),
    };
  }
}
