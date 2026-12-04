/**
 * Admin settings stored locally for Phase A frontend completion.
 * This is intentionally isolated from production configuration and never
 * pretends to persist to a backend.
 */

import { MarketCode } from '@veyora/types';
import { isMockMode, requireMockMode } from './mock-mode';

export const ADMIN_SETTINGS_STORAGE_KEY = 'veyora_admin_settings_v1';
export const ADMIN_SETTINGS_EVENT = 'veyora:admin-settings';

export interface StorefrontSettings {
  storeName: string;
  supportEmail: string;
  supportPhone: string;
  whatsappNumber: string;
  announcementBar: string;
  defaultMarket: MarketCode;
  lowStockThreshold: number;
}

export interface NotificationSettings {
  orderAlerts: boolean;
  lowStockAlerts: boolean;
  invitationAlerts: boolean;
  paymentReviewAlerts: boolean;
}

export interface AdminSettings {
  storefront: StorefrontSettings;
  notifications: NotificationSettings;
  updatedAt: string;
}

export const DEFAULT_ADMIN_SETTINGS: AdminSettings = {
  storefront: {
    storeName: 'Veyora',
    supportEmail: 'support@veyora.pk',
    supportPhone: '+92 300 0000000',
    whatsappNumber: '+92 300 0000000',
    announcementBar: 'Complimentary shipping on qualifying orders in selected markets.',
    defaultMarket: MarketCode.PK,
    lowStockThreshold: 5,
  },
  notifications: {
    orderAlerts: true,
    lowStockAlerts: true,
    invitationAlerts: true,
    paymentReviewAlerts: true,
  },
  updatedAt: '',
};

function readPreference<T extends object>(raw: unknown, fallback: T): T {
  if (!raw || typeof raw !== 'object') return fallback;
  const value = { ...fallback };
  for (const key in fallback) {
    const saved: unknown = Reflect.get(raw, key);
    if (typeof saved === typeof fallback[key]) Reflect.set(value, key, saved);
  }
  return value;
}

export function loadAdminSettings(): AdminSettings {
  if (typeof window === 'undefined' || !isMockMode()) return DEFAULT_ADMIN_SETTINGS;
  try {
    const raw = window.localStorage.getItem(ADMIN_SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_ADMIN_SETTINGS;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return DEFAULT_ADMIN_SETTINGS;
    const storefront = readPreference(
      Reflect.get(parsed, 'storefront'),
      DEFAULT_ADMIN_SETTINGS.storefront,
    );
    if (!Object.values(MarketCode).includes(storefront.defaultMarket))
      storefront.defaultMarket = MarketCode.PK;
    if (!validStockThreshold(storefront.lowStockThreshold)) {
      storefront.lowStockThreshold = DEFAULT_ADMIN_SETTINGS.storefront.lowStockThreshold;
    }
    const updatedAt: unknown = Reflect.get(parsed, 'updatedAt');
    return {
      storefront,
      notifications: readPreference(
        Reflect.get(parsed, 'notifications'),
        DEFAULT_ADMIN_SETTINGS.notifications,
      ),
      updatedAt:
        typeof updatedAt === 'string' && Number.isFinite(Date.parse(updatedAt)) ? updatedAt : '',
    };
  } catch {
    return DEFAULT_ADMIN_SETTINGS;
  }
}

export function validStockThreshold(value: number): boolean {
  return Number.isInteger(value) && value >= 0 && value <= 100_000;
}

export function saveAdminSettings(settings: AdminSettings): void {
  requireMockMode();
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(ADMIN_SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  window.dispatchEvent(new Event(ADMIN_SETTINGS_EVENT));
}

export function resetAdminSettings(): AdminSettings {
  requireMockMode();
  if (typeof window !== 'undefined') {
    window.localStorage.removeItem(ADMIN_SETTINGS_STORAGE_KEY);
    window.dispatchEvent(new Event(ADMIN_SETTINGS_EVENT));
  }
  return DEFAULT_ADMIN_SETTINGS;
}
