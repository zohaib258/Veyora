/**
 * Veyora Global Exception Filter
 * Converts every thrown error into the standard `ApiErrorResponse` envelope
 * defined by @veyora/contracts, including Prisma known request errors.
 */

import {
  Catch,
  type ArgumentsHost,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
  Optional,
} from '@nestjs/common';
import { Prisma } from '@veyora/database';
import { createErrorResponse, type ApiErrorDetail } from '@veyora/contracts';
import type { Request, Response } from 'express';

interface ErrorResponseBody {
  message?: unknown;
  error?: string;
}

@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  private readonly logger: Pick<Logger, 'error'>;

  constructor(@Optional() logger?: Pick<Logger, 'error'>) {
    this.logger = logger ?? new Logger(GlobalExceptionFilter.name);
  }

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();
    const correlationId = request?.correlationId;

    const { statusCode, error, message, details } = this.describe(exception);

    if (statusCode >= HttpStatus.INTERNAL_SERVER_ERROR) {
      const stack = exception instanceof Error ? exception.stack : undefined;
      this.logger.error(
        `Unhandled exception on ${request?.method ?? '?'} ${request?.url ?? '?'}: ${message}`,
        stack,
        'GlobalExceptionFilter',
      );
    }

    response
      .status(statusCode)
      .json(createErrorResponse(error, message, statusCode, details, correlationId));
  }

  private describe(exception: unknown): {
    statusCode: number;
    error: string;
    message: string;
    details?: ApiErrorDetail[];
  } {
    if (exception instanceof HttpException) {
      const statusCode = exception.getStatus();
      const body = exception.getResponse() as string | ErrorResponseBody;
      const errorName =
        typeof body === 'object' && body !== null && typeof body['error'] === 'string'
          ? (body['error'] as string)
          : exception.name;
      const rawMessage =
        typeof body === 'object' && body !== null && body['message'] !== undefined
          ? body['message']
          : exception.message;

      if (Array.isArray(rawMessage) && rawMessage.every((m) => typeof m === 'string')) {
        return {
          statusCode,
          error: errorName,
          message: 'Request validation failed',
          details: (rawMessage as string[]).map((issue) => ({ issue })),
        };
      }

      return {
        statusCode,
        error: errorName,
        message: typeof rawMessage === 'string' ? rawMessage : exception.message,
      };
    }

    // Prisma known request errors → meaningful HTTP semantics
    if (exception instanceof Prisma.PrismaClientKnownRequestError) {
      if (exception.code === 'P2002') {
        return {
          statusCode: HttpStatus.CONFLICT,
          error: 'Conflict',
          message: 'A resource with the same unique value already exists.',
        };
      }
      if (exception.code === 'P2025') {
        return {
          statusCode: HttpStatus.NOT_FOUND,
          error: 'Not Found',
          message: 'The requested resource was not found.',
        };
      }
    }

    return {
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      error: 'Internal Server Error',
      message: 'An unexpected error occurred. Please try again later.',
    };
  }
}
