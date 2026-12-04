import { CurrencyCode, MarketCode } from '@veyora/types';
import { requireMockMode } from '@/lib/mock-mode';
import { collectPages } from '@/lib/collect-pages';
import {
  getAdminCategories,
  getProducts,
  getSizeChart,
  getSizeCharts,
  type Category,
  type Product,
  type ProductVariant,
} from './catalogue.service';
import {
  currencyByCode,
  formatMoney,
  getPriceItems,
  getPriceLists,
  type PriceListItem,
} from './pricing.service';

export const MARKET_CURRENCIES: Record<MarketCode, CurrencyCode> = {
  PK: CurrencyCode.PKR,
  GB: CurrencyCode.GBP,
  US: CurrencyCode.USD,
  AE: CurrencyCode.AED,
  SA: CurrencyCode.SAR,
  DE: CurrencyCode.EUR,
};
export const MARKET_NAMES: Record<MarketCode, string> = {
  PK: 'Pakistan',
  GB: 'United Kingdom',
  US: 'United States',
  AE: 'United Arab Emirates',
  SA: 'Saudi Arabia',
  DE: 'Germany',
};

export function storeMoney(amount: string, market: MarketCode): string {
  return moneyInCurrency(amount, MARKET_CURRENCIES[market]);
}

export function moneyInCurrency(amount: string, code: string): string {
  const currency = currencyByCode(code);
  return currency ? formatMoney(amount, currency) : amount + ' ' + code;
}

export function activeStoreCategories(categories: Category[]): Category[] {
  const byId = new Map(categories.map((category) => [category.id, category]));
  return categories.filter((category) => {
    const seen = new Set<string>();
    let current: Category | undefined = category;
    while (current?.isActive && !seen.has(current.id)) {
      seen.add(current.id);
      if (!current.parentId) return true;
      current = byId.get(current.parentId);
    }
    return false;
  });
}

export interface CartLine {
  variantId: string;
  quantity: number;
}

export interface StoreVariant extends ProductVariant {
  price: PriceListItem | undefined;
}

export interface StoreProduct extends Omit<Product, 'variants'> {
  variants: StoreVariant[];
}

export async function getStorefront(market: MarketCode) {
  requireMockMode();
  const [allCategories, products, lists] = await Promise.all([
    getAdminCategories(),
    collectPages((page) => getProducts({ status: 'ACTIVE', page, limit: 100 })),
    getPriceLists({ marketCode: market, currencyCode: MARKET_CURRENCIES[market], isActive: true }),
  ]);
  const categories = activeStoreCategories(allCategories);
  const visibleIds = new Set(categories.map((category) => category.id));
  const list = lists.data.find((candidate) => candidate.isCurrentlyValid);
  const items = list
    ? await collectPages((page) => getPriceItems(list.id, { page, limit: 100 }))
    : [];
  const prices = new Map(items.map((item) => [item.variant.id, item]));

  return {
    categories,
    products: products
      .filter(
        (product) =>
          !product.archivedAt && product.brand?.isActive && visibleIds.has(product.categoryId),
      )
      .map((product): StoreProduct => ({
        ...product,
        variants: product.variants
          .filter((variant) => variant.isActive)
          .map((variant) => ({
            ...variant,
            price: prices.get(variant.id),
          })),
      })),
  };
}

export async function getStoreSizeChart(product: StoreProduct, categories: Category[]) {
  requireMockMode();
  if (product.sizeChartId) return getSizeChart(product.sizeChartId);
  const charts = await collectPages((page) => getSizeCharts({ page, limit: 100 }));
  const parents = new Map(categories.map((category) => [category.id, category.parentId]));
  let categoryId: string | null = product.categoryId;
  const seen = new Set<string>();
  while (categoryId && !seen.has(categoryId)) {
    seen.add(categoryId);
    const match = charts.find((chart) => chart.categoryId === categoryId);
    if (match) return match;
    categoryId = parents.get(categoryId) ?? null;
  }
  return null;
}

export function lowestPrice(product: StoreProduct): PriceListItem | undefined {
  return product.variants.reduce<PriceListItem | undefined>(
    (lowest, { price }) =>
      price && (!lowest || BigInt(price.amountMinorUnits) < BigInt(lowest.amountMinorUnits))
        ? price
        : lowest,
    undefined,
  );
}
