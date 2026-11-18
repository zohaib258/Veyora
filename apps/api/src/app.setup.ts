/**
 * Veyora API application configuration shared by the HTTP bootstrap and the
 * integration test harness, so tests exercise the exact production pipeline
 * (security headers, cookies, validation, correlation id, ALS context, CORS).
 */

import type { INestApplication } from '@nestjs/common';
import { ValidationPipe, VersioningType } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import {
  CorrelationIdMiddleware,
  CORRELATION_ID_HEADER,
} from './common/middleware/correlation-id.middleware';
import { RequestContextService } from './iam/context/request-context.service';

export function configureApp(app: INestApplication): void {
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

  // Global request validation - DTOs are whitelisted/transformed by default.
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
}
