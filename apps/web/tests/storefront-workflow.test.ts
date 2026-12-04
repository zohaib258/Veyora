// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CurrencyCode,
  MarketCode,
  OrderStatus,
  PaymentProviderName,
  PaymentStatus,
  Role,
} from '@veyora/types';
import { getMockStateSnapshotForTests, resetMockStateForTests } from '../src/lib/mock-api';
import { catalogueAssetUrl, getProducts } from '../src/lib/services/catalogue.service';
import {
  addressError,
  createDemoOrder,
  DEMO_CONFIRMATION_CODE,
  getDemoOrders,
} from '../src/lib/services/demo-checkout.service';
import { getDemoAddresses, saveDemoAddresses } from '../src/lib/services/customer-preview.service';
import {
  currencyByCode,
  formatMoney,
  getPriceItems,
  toMinorUnits,
  upsertPriceItems,
} from '../src/lib/services/pricing.service';
import {
  createInvitation,
  getInvitationDemoToken,
  revokeInvitation,
} from '../src/lib/services/staff.service';
import { getStorefront, MARKET_CURRENCIES } from '../src/lib/services/storefront.service';

const seed = structuredClone(getMockStateSnapshotForTests());

it('allows expected catalogue paths and rejects unapproved link destinations', () => {
  vi.stubEnv('NODE_ENV', 'production');
  try {
    expect(catalogueAssetUrl('/images/catalogue/ridge-raglan-crewneck/burgundy-front.jpg')).toBe(
      '/images/catalogue/ridge-raglan-crewneck/burgundy-front.jpg',
    );
    expect(catalogueAssetUrl('https://outside.example/photo.jpg')).toBeUndefined();
    expect(catalogueAssetUrl('//outside.example/photo.jpg')).toBeUndefined();
    expect(catalogueAssetUrl('/api/v1/storefront/media/invalid-digest')).toBeUndefined();
  } finally {
    vi.unstubAllEnvs();
  }
});
const address = {
  name: 'Sample Customer',
  phone: '+92 300 1234567',
  line1: '123 Example Street',
  line2: '',
  city: 'Lahore',
  region: 'Punjab',
  postalCode: '',
};
const checkout = {
  id: 'DEMO-test-order',
  owner: 'guest',
  market: MarketCode.PK,
  address,
  email: 'shopper@example.test',
  method: PaymentProviderName.COD,
  verificationCode: DEMO_CONFIRMATION_CODE,
  lines: [{ variantId: 'var-1-1', quantity: 1, expectedMinor: '299900' }],
};

