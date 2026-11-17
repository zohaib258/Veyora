import { describe, it, expect } from 'vitest';
import {
  createSuccessResponse,
  createErrorResponse,
  AddressSchema,
  PaymentInitializationSchema,
} from '../src/index';
import { CurrencyCode, PaymentProviderName } from '@veyora/types';

describe('Veyora API Contracts & Envelopes', () => {
  it('should format a valid success response envelope', () => {
    const payload = { userId: '123', email: 'test@veyora.internal' };
    const res = createSuccessResponse(payload, 'User retrieved', 200, {
      correlationId: 'corr_test_01',
    });

    expect(res.success).toBe(true);
    expect(res.statusCode).toBe(200);
    expect(res.message).toBe('User retrieved');
    expect(res.data).toEqual(payload);
    expect(res.meta?.correlationId).toBe('corr_test_01');
    expect(res.meta?.timestamp).toBeDefined();
  });

  it('should format a valid error response envelope', () => {
    const res = createErrorResponse(
      'NOT_FOUND',
      'Resource not found',
      404,
      [{ field: 'orderId', issue: 'Order does not exist' }],
      'corr_test_02',
    );

    expect(res.success).toBe(false);
    expect(res.statusCode).toBe(404);
    expect(res.error).toBe('NOT_FOUND');
    expect(res.message).toBe('Resource not found');
    expect(res.details).toHaveLength(1);
    expect(res.details?.[0]?.field).toBe('orderId');
  });

  it('should validate customer address schema with Zod', () => {
    const validAddress = {
      fullName: 'Muhammad Ali',
      phoneNumber: '+923001234567',
      addressLine1: 'Street 5, DHA Phase 5',
      city: 'Lahore',
      countryCode: 'PK',
    };

    const parsed = AddressSchema.safeParse(validAddress);
    expect(parsed.success).toBe(true);

    const invalidAddress = {
      fullName: 'M', // Too short
      phoneNumber: '123',
      addressLine1: 'St',
      city: '',
      countryCode: 'PAKISTAN', // Too long (must be 2 chars)
    };
    const invalidParsed = AddressSchema.safeParse(invalidAddress);
    expect(invalidParsed.success).toBe(false);
  });

  it('should validate payment initialization schema with Zod', () => {
    const validPaymentInit = {
      orderId: 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11',
      orderNumber: 'VYR-202611-10042',
      amountMinorUnits: 250000n,
      currency: CurrencyCode.PKR,
      providerName: PaymentProviderName.SAFEPAY,
      returnUrl: 'https://veyora.com/checkout/return',
      cancelUrl: 'https://veyora.com/checkout/cancel',
      idempotencyKey: 'b0eebc99-9c0b-4ef8-bb6d-6bb9bd380a22',
    };

    const parsed = PaymentInitializationSchema.safeParse(validPaymentInit);
    expect(parsed.success).toBe(true);
  });
});
