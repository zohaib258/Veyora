import { MarketCode } from '@veyora/types';
import {
  EMPTY_ADDRESS,
  readDemoSession,
  saveDemoSession,
  type DeliveryAddress,
} from './demo-checkout.service';

export interface PreviewAddress {
  id: string;
  market: MarketCode;
  address: DeliveryAddress;
}
export interface PreviewProfile {
  name: string;
  email: string;
  phone: string;
}

function isDeliveryAddress(value: unknown): value is DeliveryAddress {
  return Boolean(
    value &&
    typeof value === 'object' &&
    Object.keys(EMPTY_ADDRESS).every((key) => typeof Reflect.get(value, key) === 'string'),
  );
}

function isPreviewAddress(value: unknown): value is PreviewAddress {
  if (!value || typeof value !== 'object') return false;
  return (
    typeof Reflect.get(value, 'id') === 'string' &&
    Object.values(MarketCode).some((code) => code === Reflect.get(value, 'market')) &&
    isDeliveryAddress(Reflect.get(value, 'address'))
  );
}

const addressesKey = 'veyora:store-preview:addresses:';
const profileKey = 'veyora:store-preview:profile:';

export function getDemoAddresses(owner: string): PreviewAddress[] {
  const value = readDemoSession(addressesKey + owner);
  return Array.isArray(value) ? value.filter(isPreviewAddress) : [];
}

export function saveDemoAddresses(owner: string, addresses: PreviewAddress[]): void {
  saveDemoSession(addressesKey + owner, addresses);
}

export function getDemoProfile(owner: string): PreviewProfile {
  const value = readDemoSession(profileKey + owner);
  const get = (key: string) => {
    const field: unknown = value && typeof value === 'object' ? Reflect.get(value, key) : null;
    return typeof field === 'string' ? field : '';
  };
  return { name: get('name'), email: get('email'), phone: get('phone') };
}

export function saveDemoProfile(owner: string, profile: PreviewProfile): void {
  saveDemoSession(profileKey + owner, profile);
}
