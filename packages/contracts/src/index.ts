/**
 * Veyora Shared API Contracts & Envelopes
 * Phase 1 Monorepo Baseline
 */

import { z } from 'zod';
import { CurrencyCode, PaymentProviderName } from '@veyora/types';

// Standard Pagination Metadata Envelope
export interface PaginationMeta {
  page: number;
  limit: number;
  totalItems: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

// Standard API Success Response Envelope
export interface ApiResponse<T> {
  success: true;
  statusCode: number;
  message: string;
  data: T;
  meta?: {
    timestamp: string;
    correlationId?: string;
    pagination?: PaginationMeta;
  };
}

// Standard API Error Details & Envelope
export interface ApiErrorDetail {
  field?: string;
  issue: string;
}

export interface ApiErrorResponse {
  success: false;
  statusCode: number;
  error: string;
  message: string;
  details?: ApiErrorDetail[];
  meta: {
    timestamp: string;
    correlationId?: string;
  };
}

// Helper utility to construct standardized success envelopes
export function createSuccessResponse<T>(
  data: T,
  message = 'Operation successful',
  statusCode = 200,
  meta?: { correlationId?: string; pagination?: PaginationMeta },
): ApiResponse<T> {
  return {
    success: true,
    statusCode,
    message,
    data,
    meta: {
      timestamp: new Date().toISOString(),
      correlationId: meta?.correlationId,
      pagination: meta?.pagination,
    },
  };
}

// Helper utility to construct standardized error envelopes
export function createErrorResponse(
  error: string,
  message: string,
  statusCode = 400,
  details?: ApiErrorDetail[],
  correlationId?: string,
): ApiErrorResponse {
  return {
    success: false,
    statusCode,
    error,
    message,
    details,
    meta: {
      timestamp: new Date().toISOString(),
      correlationId,
    },
  };
}

// Baseline Zod Validation Schemas
export const AddressSchema = z.object({
  fullName: z.string().min(2).max(200),
  phoneNumber: z.string().min(7).max(30),
  addressLine1: z.string().min(3).max(255),
  addressLine2: z.string().max(255).optional(),
  city: z.string().min(2).max(100),
  stateProvince: z.string().max(100).optional(),
  postalCode: z.string().max(20).optional(),
  countryCode: z.string().length(2),
});

export type AddressDto = z.infer<typeof AddressSchema>;

export const PaymentInitializationSchema = z.object({
  orderId: z.string().uuid(),
  orderNumber: z.string().min(5),
  amountMinorUnits: z.bigint().positive(),
  currency: z.nativeEnum(CurrencyCode),
  providerName: z.nativeEnum(PaymentProviderName),
  returnUrl: z.string().url(),
  cancelUrl: z.string().url(),
  idempotencyKey: z.string().uuid(),
});

export type PaymentInitializationDto = z.infer<typeof PaymentInitializationSchema>;
