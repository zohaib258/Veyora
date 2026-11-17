/**
 * Veyora Correlation ID Middleware
 * Guarantees every request/response carries a correlation id for tracing and
 * error envelopes. Inbound `x-correlation-id` (e.g. from the storefront or an
 * upstream gateway) is honored; otherwise a UUID is generated.
 */

import { Injectable, type NestMiddleware } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

export const CORRELATION_ID_HEADER = 'x-correlation-id';

declare module 'express' {
  interface Request {
    correlationId?: string;
  }
}

@Injectable()
export class CorrelationIdMiddleware implements NestMiddleware {
  use(req: Request, res: Response, next: NextFunction): void {
    const inbound = req.headers[CORRELATION_ID_HEADER];
    const correlationId =
      typeof inbound === 'string' && inbound.length > 0 && inbound.length <= 100
        ? inbound
        : randomUUID();

    req.correlationId = correlationId;
    res.setHeader(CORRELATION_ID_HEADER, correlationId);
    next();
  }
}
