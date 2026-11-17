import { Injectable } from '@nestjs/common';
import { MarketCode } from '@veyora/types';

@Injectable()
export class AppService {
  getHealth() {
    return {
      status: 'ok',
      version: '1.2.0',
      environment: process.env['NODE_ENV'] || 'development',
      defaultMarket: MarketCode.PK,
      timestamp: new Date().toISOString(),
    };
  }
}
