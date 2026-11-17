/**
 * Veyora Global Exception Filter Tests
 * Verifies the ApiErrorResponse envelope mapping for HTTP, Prisma and unknown
 * errors, including correlation-id propagation.
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { BadRequestException, HttpException, HttpStatus, type ArgumentsHost } from '@nestjs/common';
import { Prisma } from '@veyora/database';
import { GlobalExceptionFilter } from '../src/common/filters/global-exception.filter';
import type { ApiErrorResponse } from '@veyora/contracts';

interface CapturedResponse {
  statusCode: number;
  body: ApiErrorResponse;
}

function createHost(request: Record<string, unknown> = {}) {
  const captured: CapturedResponse = { statusCode: 0, body: {} as ApiErrorResponse };
  const response = {
    status(code: number) {
      captured.statusCode = code;
      return this;
    },
    json(body: ApiErrorResponse) {
      captured.body = body;
      return this;
    },
  };
  const host = {
    switchToHttp: () => ({
      getRequest: () => request,
      getResponse: () => response,
    }),
  } as unknown as ArgumentsHost;
  return { host, captured };
}

const filter = new GlobalExceptionFilter({ error: () => undefined });

describe('GlobalExceptionFilter', () => {
  let host: ArgumentsHost;
  let captured: CapturedResponse;

  beforeEach(() => {
    const ctx = createHost({ method: 'GET', url: '/api/v1/health', correlationId: 'corr-123' });
    host = ctx.host;
    captured = ctx.captured;
  });

  it('maps a plain HttpException to the error envelope', () => {
    filter.catch(new HttpException('Thing missing', HttpStatus.NOT_FOUND), host);
    expect(captured.statusCode).toBe(404);
    expect(captured.body.success).toBe(false);
    expect(captured.body.statusCode).toBe(404);
    expect(captured.body.message).toBe('Thing missing');
    expect(captured.body.meta.correlationId).toBe('corr-123');
  });

  it('converts validation message arrays into field-less details', () => {
    filter.catch(new BadRequestException(['email must be an email', 'password is too weak']), host);
    expect(captured.statusCode).toBe(400);
    expect(captured.body.message).toBe('Request validation failed');
    expect(captured.body.details).toEqual([
      { issue: 'email must be an email' },
      { issue: 'password is too weak' },
    ]);
  });

  it('maps Prisma unique constraint violations to 409 Conflict', () => {
    const prismaError = new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
      code: 'P2002',
      clientVersion: '7.10.1',
    });
    filter.catch(prismaError, host);
    expect(captured.statusCode).toBe(409);
    expect(captured.body.error).toBe('Conflict');
  });

  it('maps unknown errors to a generic 500 without leaking internals', () => {
    filter.catch(new Error('internal detail: secret-value'), host);
    expect(captured.statusCode).toBe(500);
    expect(captured.body.error).toBe('Internal Server Error');
    expect(captured.body.message).not.toContain('secret-value');
  });
});
