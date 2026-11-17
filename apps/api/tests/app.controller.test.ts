import { describe, it, expect, beforeEach } from 'vitest';
import { AppController } from '../src/app.controller';
import { AppService } from '../src/app.service';
import { MarketCode } from '@veyora/types';

describe('AppController Health Endpoint', () => {
  let appController: AppController;
  let appService: AppService;

  beforeEach(() => {
    appService = new AppService();
    appController = new AppController(appService);
  });

  it('should return 200 and healthy response structure', () => {
    const res = appController.getHealth();
    expect(res.success).toBe(true);
    expect(res.statusCode).toBe(200);
    expect(res.data.status).toBe('ok');
    expect(res.data.defaultMarket).toBe(MarketCode.PK);
    expect(res.data.version).toBe('1.2.0');
    expect(res.meta?.timestamp).toBeDefined();
  });
});