beforeEach(() => {
  vi.setSystemTime(new Date('2026-12-02T10:00:00.000Z'));
  sessionStorage.clear();
  resetMockStateForTests(structuredClone(seed));
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

describe('Development storefront services', () => {
  it('shows public products, active variants and exact market prices', async () => {
    const pk = await getStorefront(MarketCode.PK);
    expect(pk.products.length).toBeGreaterThan(0);
    expect(
      pk.products.every(
        (product) =>
          product.status === 'ACTIVE' &&
          product.brand?.isActive &&
          product.variants.every((variant) => variant.isActive),
      ),
    ).toBe(true);
    const variants = pk.products.flatMap((product) => product.variants);
    expect(variants.find((variant) => variant.id === 'var-1-1')?.price?.amountMinorUnits).toBe(
      '299900',
    );
    const de = await getStorefront(MarketCode.DE);
    expect(
      de.products.flatMap((product) => product.variants).every((variant) => !variant.price),
    ).toBe(true);
    expect(Object.values(MARKET_CURRENCIES)).toEqual(
      expect.arrayContaining(Object.values(CurrencyCode)),
    );
  });

  it('requires the demo verification code and saves an unpaid, idempotent, session-local receipt', async () => {
    await expect(createDemoOrder({ ...checkout, verificationCode: '' })).rejects.toThrow(
      'preview code',
    );
    const [order, retried] = await Promise.all([
      createDemoOrder(checkout),
      createDemoOrder(checkout),
    ]);
    expect(order).toEqual(retried);
    expect(order).toMatchObject({
      status: OrderStatus.PAYMENT_PENDING,
      payment: PaymentStatus.UNPAID,
      totalMinor: '299900',
    });
    expect(getDemoOrders('guest')).toEqual([order]);
    expect(getDemoOrders('customer:other')).toEqual([]);
    expect(JSON.stringify(getDemoOrders('guest'))).not.toContain(checkout.email);
    expect(JSON.stringify(getDemoOrders('guest'))).not.toContain(address.phone);
  });

  it('rejects stale prices and excessive quantities without writing a receipt', async () => {
    await expect(
      createDemoOrder({ ...checkout, lines: [{ ...checkout.lines[0], expectedMinor: '1' }] }),
    ).rejects.toThrow('price changed');
    await expect(
      createDemoOrder({ ...checkout, lines: [{ ...checkout.lines[0], quantity: 100_000 }] }),
    ).rejects.toThrow('unavailable');
    expect(getDemoOrders('guest')).toEqual([]);
  });

  it('validates market address formats and scopes saved addresses to the owner', () => {
    expect(addressError(address, MarketCode.PK)).toBeNull();
    expect(addressError(address, MarketCode.AE)).toBeNull();
    expect(
      addressError({ ...address, region: 'California', postalCode: '90210' }, MarketCode.US),
    ).toMatch(/state code/);
    expect(
      addressError({ ...address, region: 'CA', postalCode: '90210' }, MarketCode.US),
    ).toBeNull();
    saveDemoAddresses('customer:one', [{ id: 'a1', market: MarketCode.PK, address }]);
    expect(getDemoAddresses('customer:one')).toHaveLength(1);
    expect(getDemoAddresses('customer:two')).toEqual([]);
  });
});

describe('Development admin services', () => {
  it('rejects out-of-range amounts atomically and preserves exact formatting', async () => {
    const before = await getPriceItems('pl-1');
    await expect(
      upsertPriceItems('pl-1', [
        { variantId: 'var-1-1', amountMinorUnits: '500' },
        { variantId: 'var-1-2', amountMinorUnits: '9223372036854775808' },
      ]),
    ).rejects.toThrow('BIGINT');
    expect(await getPriceItems('pl-1')).toEqual(before);
    expect(toMinorUnits('92233720368547758.07', 2)).toBe('9223372036854775807');
    expect(() => toMinorUnits('92233720368547758.08', 2)).toThrow('maximum');
    const usd = currencyByCode(CurrencyCode.USD);
    if (!usd) throw new Error('USD fixture missing');
    expect(formatMoney('-5', usd)).toBe('-$ 0.05');
  });

  it('uses the shared staff allowlist and removes a revoked invitation token', async () => {
    await expect(
      createInvitation({ email: 'invalid@example.test', roleIds: [Role.CUSTOMER] }),
    ).rejects.toThrow('assignable');
    const invitation = await createInvitation({
      email: 'new@example.test',
      roleIds: [Role.CATALOG_MANAGER],
    });
    expect(await getInvitationDemoToken(invitation.id)).toBeTruthy();
    expect((await revokeInvitation(invitation.id)).status).toBe('REVOKED');
    expect(await getInvitationDemoToken(invitation.id)).toBeNull();
  });

  it('blocks business data and mock staff and shopper writes in production', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    const catalogue = { data: [], total: 0, limit: 25, page: 1, totalPages: 0 };
    const fetchApi = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response(JSON.stringify({ success: true, data: catalogue })));
    try {
      await expect(getProducts()).resolves.toEqual(catalogue);
      expect(fetchApi).toHaveBeenCalledWith(
        expect.stringContaining('/admin/catalog/products'),
        expect.objectContaining({ method: 'GET' }),
      );
      fetchApi.mockResolvedValueOnce(
        new Response(JSON.stringify({ success: true, data: { id: 'staff-invitation' } })),
      );
      await expect(
        createInvitation({ email: 'new@example.test', roleIds: [Role.CATALOG_MANAGER] }),
      ).resolves.toMatchObject({ id: 'staff-invitation' });
      expect(fetchApi).toHaveBeenLastCalledWith(
        expect.stringContaining('/admin/staff/invitations'),
        expect.objectContaining({ method: 'POST' }),
      );
    } finally {
      fetchApi.mockRestore();
    }
    await expect(getStorefront(MarketCode.PK)).rejects.toThrow('connected Veyora service');
    await expect(createDemoOrder(checkout)).rejects.toThrow('connected Veyora service');
  });
});
