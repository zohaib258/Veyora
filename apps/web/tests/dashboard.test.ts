import { afterEach, describe, expect, it, vi } from 'vitest';
import { CurrencyCode, OrderStatus } from '@veyora/types';
import { validStockThreshold } from '../src/lib/admin-settings';
import { getCommerceOverview, inDashboardRange } from '../src/lib/services/dashboard.service';

describe('Admin dashboard', () => {
  const now = Date.UTC(2026, 11, 1, 12);
  afterEach(() => vi.unstubAllEnvs());

  it('applies the date filter and totals paid revenue separately by currency', async () => {
    const data = await getCommerceOverview(7, now);
    expect(data.orders).toHaveLength(4);
    expect(data.orderCounts).toContainEqual([OrderStatus.PAYMENT_PENDING, 1]);
    expect(data.purchasingCustomers).toBe(3);
    expect(data.paidOrders).toBe(3);
    expect(data.revenue).toEqual([
      { currency: CurrencyCode.PKR, total: '2005000' },
      { currency: CurrencyCode.GBP, total: '8900' },
    ]);
    expect((await getCommerceOverview(0, now)).orders).toEqual([]);
  });

  it('includes the lower time boundary and rejects future and invalid dates', () => {
    expect(inDashboardRange(new Date(now - 7 * 86_400_000).toISOString(), 7, now)).toBe(true);
    expect(inDashboardRange(new Date(now + 1).toISOString(), 7, now)).toBe(false);
    expect(inDashboardRange('invalid', Infinity, now)).toBe(false);
  });

  it('rejects mock reports in production', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    await expect(getCommerceOverview(7, now)).rejects.toThrow('connected Veyora service');
  });

  it('validates stock threshold bounds and requires a whole number', () => {
    expect([0, 5, 100_000].every(validStockThreshold)).toBe(true);
    expect([-1, 1.5, 100_001, NaN].some(validStockThreshold)).toBe(false);
  });
});
