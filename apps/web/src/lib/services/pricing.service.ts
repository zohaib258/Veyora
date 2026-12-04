/**
 * Pricing Service Layer (Stage 4 — mock-backed)
 *
 * Multi-market pricing admin surface. The contract resolves prices only from
 * the exact `(marketCode, currencyCode)` list — no FX conversion, no fallback.
 * Money is always transported as exact BIGINT minor-unit strings.
 *
 * Contract baseline: docs/API_PHASE4.md §1.3 and §3.
 */

import { apiRequest } from '@/lib/api';
import { isMockMode } from '@/lib/mock-mode';
import { getProducts as getCatalogueProducts } from './catalogue.service';

const routes = '/pricing/admin/price-lists';
function paging(params?: object) {
  const q = new URLSearchParams();
  for (const [key, value] of Object.entries(params ?? {}))
    if (value !== undefined && value !== '') q.set(key, String(value));
  return '?' + q;
}

import { isPriceMinorUnitString } from '@/lib/price-validation';

import {
  mockGetPriceLists,
  mockGetPriceList,
  mockCreatePriceList,
  mockUpdatePriceList,
  mockGetPriceItems,
  mockUpsertPriceItems,
  mockDeletePriceItem,
  CURRENCIES,
  MARKET_CODES,
  currencyByCode,
  type CurrencyInfo,
  type PriceList,
  type PriceListItem,
  type Product,
  type PaginatedResponse,
  type PageParams,
} from '@/lib/mock-api';

export { CURRENCIES, MARKET_CODES, currencyByCode };

// Re-export types so pages only need to import from the service.
export type { CurrencyInfo, PriceList, PriceListItem, Product, PaginatedResponse, PageParams };

// ── Money formatting ─────────────────────────────────────────────────────────

function groupThousands(value: string): string {
  return value.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

/**
 * Format an exact minor-units string for display without floating point.
 * e.g. `formatMoney('150000', PKR)` → `₨ 1,500.00`.
 */
export function formatMoney(minorUnits: string, currency: CurrencyInfo): string {
  const factor = BigInt(currency.minorUnitFactor);
  const parsed = BigInt(minorUnits);
  const raw = parsed < 0n ? -parsed : parsed;
  const whole = raw / factor;
  const fraction = raw % factor;
  const fractionText =
    currency.decimalDigits > 0
      ? `.${fraction.toString().padStart(currency.decimalDigits, '0')}`
      : '';
  return `${parsed < 0n ? '-' : ''}${currency.symbol} ${groupThousands(whole.toString())}${fractionText}`;
}

/**
 * Convert a user-entered decimal string to a minor-units string using exact
 * integer arithmetic. Throws on malformed or over-precise input.
 */
export function toMinorUnits(decimalStr: string, decimalDigits: number): string {
  const trimmed = decimalStr.trim();
  if (!/^\d+(\.\d+)?$/.test(trimmed)) {
    throw new Error('Enter a valid non-negative amount.');
  }
  const [whole, fraction = ''] = trimmed.split('.');
  if (fraction.length > decimalDigits) {
    throw new Error(`Use at most ${decimalDigits} decimal place${decimalDigits === 1 ? '' : 's'}.`);
  }
  const padded = fraction.padEnd(decimalDigits, '0');
  const minor = `${BigInt(whole)}${padded}`.replace(/^0+(?=\d)/, '');
  if (!isPriceMinorUnitString(minor)) throw new Error('Price exceeds the supported maximum.');
  return minor;
}

/** Convert a minor-units string to an editable decimal string. */
export function toDecimalString(minorUnits: string, decimalDigits: number): string {
  const factor = BigInt(10) ** BigInt(decimalDigits);
  const raw = BigInt(minorUnits);
  const whole = raw / factor;
  const fraction = raw % factor;
  return decimalDigits > 0
    ? `${whole.toString()}.${fraction.toString().padStart(decimalDigits, '0')}`
    : whole.toString();
}

// ── Price lists ───────────────────────────────────────────────────────────────

export interface PriceListListParams extends PageParams {
  marketCode?: string;
  currencyCode?: string;
  isActive?: boolean;
}

export interface PriceListCreateInput {
  marketCode: string;
  currencyCode: string;
  name: string;
  isActive?: boolean;
  validFrom?: string;
  validTo?: string | null;
}

export type PriceListUpdateInput = Partial<
  Pick<PriceList, 'name' | 'isActive' | 'validFrom' | 'validTo'>
>;

export function getPriceLists(params?: PriceListListParams): Promise<PaginatedResponse<PriceList>> {
  return isMockMode() ? mockGetPriceLists(params) : apiRequest(routes + paging(params));
}

export function getPriceList(id: string): Promise<PriceList> {
  return isMockMode() ? mockGetPriceList(id) : apiRequest(routes + '/' + encodeURIComponent(id));
}

export function createPriceList(body: PriceListCreateInput): Promise<PriceList> {
  return isMockMode() ? mockCreatePriceList(body) : apiRequest(routes, { method: 'POST', body });
}

export function updatePriceList(id: string, body: PriceListUpdateInput): Promise<PriceList> {
  return isMockMode()
    ? mockUpdatePriceList(id, body)
    : apiRequest(routes + '/' + encodeURIComponent(id), { method: 'PATCH', body });
}

// ── Price items ───────────────────────────────────────────────────────────────

export interface PriceItemUpsertInput {
  variantId: string;
  amountMinorUnits: string;
  compareAtAmountMinorUnits?: string | null;
}

export interface BulkUpsertResult {
  created: number;
  updated: number;
}

export function getPriceItems(
  priceListId: string,
  params?: PageParams,
): Promise<PaginatedResponse<PriceListItem>> {
  return isMockMode()
    ? mockGetPriceItems(priceListId, params)
    : apiRequest(routes + '/' + encodeURIComponent(priceListId) + '/items' + paging(params));
}

export function upsertPriceItems(
  priceListId: string,
  items: PriceItemUpsertInput[],
): Promise<BulkUpsertResult> {
  return isMockMode()
    ? mockUpsertPriceItems(priceListId, { items })
    : apiRequest(routes + '/' + encodeURIComponent(priceListId) + '/items/bulk-upsert', {
        method: 'POST',
        body: { items },
      });
}

export function deletePriceItem(priceListId: string, itemId: string): Promise<void> {
  return mockDeletePriceItem(priceListId, itemId);
}

// ── Catalogue reference (variant picker) ─────────────────────────────────────

export function getProducts(params?: PageParams): Promise<PaginatedResponse<Product>> {
  return getCatalogueProducts(params);
}
