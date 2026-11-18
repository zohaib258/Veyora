/**
 * Veyora Modular Monolith API - Bootstrap
 * Structured logging, API versioning, global validation, Swagger (non-prod).
 */

import 'reflect-metadata';
import helmet from 'helmet';
import { ValidationPipe, VersioningType } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import { AppModule } from './app.module';
import {
  CorrelationIdMiddleware,
  CORRELATION_ID_HEADER,
} from './common/middleware/correlation-id.middleware';
import { StructuredLogger } from './common/logging/structured-logger';
import { RequestContextService } from './iam/context/request-context.service';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule, {
    // Nest's default logger prints human-readable lines; our JSON logger is
    // attached below for every application-level log call.
    bufferLogs: true,
  });

  const logger = new StructuredLogger();
  app.useLogger(logger);

  // Security headers + cookie parsing (refresh-token cookie, ADR-024).
  app.use(
    helmet({
      contentSecurityPolicy: process.env['NODE_ENV'] === 'production' ? undefined : false,
    }),
  );
  app.use(cookieParser());

  // Global prefix + URI versioning => /api/v1/**
  app.setGlobalPrefix('api');
  app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });

  // Correlation id on every request (used by logging and error envelopes).
  const correlationIdMiddleware = new CorrelationIdMiddleware();
  app.use(correlationIdMiddleware.use.bind(correlationIdMiddleware));

  // Request context (ALS): correlation id, client metadata and the
  // authenticated actor once guards resolve - audit logging depends on it.
  const requestContext = app.get(RequestContextService);
  app.use(
    (
      req: { correlationId?: string; ip?: string; headers: Record<string, unknown> },
      _res: unknown,
      next: () => void,
    ) => {
      requestContext.run(
        {
          correlationId: req.correlationId ?? 'no-correlation-id',
          ipAddress: typeof req.ip === 'string' ? req.ip : undefined,
          userAgent:
            typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : undefined,
        },
        next,
      );
    },
  );

  // Global request validation - future DTOs are whitelisted/transformed by default.
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidUnknownValues: false,
    }),
  );

  // CORS restricted to the configured storefront origins (SECURITY.md §4).
  const corsOrigins = (process.env['CORS_ORIGINS'] || '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
  app.enableCors({
    origin: corsOrigins.length > 0 ? corsOrigins : true,
    credentials: true,
    exposedHeaders: [CORRELATION_ID_HEADER],
  });

  // Flushing logs before Nest teardown; Prisma disconnects via shutdown hooks.
  app.enableShutdownHooks();

  if (process.env['NODE_ENV'] !== 'production') {
    const config = new DocumentBuilder()
      .setTitle('Veyora Modular Monolith API')
      .setDescription(
        'Veyora Global Fashion E-Commerce Platform backend. Standard response envelope per @veyora/contracts.',
      )
      .setVersion('1.0')
      .addTag('health', 'Application & infrastructure health')
      .build();
    const document = SwaggerModule.createDocument(app, config);
    SwaggerModule.setup('api/docs', app, document);
    logger.log('Swagger UI available at /api/docs', 'Bootstrap');
  }

  const port = Number(process.env['PORT'] || 4000);
  await app.listen(port);
  logger.log(`Veyora Modular Monolith API running on port ${port}`, 'Bootstrap');
}

bootstrap().catch((err) => {
  new StructuredLogger().error(`Fatal bootstrap error: ${err instanceof Error ? err.stack : err}`);
  process.exit(1);
});
