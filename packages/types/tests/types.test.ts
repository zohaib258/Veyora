import { describe, it, expect } from 'vitest';
import {
  Role,
  MarketCode,
  CurrencyCode,
  PaymentProviderName,
  OrderStatus,
  CourierCode,
} from '../src/index';

describe('Veyora Core Domain Types & Enums', () => {
  it('should define all 10 RBAC roles', () => {
    expect(Role.SUPER_ADMIN).toBe('SUPER_ADMIN');
    expect(Role.STORE_ADMIN).toBe('STORE_ADMIN');
    expect(Role.CATALOG_MANAGER).toBe('CATALOG_MANAGER');
    expect(Role.INVENTORY_MANAGER).toBe('INVENTORY_MANAGER');
    expect(Role.ORDER_MANAGER).toBe('ORDER_MANAGER');
    expect(Role.FINANCE_MANAGER).toBe('FINANCE_MANAGER');
    expect(Role.SUPPORT_AGENT).toBe('SUPPORT_AGENT');
    expect(Role.DELIVERY_MANAGER).toBe('DELIVERY_MANAGER');
    expect(Role.CUSTOMER).toBe('CUSTOMER');
    expect(Role.GUEST).toBe('GUEST');
    expect(Object.keys(Role)).toHaveLength(10);
  });

  it('should define all 6 target markets', () => {
    expect(MarketCode.PK).toBe('PK');
    expect(MarketCode.GB).toBe('GB');
    expect(MarketCode.US).toBe('US');
    expect(MarketCode.AE).toBe('AE');
    expect(MarketCode.SA).toBe('SA');
    expect(MarketCode.DE).toBe('DE');
    expect(Object.keys(MarketCode)).toHaveLength(6);
  });

  it('should define all 6 currencies', () => {
    expect(CurrencyCode.PKR).toBe('PKR');
    expect(CurrencyCode.GBP).toBe('GBP');
    expect(CurrencyCode.USD).toBe('USD');
    expect(CurrencyCode.AED).toBe('AED');
    expect(CurrencyCode.SAR).toBe('SAR');
    expect(CurrencyCode.EUR).toBe('EUR');
    expect(Object.keys(CurrencyCode)).toHaveLength(6);
  });

  it('should include all 6 mandatory Phase 1 Pakistani payment rails', () => {
    expect(PaymentProviderName.SAFEPAY).toBe('SAFEPAY');
    expect(PaymentProviderName.JAZZCASH).toBe('JAZZCASH');
    expect(PaymentProviderName.EASYPAISA).toBe('EASYPAISA');
    expect(PaymentProviderName.NAYAPAY).toBe('NAYAPAY');
    expect(PaymentProviderName.BANK_TRANSFER).toBe('BANK_TRANSFER');
    expect(PaymentProviderName.COD).toBe('COD');
    expect(Object.keys(PaymentProviderName)).toHaveLength(6);
  });

  it('should include all commercial courier codes', () => {
    expect(CourierCode.TCS).toBe('TCS');
    expect(CourierCode.LEOPARDS).toBe('LEOPARDS');
    expect(CourierCode.TRAX).toBe('TRAX');
  });

  it('should validate order status state machine keys', () => {
    expect(OrderStatus.PENDING).toBe('PENDING');
    expect(OrderStatus.CONFIRMED).toBe('CONFIRMED');
    expect(OrderStatus.DELIVERED).toBe('DELIVERED');
    expect(OrderStatus.RETURNED).toBe('RETURNED');
  });
});
