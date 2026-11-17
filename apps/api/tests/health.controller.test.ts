/**
 * Veyora Health Controller Tests
 * Verifies envelope compliance and readiness semantics with mocked services.
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { HealthController } from '../src/health/health.controller';
import { HealthService, type ReadinessReport } from '../src/health/health.service';
import { MarketCode } from '@veyora/types';

function makeMockService(overrides: Partial<HealthService> = {}): HealthService {
  const service = {
    getApplicationHealth: () => ({
      status: 'ok' as const,
      service: 'veyora-api',
      version: '1.2.0',
      environment: 'test',
      defaultMarket: MarketCode.PK,
      uptimeSeconds: 42,
      startedAt: new Date().toISOString(),
    }),
    getLiveness: () => ({ status: 'ok' as const }),
    getReadiness: async (): Promise<ReadinessReport> => ({
      status: 'ok',
      components: [
        { component: 'postgres', status: 'up', latencyMs: 3 },
        { component: 'redis', status: 'up', latencyMs: 1 },
      ],
    }),
  } as unknown as HealthService;
  return Object.assign(service, overrides);
}

describe('HealthController', () => {
  let controller: HealthController;

  beforeEach(() => {
    controller = new HealthController(makeMockService());
  });

  it('returns the standard success envelope with application identity', () => {
    const res = controller.getHealth();
    expect(res.success).toBe(true);
    expect(res.statusCode).toBe(200);
    expect(res.data.status).toBe('ok');
    expect(res.data.service).toBe('veyora-api');
    expect(res.data.defaultMarket).toBe(MarketCode.PK);
    expect(res.meta?.timestamp).toBeDefined();
  });

  it('returns ok on liveness probe', () => {
    const res = controller.getLiveness();
    expect(res.success).toBe(true);
    expect(res.data.status).toBe('ok');
  });

  it('returns 200 envelope when all readiness components are up', async () => {
    const mockResponse = { status: () => undefined } as never;
    const res = await controller.getReadiness(mockResponse);
    expect(res.success).toBe(true);
    expect(res.statusCode).toBe(200);
    expect(res.data.status).toBe('ok');
    expect(res.data.components).toHaveLength(2);
  });

  it('flags 503 passthrough status when a dependency is down', async () => {
    const failing = makeMockService({
      getReadiness: async () => ({
        status: 'unavailable' as const,
        components: [
          { component: 'postgres', status: 'down', latencyMs: 0, error: 'ECONNREFUSED' },
          { component: 'redis', status: 'up', latencyMs: 1 },
        ],
      }),
    });
    const statuses: number[] = [];
    const mockResponse = { status: (code: number) => statuses.push(code) } as never;
    const res = await new HealthController(failing).getReadiness(mockResponse);
    expect(statuses).toEqual([503]);
    expect(res.data.status).toBe('unavailable');
    expect(res.statusCode).toBe(503);
  });
});
