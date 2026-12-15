/**
 * Veyora Modular Monolith - Root Module
 * Phase 2 foundation: configuration, database, redis, health.
 * Feature modules (IAM, catalog, checkout, payments) plug in from Phase 3+.
 */

import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { GlobalExceptionFilter } from './common/filters/global-exception.filter';
import { validateEnv } from './config/env.validation';
import { DatabaseModule } from './database/database.module';
import { HealthModule } from './health/health.module';
import { RedisModule } from './redis/redis.module';
import { JwtAuthGuard, PermissionsGuard, RateLimitGuard } from './iam/guards/auth.guards';
import { IamModule } from './iam/iam.module';
import { StorefrontController } from './storefront/catalogue.controller';
import { ShoppingAssistantController } from './storefront/shopping-assistant.controller';
import { AdminCatalogueController } from './storefront/admin-catalogue.controller';
import { AdminProductAssetsController } from './storefront/admin-product-assets.controller';
import { CatalogueMediaController } from './storefront/catalogue-media.controller';
import { AdminPricingController } from './storefront/admin-pricing.controller';
import { InventoryController } from './inventory/inventory.controller';
import { CustomerController } from './customer/customer.controller';
import { AdminOrdersController } from './customer/admin-orders.controller';
import { AccountBagController, BagService, GuestBagController } from './customer/bag.controller';
import {
  AccountOrdersController,
  GuestOrdersController,
  OrdersService,
} from './customer/orders.controller';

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
    IamModule,
  ],
  controllers: [
    StorefrontController,
    ShoppingAssistantController,
    AdminCatalogueController,
    AdminProductAssetsController,
    CatalogueMediaController,
    AdminPricingController,
    InventoryController,
    CustomerController,
    AdminOrdersController,
    AccountBagController,
    GuestBagController,
    AccountOrdersController,
    GuestOrdersController,
  ],
  providers: [
    BagService,
    OrdersService,
    // Catch-all error handling producing the standard ApiErrorResponse envelope.
    { provide: APP_FILTER, useClass: GlobalExceptionFilter },
    // Global guard chain (order matters): rate limit → authentication →
    // permission/role authorization (ADR-023). useExisting keeps one shared
    // instance per guard (also resolvable by integration tests).
    { provide: APP_GUARD, useExisting: RateLimitGuard },
    { provide: APP_GUARD, useExisting: JwtAuthGuard },
    { provide: APP_GUARD, useExisting: PermissionsGuard },
  ],
})
export class AppModule {}
