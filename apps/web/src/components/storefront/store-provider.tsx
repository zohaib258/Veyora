'use client';

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { MarketCode } from '@veyora/types';
import {
  ADMIN_SETTINGS_EVENT,
  DEFAULT_ADMIN_SETTINGS,
  loadAdminSettings,
} from '@/lib/admin-settings';
import { isMockMode } from '@/lib/mock-mode';
import { getStorefront, type CartLine } from '@/lib/services/storefront.service';
import { useAsyncData } from '@/lib/use-async-data';

const emptyMarketCart = {};
type Carts = Partial<Record<MarketCode, CartLine[]>>;
const cartKey = 'veyora:store-preview:carts';
const marketKey = 'veyora:store-preview:market';
const wishlistKey = 'veyora:store-preview:wishlist';

function readStorage(key: string): unknown {
  try {
    return JSON.parse(window.sessionStorage.getItem(key) ?? 'null');
  } catch {
    return null;
  }
}

function saveStorage(key: string, value: unknown) {
  try {
    window.sessionStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* The active tab can still use its in-memory state. */
  }
}

function validCartLine(value: unknown): value is CartLine {
  if (!value || typeof value !== 'object') return false;
  const id: unknown = Reflect.get(value, 'variantId');
  const quantity: unknown = Reflect.get(value, 'quantity');
  return (
    typeof id === 'string' &&
    typeof quantity === 'number' &&
    Number.isSafeInteger(quantity) &&
    quantity > 0
  );
}

function useStoreState() {
  const mock = isMockMode();
  const [preferences, setPreferences] = useState(DEFAULT_ADMIN_SETTINGS.storefront);
  const [ready, setReady] = useState(false);
  const [selectedMarket, setSelectedMarket] = useState<MarketCode | null>(null);
  const [carts, setCarts] = useState<Carts>(emptyMarketCart);
  const [wishlist, setWishlist] = useState<string[]>([]);
  const market = selectedMarket ?? preferences.defaultMarket;

  useEffect(() => {
    if (!mock) return;
    const loadPreferences = () => setPreferences(loadAdminSettings().storefront);
    loadPreferences();
    const savedMarket = Object.values(MarketCode).find((value) => value === readStorage(marketKey));
    setSelectedMarket(savedMarket ?? null);
    const saved: unknown = readStorage(cartKey);
    if (saved && typeof saved === 'object') {
      const next: Carts = {};
      for (const code of Object.values(MarketCode)) {
        const lines: unknown = Reflect.get(saved, code);
        if (Array.isArray(lines)) {
          const valid = lines.filter(validCartLine);
          next[code] = [...new Map(valid.map((line) => [line.variantId, line])).values()];
        }
      }
      setCarts(next);
    }
    const savedWishlist = readStorage(wishlistKey);
    if (Array.isArray(savedWishlist))
      setWishlist(savedWishlist.filter((id): id is string => typeof id === 'string'));
    setReady(true);
    window.addEventListener(ADMIN_SETTINGS_EVENT, loadPreferences);
    return () => window.removeEventListener(ADMIN_SETTINGS_EVENT, loadPreferences);
  }, [mock]);

  useEffect(() => {
    if (!ready || !mock) return;
    saveStorage(cartKey, carts);
    saveStorage(marketKey, selectedMarket);
    saveStorage(wishlistKey, wishlist);
  }, [ready, mock, carts, selectedMarket, wishlist]);

  const catalogue = useAsyncData(async () => {
    if (!mock || !ready) return null;
    return { market, ...(await getStorefront(market)) };
  }, [market, mock, ready]);

  const data = catalogue.data?.market === market ? catalogue.data : null;
  const lines = carts[market] ?? [];
  const availableVariants =
    data?.products.flatMap((product) =>
      product.variants.map((variant) => ({ product, variant })),
    ) ?? [];
  const quote = lines.map((line) => {
    const item = availableVariants.find(({ variant }) => variant.id === line.variantId);
    return {
      ...line,
      item,
      valid: Boolean(item?.variant.price && item.variant.stockOnHand >= line.quantity),
    };
  });
  const subtotal = quote.reduce(
    (sum, { quantity, item }) =>
      sum + BigInt(quantity) * BigInt(item?.variant.price?.amountMinorUnits ?? '0'),
    0n,
  );

  function changeQuantity(variantId: string, quantity: number) {
    if (!mock || !ready || !Number.isSafeInteger(quantity)) return false;
    const item = availableVariants.find(({ variant }) => variant.id === variantId)?.variant;
    if (quantity > 0 && (!item?.price || item.stockOnHand < quantity)) return false;
    setCarts((current) => {
      const next = (current[market] ?? []).filter((line) => line.variantId !== variantId);
      if (quantity > 0) next.push({ variantId, quantity });
      return { ...current, [market]: next };
    });
    return true;
  }

  function toggleWishlist(productId: string) {
    if (!mock || !ready) return;
    setWishlist((current) =>
      current.includes(productId)
        ? current.filter((id) => id !== productId)
        : [...current, productId],
    );
  }

  return {
    mock,
    ready,
    market,
    preferences,
    data,
    lines,
    quote,
    subtotal,
    wishlist,
    toggleWishlist,
    loading: mock && (!ready || catalogue.loading),
    error: catalogue.error,
    reload: catalogue.reload,
    changeQuantity,
    setMarket: setSelectedMarket,
    clearCart: () => setCarts((current) => ({ ...current, [market]: [] })),
  };
}

const StoreContext = createContext<ReturnType<typeof useStoreState> | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const state = useStoreState();
  return <StoreContext.Provider value={state}>{children}</StoreContext.Provider>;
}

export function useStore() {
  const store = useContext(StoreContext);
  if (!store) throw new Error('StoreProvider is required.');
  return store;
}
