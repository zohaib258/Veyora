/**
 * Veyora Modular Monolith - Root Module
 * Phase 2 foundation: configuration, database, redis, health.
 * Feature modules (IAM, catalog, checkout, payments) plug in from Phase 3+.
 */

import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER } from '@nestjs/core';
import { GlobalExceptionFilter } from './common/filters/global-exception.filter';
import { validateEnv } from './config/env.validation';
import { DatabaseModule } from './database/database.module';
import { HealthModule } from './health/health.module';
import { RedisModule } from './redis/redis.module';

@Module({
  imports: [
    // Environment validation with Zod - fails fast on invalid configuration.
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      // Monorepo root .env (apps/api is the working directory for scripts).
      envFilePath: ['../../.env', '.env'],
      validate: validateEnv,
    }),
    DatabaseModule,
    RedisModule,
    HealthModule,
  ],
  providers: [
    // Catch-all error handling producing the standard ApiErrorResponse envelope.
    { provide: APP_FILTER, useClass: GlobalExceptionFilter },
  ],
})
export class AppModule {}
