/**
 * Veyora Mock API — Phase 4 Stage 4
 *
 * Contract-aligned mock data for the Catalogue, Multi-Market Pricing and
 * Staff Administration admin surfaces. Page components import from the
 * service layer (`lib/services/*`), never directly from this file. Stage 5
 * replaces the service bodies with real API calls while preserving shapes.
 */

import { isStaffRoleId, type TransactionalEmailDelivery } from '@veyora/types';
import { isMockMode, requireMockMode } from './mock-mode';
import { isPriceMinorUnitString } from './price-validation';

// ─── Shared / utility types ──────────────────────────────────────────────────

export interface LocalizedText {
  en: string;
  ur?: string;
}

export interface SeoMetadata {
  title?: string;
  description?: string;
  keywords?: string[];
  canonicalUrl?: string;
}

export interface PageParams {
  page?: number;
  limit?: number;
  search?: string;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
}

export interface PaginatedResponse<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export type Audience = 'MEN' | 'WOMEN' | 'KIDS' | 'UNISEX';
export type ProductStatus = 'DRAFT' | 'ACTIVE' | 'ARCHIVED';
export type SizeChartUnit = 'CM' | 'INCH';
export type InvitationStatus = 'PENDING' | 'EXPIRED' | 'ACCEPTED' | 'REVOKED';

// ─── Catalogue types ─────────────────────────────────────────────────────────

export interface Category {
  id: string;
  parentId: string | null;
  slug: string;
  nameTranslations: LocalizedText;
  descriptionTranslations: LocalizedText | null;
  /** Optional image URL for storefront/category cards. */
  imageUrl: string | null;
  audience: Audience;
  displayOrder: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Brand {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  logoUrl: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface DimensionsColumn {
  key: string;
  label: LocalizedText;
  unit: SizeChartUnit;
}

export interface DimensionsRow {
  size: string;
  values: Record<string, number>;
}

export interface DimensionsMatrix {
  columns: DimensionsColumn[];
  rows: DimensionsRow[];
  notes?: LocalizedText;
}

export interface SizeChart {
  id: string;
  name: string;
  audience: Audience;
  categoryId: string | null;
  unit: SizeChartUnit;
  dimensionsMatrix: DimensionsMatrix;
  createdAt: string;
  updatedAt: string;
}

export interface ProductAttribute {
  id?: string;
  name: string;
  value: string;
  sortOrder: number;
}

export interface ProductVariant {
  id: string;
  productId: string;
  sku: string;
  barcode: string | null;
  sizeLabel: string;
  colorName: string;
  colorHex: string | null;
  weightGrams: number;
  /** Mock inventory field until Inventory/Phase 7 backend exists. */
  stockOnHand: number;
  /** Mock threshold for low-stock dashboard/admin alerts. */
  lowStockThreshold: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ProductImage {
  id: string;
  productId: string;
  variantId: string | null;
  url: string;
  altText: string | null;
  sortOrder: number;
  isPrimary: boolean;
  createdAt: string;
}

export interface Product {
  id: string;
  categoryId: string;
  brandId: string;
  sizeChartId: string | null;
  slug: string;
  titleTranslations: LocalizedText;
  descriptionTranslations: LocalizedText;
  audience: Audience;
  season: string | null;
  collection: string | null;
  fabricComposition: string | null;
  fitType: string | null;
  careInstructions: string | null;
  status: ProductStatus;
  seoMetadata: SeoMetadata | null;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
  variants: ProductVariant[];
  images: ProductImage[];
  attributes: ProductAttribute[];
  sizeChart?: SizeChart | null;
  category?: Category;
  brand?: Brand;
}

// ─── Pricing types ───────────────────────────────────────────────────────────

export interface CurrencyInfo {
  code: string;
  name: string;
  symbol: string;
  decimalDigits: number;
  minorUnitFactor: number;
  isActive?: boolean;
}

export interface PriceList {
  id: string;
  marketCode: string;
  currency: CurrencyInfo;
  name: string;
  isActive: boolean;
  validFrom: string;
  validTo: string | null;
  createdAt: string;
  updatedAt: string;
  itemCount: number;
  isCurrentlyValid: boolean;
}

export interface PriceListItemVariant {
  id: string;
  productId: string;
  sku: string;
  sizeLabel: string;
  colorName: string;
  isActive: boolean;
}

export interface PriceListItem {
  id: string;
  priceListId: string;
  variant: PriceListItemVariant;
  amountMinorUnits: string;
  compareAtAmountMinorUnits: string | null;
  createdAt: string;
  updatedAt: string;
}

/** Internal row shape; the API response hydrates `variant`. */
interface PriceItemRecord {
  id: string;
  priceListId: string;
  variantId: string;
  amountMinorUnits: string;
  compareAtAmountMinorUnits: string | null;
  createdAt: string;
  updatedAt: string;
}

// ─── Staff types ─────────────────────────────────────────────────────────────

export interface StaffRole {
  id: string;
  name: string;
  description: string;
}

export interface StaffUserRef {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
}

export interface StaffMember {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  phoneNumber: string | null;
  isActive: boolean;
  isEmailVerified: boolean;
  mfaEnabled: boolean;
  roles: StaffRole[];
  lastLoginAt: string | null;
  createdAt: string;
  updatedAt: string;
  activeSessionCount: number;
}

export interface StaffInvitation {
  id: string;
  email: string;
  roles: StaffRole[];
  status: InvitationStatus;
  invitedBy: StaffUserRef;
  expiresAt: string;
  lastSentAt: string;
  acceptedAt: string | null;
  revokedAt: string | null;
  acceptedBy: StaffUserRef | null;
  createdAt: string;
  updatedAt: string;
  emailDispatched?: boolean;
  emailDelivery?: TransactionalEmailDelivery | null;
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function delay(ms = 120): Promise<void> {
  requireMockMode();
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function now(): string {
  return new Date().toISOString();
}

function slugify(value: string, maxLength = 200): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, maxLength)
    .replace(/-+$/g, '');
}

function normalizeSku(value: string): string {
  return value
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function paginate<T>(items: T[], params?: PageParams): PaginatedResponse<T> {
  const page = Math.max(1, params?.page ?? 1);
  const limit = Math.min(100, Math.max(1, params?.limit ?? 20));
  const search = params?.search?.trim().toLowerCase();
  const filtered = search
    ? items.filter((item) => JSON.stringify(item).toLowerCase().includes(search))
    : items;
  const start = (page - 1) * limit;
  return {
    data: filtered.slice(start, start + limit),
    total: filtered.length,
    page,
    limit,
    totalPages: Math.max(1, Math.ceil(filtered.length / limit)),
  };
}

function newId(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 9)}`;
}

function requireValue(value: string | undefined, field: string): string {
  if (!value || value.trim().length === 0) {
    throw new Error(`${field} is required.`);
  }
  return value.trim();
}

function assertUniqueSlug(
  slug: string,
  items: Array<{ id: string; slug: string }>,
  excludeId?: string,
): void {
  if (items.some((item) => item.slug === slug && item.id !== excludeId)) {
    throw new Error(`A resource with the slug "${slug}" already exists.`);
  }
}

// ─── Constants ───────────────────────────────────────────────────────────────

export const AUDIENCES: Audience[] = ['MEN', 'WOMEN', 'KIDS', 'UNISEX'];

export const STAFF_ROLES: StaffRole[] = [
  {
    id: 'SUPER_ADMIN',
    name: 'Super Administrator',
    description: 'Full platform control, cross-market configuration and staff management.',
  },
  {
    id: 'STORE_ADMIN',
    name: 'Store Administrator',
    description: 'Broad operational access without refunds, payments, user or market management.',
  },
  {
    id: 'CATALOG_MANAGER',
    name: 'Catalogue Manager',
    description: 'Products, variants, size charts, brands and media.',
  },
  {
    id: 'INVENTORY_MANAGER',
    name: 'Inventory Manager',
    description: 'Warehouses, stock ledgers, counts and transfers.',
  },
  {
    id: 'ORDER_MANAGER',
    name: 'Order Manager',
    description: 'Order lifecycle, fulfillment and cancellations.',
  },
  {
    id: 'FINANCE_MANAGER',
    name: 'Finance Manager',
    description: 'Payments, refunds, reconciliations and COD remittance.',
  },
  {
    id: 'SUPPORT_AGENT',
    name: 'Support Agent',
    description: 'Customer queries, returns and order assistance.',
  },
  {
    id: 'DELIVERY_MANAGER',
    name: 'Delivery Manager',
    description: 'Riders, courier integrations and RMA logistics.',
  },
];

export function roleById(id: string): StaffRole | undefined {
  return STAFF_ROLES.find((role) => role.id === id);
}

function staffRole(id: string): StaffRole {
  const role = roleById(id);
  if (!role) throw new Error(`Unknown staff role: ${id}`);
  return role;
}

export const CURRENCIES: CurrencyInfo[] = [
  {
    code: 'PKR',
    name: 'Pakistani Rupee',
    symbol: '₨',
    decimalDigits: 2,
    minorUnitFactor: 100,
    isActive: true,
  },
  {
    code: 'GBP',
    name: 'Pound Sterling',
    symbol: '£',
    decimalDigits: 2,
    minorUnitFactor: 100,
    isActive: true,
  },
  {
    code: 'USD',
    name: 'US Dollar',
    symbol: '$',
    decimalDigits: 2,
    minorUnitFactor: 100,
    isActive: true,
  },
  {
    code: 'AED',
    name: 'UAE Dirham',
    symbol: 'د.إ',
    decimalDigits: 2,
    minorUnitFactor: 100,
    isActive: true,
  },
  {
    code: 'SAR',
    name: 'Saudi Riyal',
    symbol: '﷼',
    decimalDigits: 2,
    minorUnitFactor: 100,
    isActive: true,
  },
  {
    code: 'EUR',
    name: 'Euro',
    symbol: '€',
    decimalDigits: 2,
    minorUnitFactor: 100,
    isActive: true,
  },
  // Formatter coverage for 0- and 3-decimal currencies (not market defaults).
  {
    code: 'JPY',
    name: 'Japanese Yen',
    symbol: '¥',
    decimalDigits: 0,
    minorUnitFactor: 1,
    isActive: true,
  },
  {
    code: 'BHD',
    name: 'Bahraini Dinar',
    symbol: 'BD',
    decimalDigits: 3,
    minorUnitFactor: 1000,
    isActive: true,
  },
];

export function currencyByCode(code: string): CurrencyInfo | undefined {
  return CURRENCIES.find((currency) => currency.code === code);
}

export const MARKET_CODES = ['PK', 'GB', 'US', 'AE', 'SA', 'DE'] as const;

// ─── Mock data ───────────────────────────────────────────────────────────────

const NOW = now();

let _categories: Category[] =
  process.env.NODE_ENV === 'production'
    ? []
    : [
        {
          id: 'cat-1',
          parentId: null,
          slug: 'men',
          nameTranslations: { en: 'Men', ur: 'مرد' },
          descriptionTranslations: { en: 'Contemporary menswear.' },
          imageUrl: '/images/categories/men.jpg',
          audience: 'MEN',
          displayOrder: 0,
          isActive: true,
          createdAt: NOW,
          updatedAt: NOW,
        },
        {
          id: 'cat-2',
          parentId: null,
          slug: 'women',
          nameTranslations: { en: 'Women', ur: 'خواتین' },
          descriptionTranslations: { en: 'Modern womenswear.' },
          imageUrl: '/images/categories/women.jpg',
          audience: 'WOMEN',
          displayOrder: 1,
          isActive: true,
          createdAt: NOW,
          updatedAt: NOW,
        },
        {
          id: 'cat-3',
          parentId: null,
          slug: 'kids',
          nameTranslations: { en: 'Kids', ur: 'بچے' },
          descriptionTranslations: { en: 'Playful everyday pieces.' },
          imageUrl: '/images/categories/kids.jpg',
          audience: 'KIDS',
          displayOrder: 2,
          isActive: true,
          createdAt: NOW,
          updatedAt: NOW,
        },
        {
          id: 'cat-5',
          parentId: null,
          slug: 'accessories',
          nameTranslations: { en: 'Accessories', ur: 'لوازمات' },
          descriptionTranslations: { en: 'Bags, watches and finishing pieces.' },
          imageUrl: '/images/catalogue/leather-bag.jpg',
          audience: 'UNISEX',
          displayOrder: 3,
          isActive: true,
          createdAt: NOW,
          updatedAt: NOW,
        },
        {
          id: 'cat-4',
          parentId: 'cat-1',
          slug: 'men-shirts',
          nameTranslations: { en: 'Men — Shirts', ur: 'قمیضیں' },
          descriptionTranslations: { en: 'Oxford, linen and casual shirts.' },
          imageUrl: '/images/catalogue/oxford-shirt.jpg',
          audience: 'MEN',
          displayOrder: 0,
          isActive: true,
          createdAt: NOW,
          updatedAt: NOW,
        },
        {
          id: 'cat-6',
          parentId: 'cat-1',
          slug: 'men-trousers',
          nameTranslations: { en: 'Men — Trousers', ur: 'پتلون' },
          descriptionTranslations: { en: 'Chinos and tailored trousers.' },
          imageUrl: '/images/catalogue/chino-trousers.jpg',
          audience: 'MEN',
          displayOrder: 1,
          isActive: true,
          createdAt: NOW,
          updatedAt: NOW,
        },
        {
          id: 'cat-7',
          parentId: 'cat-2',
          slug: 'women-dresses',
          nameTranslations: { en: 'Women — Dresses', ur: 'کپڑے' },
          descriptionTranslations: { en: 'Day dresses and occasion wear.' },
          imageUrl: '/images/categories/women.jpg',
          audience: 'WOMEN',
          displayOrder: 0,
          isActive: true,
          createdAt: NOW,
          updatedAt: NOW,
        },
      ];

let _brands: Brand[] =
  process.env.NODE_ENV === 'production'
    ? []
    : [
        {
          id: 'brand-1',
          name: 'Veyora Basics',
          slug: 'veyora-basics',
          description: 'Everyday essentials cut for daily wear across Pakistan and export markets.',
          logoUrl: '/images/brands/veyora-basics.jpg',
          isActive: true,
          createdAt: NOW,
          updatedAt: NOW,
        },
        {
          id: 'brand-2',
          name: 'Veyora Premium',
          slug: 'veyora-premium',
          description: 'Elevated fabrics and finishing for seasonal capsule collections.',
          logoUrl: '/images/brands/veyora-premium.jpg',
          isActive: true,
          createdAt: NOW,
          updatedAt: NOW,
        },
        {
          id: 'brand-3',
          name: 'Lahore Atelier',
          slug: 'lahore-atelier',
          description: 'South Asian craft silhouettes with modern construction.',
          logoUrl: '/images/brands/veyora-premium.jpg',
          isActive: true,
          createdAt: NOW,
          updatedAt: NOW,
        },
      ];

let _sizeCharts: SizeChart[] =
  process.env.NODE_ENV === 'production'
    ? []
    : [
        {
          id: 'sc-1',
          name: 'Standard Shirt Sizes',
          audience: 'MEN',
          categoryId: 'cat-4',
          unit: 'INCH',
          dimensionsMatrix: {
            columns: [
              { key: 'chest', label: { en: 'Chest' }, unit: 'INCH' },
              { key: 'length', label: { en: 'Length' }, unit: 'INCH' },
            ],
            rows: [
              { size: 'S', values: { chest: 36, length: 28 } },
              { size: 'M', values: { chest: 38, length: 29 } },
              { size: 'L', values: { chest: 40, length: 30 } },
              { size: 'XL', values: { chest: 42, length: 31 } },
            ],
            notes: { en: 'Garment measurements.' },
          },
          createdAt: NOW,
          updatedAt: NOW,
        },
        {
          id: 'sc-2',
          name: 'Kids Tee Sizes',
          audience: 'KIDS',
          categoryId: 'cat-3',
          unit: 'CM',
          dimensionsMatrix: {
            columns: [
              { key: 'chest', label: { en: 'Chest' }, unit: 'CM' },
              { key: 'length', label: { en: 'Length' }, unit: 'CM' },
            ],
            rows: [
              { size: '4Y', values: { chest: 58, length: 42 } },
              { size: '6Y', values: { chest: 62, length: 46 } },
            ],
          },
          createdAt: NOW,
          updatedAt: NOW,
        },
      ];

let _products: Product[] =
  process.env.NODE_ENV === 'production'
    ? []
    : [
        {
          id: 'prod-1',
          categoryId: 'cat-4',
          brandId: 'brand-1',
          sizeChartId: 'sc-1',
          slug: 'classic-oxford-shirt',
          titleTranslations: { en: 'Classic Oxford Shirt', ur: 'آکسفورڈ شرٹ' },
          descriptionTranslations: {
            en: 'A timeless oxford button-down.',
            ur: 'ایک کلاسک آکسفورڈ شرٹ۔',
          },
          audience: 'MEN',
          season: 'Autumn 2026',
          collection: 'Everyday',
          fabricComposition: '100% Cotton',
          fitType: 'Regular',
          careInstructions: 'Machine wash cold.',
          status: 'ACTIVE',
          seoMetadata: {
            title: 'Classic Oxford Shirt | Veyora',
            description: 'A timeless oxford button-down.',
            keywords: ['oxford', 'shirt', 'cotton'],
          },
          archivedAt: null,
          createdAt: NOW,
          updatedAt: NOW,
          variants: [
            {
              id: 'var-1-1',
              productId: 'prod-1',
              sku: 'OXF-NAVY-S',
              barcode: null,
              sizeLabel: 'S',
              colorName: 'Navy',
              colorHex: '#000080',
              weightGrams: 500,
              stockOnHand: 24,
              lowStockThreshold: 5,
              isActive: true,
              createdAt: NOW,
              updatedAt: NOW,
            },
            {
              id: 'var-1-2',
              productId: 'prod-1',
              sku: 'OXF-WHITE-M',
              barcode: null,
              sizeLabel: 'M',
              colorName: 'White',
              colorHex: '#FFFFFF',
              weightGrams: 500,
              stockOnHand: 24,
              lowStockThreshold: 5,
              isActive: true,
              createdAt: NOW,
              updatedAt: NOW,
            },
          ],
          images: [
            {
              id: 'img-1-1',
              productId: 'prod-1',
              variantId: null,
              url: '/images/catalogue/oxford-shirt.jpg',
              altText: 'Classic Oxford Shirt front view',
              sortOrder: 0,
              isPrimary: true,
              createdAt: NOW,
            },
            {
              id: 'img-1-2',
              productId: 'prod-1',
              variantId: null,
              url: '/images/catalogue/linen-shirt.jpg',
              altText: 'Classic Oxford Shirt detail',
              sortOrder: 1,
              isPrimary: false,
              createdAt: NOW,
            },
          ],
          attributes: [
            { id: 'attr-1', name: 'Material', value: '100% Cotton', sortOrder: 0 },
            { id: 'attr-2', name: 'Fit', value: 'Regular', sortOrder: 1 },
          ],
        },
        {
          id: 'prod-2',
          categoryId: 'cat-6',
          brandId: 'brand-1',
          sizeChartId: null,
          slug: 'slim-chino-trousers',
          titleTranslations: { en: 'Slim Chino Trousers', ur: 'چینو ٹراؤزر' },
          descriptionTranslations: { en: 'Modern slim-fit chinos with a soft stretch waistband.' },
          audience: 'MEN',
          season: 'All year',
          collection: 'Everyday',
          fabricComposition: '98% Cotton, 2% Elastane',
          fitType: 'Slim',
          careInstructions: 'Machine wash cold.',
          status: 'ACTIVE',
          seoMetadata: null,
          archivedAt: null,
          createdAt: NOW,
          updatedAt: NOW,
          variants: [
            {
              id: 'var-2-1',
              productId: 'prod-2',
              sku: 'CHN-KHAKI-32',
              barcode: null,
              sizeLabel: '32',
              colorName: 'Khaki',
              colorHex: '#C3B091',
              weightGrams: 450,
              stockOnHand: 12,
              lowStockThreshold: 3,
              isActive: true,
              createdAt: NOW,
              updatedAt: NOW,
            },
            {
              id: 'var-2-2',
              productId: 'prod-2',
              sku: 'CHN-NAVY-34',
              barcode: null,
              sizeLabel: '34',
              colorName: 'Navy',
              colorHex: '#000080',
              weightGrams: 450,
              stockOnHand: 12,
              lowStockThreshold: 3,
              isActive: true,
              createdAt: NOW,
              updatedAt: NOW,
            },
          ],
          images: [
            {
              id: 'img-2-1',
              productId: 'prod-2',
              variantId: null,
              url: '/images/catalogue/chino-trousers.jpg',
              altText: 'Slim chino trousers',
              sortOrder: 0,
              isPrimary: true,
              createdAt: NOW,
            },
          ],
          attributes: [
            { id: 'attr-3', name: 'Material', value: '98% Cotton, 2% Elastane', sortOrder: 0 },
          ],
        },
        {
          id: 'prod-3',
          categoryId: 'cat-7',
          brandId: 'brand-3',
          sizeChartId: null,
          slug: 'floral-lawn-suit',
          titleTranslations: { en: 'Floral Lawn Suit', ur: 'فلورل لان سوٹ' },
          descriptionTranslations: { en: 'Premium embroidered lawn suit for warm evenings.' },
          audience: 'WOMEN',
          season: 'Summer 2026',
          collection: 'Lawn',
          fabricComposition: 'Pure Lawn',
          fitType: 'Regular',
          careInstructions: 'Hand wash separately.',
          status: 'ACTIVE',
          seoMetadata: null,
          archivedAt: null,
          createdAt: NOW,
          updatedAt: NOW,
          variants: [
            {
              id: 'var-3-1',
              productId: 'prod-3',
              sku: 'LWN-FLORAL-S',
              barcode: null,
              sizeLabel: 'S',
              colorName: 'Floral',
              colorHex: null,
              weightGrams: 350,
              stockOnHand: 8,
              lowStockThreshold: 3,
              isActive: true,
              createdAt: NOW,
              updatedAt: NOW,
            },
            {
              id: 'var-3-2',
              productId: 'prod-3',
              sku: 'LWN-FLORAL-M',
              barcode: null,
              sizeLabel: 'M',
              colorName: 'Floral',
              colorHex: null,
              weightGrams: 360,
              stockOnHand: 8,
              lowStockThreshold: 3,
              isActive: true,
              createdAt: NOW,
              updatedAt: NOW,
            },
          ],
          images: [
            {
              id: 'img-3-1',
              productId: 'prod-3',
              variantId: null,
              url: '/images/catalogue/floral-lawn.jpg',
              altText: 'Floral lawn suit',
              sortOrder: 0,
              isPrimary: true,
              createdAt: NOW,
            },
            {
              id: 'img-3-2',
              productId: 'prod-3',
              variantId: null,
              url: '/images/catalogue/women-dress.jpg',
              altText: 'Floral lawn suit styled look',
              sortOrder: 1,
              isPrimary: false,
              createdAt: NOW,
            },
          ],
          attributes: [{ id: 'attr-4', name: 'Fabric', value: 'Pure Lawn', sortOrder: 0 }],
        },
        {
          id: 'prod-4',
          categoryId: 'cat-3',
          brandId: 'brand-1',
          sizeChartId: 'sc-2',
          slug: 'kids-printed-tee',
          titleTranslations: { en: 'Kids Printed Tee', ur: 'بچوں کی ٹی شرٹ' },
          descriptionTranslations: { en: 'Soft jersey tee with playful print for everyday play.' },
          audience: 'KIDS',
          season: 'Summer 2026',
          collection: 'Play',
          fabricComposition: '100% Cotton',
          fitType: 'Regular',
          careInstructions: 'Machine wash warm.',
          status: 'DRAFT',
          seoMetadata: null,
          archivedAt: null,
          createdAt: NOW,
          updatedAt: NOW,
          variants: [
            {
              id: 'var-4-1',
              productId: 'prod-4',
              sku: 'KID-TEE-4Y',
              barcode: null,
              sizeLabel: '4Y',
              colorName: 'Yellow',
              colorHex: '#F6E05E',
              weightGrams: 180,
              stockOnHand: 8,
              lowStockThreshold: 3,
              isActive: true,
              createdAt: NOW,
              updatedAt: NOW,
            },
            {
              id: 'var-4-2',
              productId: 'prod-4',
              sku: 'KID-TEE-6Y',
              barcode: null,
              sizeLabel: '6Y',
              colorName: 'Blue',
              colorHex: '#3182CE',
              weightGrams: 200,
              stockOnHand: 8,
              lowStockThreshold: 3,
              isActive: true,
              createdAt: NOW,
              updatedAt: NOW,
            },
          ],
          images: [
            {
              id: 'img-4-1',
              productId: 'prod-4',
              variantId: null,
              url: '/images/catalogue/kids-tee.jpg',
              altText: 'Kids printed tee',
              sortOrder: 0,
              isPrimary: true,
              createdAt: NOW,
            },
          ],
          attributes: [{ id: 'attr-5', name: 'Age range', value: '4–8 years', sortOrder: 0 }],
        },
        {
          id: 'prod-5',
          categoryId: 'cat-4',
          brandId: 'brand-2',
          sizeChartId: 'sc-1',
          slug: 'linen-summer-shirt',
          titleTranslations: { en: 'Linen Summer Shirt' },
          descriptionTranslations: { en: 'Lightweight linen shirt for warm days.' },
          audience: 'MEN',
          season: 'Summer 2025',
          collection: 'Archive',
          fabricComposition: '100% Linen',
          fitType: 'Relaxed',
          careInstructions: 'Machine wash cold.',
          status: 'ARCHIVED',
          seoMetadata: null,
          archivedAt: NOW,
          createdAt: NOW,
          updatedAt: NOW,
          variants: [
            {
              id: 'var-5-1',
              productId: 'prod-5',
              sku: 'LIN-SAND-M',
              barcode: null,
              sizeLabel: 'M',
              colorName: 'Sand',
              colorHex: '#D6C6A8',
              weightGrams: 300,
              stockOnHand: 8,
              lowStockThreshold: 3,
              isActive: false,
              createdAt: NOW,
              updatedAt: NOW,
            },
          ],
          images: [
            {
              id: 'img-5-1',
              productId: 'prod-5',
              variantId: null,
              url: '/images/catalogue/linen-shirt.jpg',
              altText: 'Linen summer shirt',
              sortOrder: 0,
              isPrimary: true,
              createdAt: NOW,
            },
          ],
          attributes: [],
        },
        {
          id: 'prod-6',
          categoryId: 'cat-7',
          brandId: 'brand-2',
          sizeChartId: null,
          slug: 'soft-day-dress',
          titleTranslations: { en: 'Soft Day Dress', ur: 'نرم ڈے ڈریس' },
          descriptionTranslations: { en: 'Fluid midi dress for daytime occasions.' },
          audience: 'WOMEN',
          season: 'Spring 2026',
          collection: 'City',
          fabricComposition: 'Viscose blend',
          fitType: 'Relaxed',
          careInstructions: 'Gentle cold wash.',
          status: 'ACTIVE',
          seoMetadata: null,
          archivedAt: null,
          createdAt: NOW,
          updatedAt: NOW,
          variants: [
            {
              id: 'var-6-1',
              productId: 'prod-6',
              sku: 'DRS-SOFT-S',
              barcode: null,
              sizeLabel: 'S',
              colorName: 'Ivory',
              colorHex: '#F7F3EB',
              weightGrams: 320,
              stockOnHand: 8,
              lowStockThreshold: 3,
              isActive: true,
              createdAt: NOW,
              updatedAt: NOW,
            },
            {
              id: 'var-6-2',
              productId: 'prod-6',
              sku: 'DRS-SOFT-M',
              barcode: null,
              sizeLabel: 'M',
              colorName: 'Ivory',
              colorHex: '#F7F3EB',
              weightGrams: 340,
              stockOnHand: 8,
              lowStockThreshold: 3,
              isActive: true,
              createdAt: NOW,
              updatedAt: NOW,
            },
          ],
          images: [
            {
              id: 'img-6-1',
              productId: 'prod-6',
              variantId: null,
              url: '/images/catalogue/women-dress.jpg',
              altText: 'Soft day dress',
              sortOrder: 0,
              isPrimary: true,
              createdAt: NOW,
            },
          ],
          attributes: [{ id: 'attr-6', name: 'Length', value: 'Midi', sortOrder: 0 }],
        },
        {
          id: 'prod-7',
          categoryId: 'cat-5',
          brandId: 'brand-2',
          sizeChartId: null,
          slug: 'structured-leather-bag',
          titleTranslations: { en: 'Structured Leather Bag' },
          descriptionTranslations: { en: 'Compact leather bag with structured silhouette.' },
          audience: 'UNISEX',
          season: 'All year',
          collection: 'Accessories',
          fabricComposition: 'Full-grain leather',
          fitType: null,
          careInstructions: 'Wipe clean with a soft cloth.',
          status: 'ACTIVE',
          seoMetadata: null,
          archivedAt: null,
          createdAt: NOW,
          updatedAt: NOW,
          variants: [
            {
              id: 'var-7-1',
              productId: 'prod-7',
              sku: 'BAG-LEATHER-ONE',
              barcode: null,
              sizeLabel: 'ONE',
              colorName: 'Cognac',
              colorHex: '#9C6B3C',
              weightGrams: 780,
              stockOnHand: 24,
              lowStockThreshold: 5,
              isActive: true,
              createdAt: NOW,
              updatedAt: NOW,
            },
          ],
          images: [
            {
              id: 'img-7-1',
              productId: 'prod-7',
              variantId: null,
              url: '/images/catalogue/leather-bag.jpg',
              altText: 'Structured leather bag',
              sortOrder: 0,
              isPrimary: true,
              createdAt: NOW,
            },
          ],
          attributes: [{ id: 'attr-7', name: 'Hardware', value: 'Brushed gold', sortOrder: 0 }],
        },
        {
          id: 'prod-8',
          categoryId: 'cat-5',
          brandId: 'brand-1',
          sizeChartId: null,
          slug: 'classic-wristwatch',
          titleTranslations: { en: 'Classic Wristwatch' },
          descriptionTranslations: { en: 'Minimal dial watch with leather strap.' },
          audience: 'UNISEX',
          season: 'All year',
          collection: 'Accessories',
          fabricComposition: 'Stainless steel / leather',
          fitType: null,
          careInstructions: 'Avoid water exposure.',
          status: 'ACTIVE',
          seoMetadata: null,
          archivedAt: null,
          createdAt: NOW,
          updatedAt: NOW,
          variants: [
            {
              id: 'var-8-1',
              productId: 'prod-8',
              sku: 'WCH-CLASSIC-ONE',
              barcode: null,
              sizeLabel: 'ONE',
              colorName: 'Black',
              colorHex: '#1A202C',
              weightGrams: 95,
              stockOnHand: 8,
              lowStockThreshold: 3,
              isActive: true,
              createdAt: NOW,
              updatedAt: NOW,
            },
          ],
          images: [
            {
              id: 'img-8-1',
              productId: 'prod-8',
              variantId: null,
              url: '/images/catalogue/classic-watch.jpg',
              altText: 'Classic wristwatch',
              sortOrder: 0,
              isPrimary: true,
              createdAt: NOW,
            },
          ],
          attributes: [{ id: 'attr-8', name: 'Movement', value: 'Quartz', sortOrder: 0 }],
        },
      ];

let _priceLists: Array<Omit<PriceList, 'itemCount' | 'isCurrentlyValid'>> =
  process.env.NODE_ENV === 'production'
    ? []
    : [
        {
          id: 'pl-1',
          marketCode: 'PK',
          currency: currencyByCode('PKR')!,
          name: 'Pakistan PKR — Retail',
          isActive: true,
          validFrom: '2026-09-01T00:00:00.000Z',
          validTo: null,
          createdAt: NOW,
          updatedAt: NOW,
        },
        {
          id: 'pl-2',
          marketCode: 'US',
          currency: currencyByCode('USD')!,
          name: 'United States USD — Export',
          isActive: true,
          validFrom: '2026-01-01T00:00:00.000Z',
          validTo: null,
          createdAt: NOW,
          updatedAt: NOW,
        },
        {
          id: 'pl-3',
          marketCode: 'GB',
          currency: currencyByCode('GBP')!,
          name: 'United Kingdom GBP — Launch',
          isActive: true,
          validFrom: '2026-01-01T00:00:00.000Z',
          validTo: '2026-12-31T23:59:59.000Z',
          createdAt: NOW,
          updatedAt: NOW,
        },
        {
          id: 'pl-4',
          marketCode: 'AE',
          currency: currencyByCode('AED')!,
          name: 'United Arab Emirates AED — Gulf',
          isActive: true,
          validFrom: '2026-03-01T00:00:00.000Z',
          validTo: null,
          createdAt: NOW,
          updatedAt: NOW,
        },
        {
          id: 'pl-5',
          marketCode: 'SA',
          currency: currencyByCode('SAR')!,
          name: 'Saudi Arabia SAR — Expansion',
          isActive: true,
          validFrom: '2026-06-01T00:00:00.000Z',
          validTo: null,
          createdAt: NOW,
          updatedAt: NOW,
        },
        {
          id: 'pl-6',
          marketCode: 'DE',
          currency: currencyByCode('EUR')!,
          name: 'Germany EUR — EU Launch',
          isActive: false,
          validFrom: '2027-01-01T00:00:00.000Z',
          validTo: null,
          createdAt: NOW,
          updatedAt: NOW,
        },
      ];

let _priceItems: PriceItemRecord[] =
  process.env.NODE_ENV === 'production'
    ? []
    : [
        {
          id: 'pi-1',
          priceListId: 'pl-1',
          variantId: 'var-1-1',
          amountMinorUnits: '299900',
          compareAtAmountMinorUnits: '349900',
          createdAt: NOW,
          updatedAt: NOW,
        },
        {
          id: 'pi-2',
          priceListId: 'pl-1',
          variantId: 'var-1-2',
          amountMinorUnits: '299900',
          compareAtAmountMinorUnits: null,
          createdAt: NOW,
          updatedAt: NOW,
        },
        {
          id: 'pi-3',
          priceListId: 'pl-1',
          variantId: 'var-2-1',
          amountMinorUnits: '399900',
          compareAtAmountMinorUnits: null,
          createdAt: NOW,
          updatedAt: NOW,
        },
        {
          id: 'pi-6',
          priceListId: 'pl-1',
          variantId: 'var-7-1',
          amountMinorUnits: '1899900',
          compareAtAmountMinorUnits: '2199900',
          createdAt: NOW,
          updatedAt: NOW,
        },
        {
          id: 'pi-4',
          priceListId: 'pl-2',
          variantId: 'var-1-1',
          amountMinorUnits: '1099',
          compareAtAmountMinorUnits: null,
          createdAt: NOW,
          updatedAt: NOW,
        },
        {
          id: 'pi-7',
          priceListId: 'pl-2',
          variantId: 'var-8-1',
          amountMinorUnits: '14900',
          compareAtAmountMinorUnits: null,
          createdAt: NOW,
          updatedAt: NOW,
        },
        {
          id: 'pi-5',
          priceListId: 'pl-3',
          variantId: 'var-3-1',
          amountMinorUnits: '2499',
          compareAtAmountMinorUnits: null,
          createdAt: NOW,
          updatedAt: NOW,
        },
        {
          id: 'pi-8',
          priceListId: 'pl-4',
          variantId: 'var-6-1',
          amountMinorUnits: '28900',
          compareAtAmountMinorUnits: '32900',
          createdAt: NOW,
          updatedAt: NOW,
        },
        {
          id: 'pi-9',
          priceListId: 'pl-5',
          variantId: 'var-3-1',
          amountMinorUnits: '29900',
          compareAtAmountMinorUnits: null,
          createdAt: NOW,
          updatedAt: NOW,
        },
        {
          id: 'pi-10',
          priceListId: 'pl-6',
          variantId: 'var-1-1',
          amountMinorUnits: '9990',
          compareAtAmountMinorUnits: null,
          createdAt: NOW,
          updatedAt: NOW,
        },
      ];

let _staff: StaffMember[] =
  process.env.NODE_ENV === 'production'
    ? []
    : [
        {
          id: 'staff-1',
          email: 'admin@veyora.pk',
          firstName: 'Ayesha',
          lastName: 'Malik',
          phoneNumber: '+923001234567',
          isActive: true,
          isEmailVerified: true,
          mfaEnabled: true,
          roles: [staffRole('SUPER_ADMIN')],
          lastLoginAt: NOW,
          createdAt: NOW,
          updatedAt: NOW,
          activeSessionCount: 2,
        },
        {
          id: 'staff-2',
          email: 'catalogue@veyora.pk',
          firstName: 'Bilal',
          lastName: 'Ahmed',
          phoneNumber: null,
          isActive: true,
          isEmailVerified: true,
          mfaEnabled: true,
          roles: [staffRole('CATALOG_MANAGER')],
          lastLoginAt: NOW,
          createdAt: NOW,
          updatedAt: NOW,
          activeSessionCount: 1,
        },
        {
          id: 'staff-3',
          email: 'ops@veyora.pk',
          firstName: 'Sara',
          lastName: 'Khan',
          phoneNumber: null,
          isActive: false,
          isEmailVerified: true,
          mfaEnabled: false,
          roles: [staffRole('ORDER_MANAGER')],
          lastLoginAt: null,
          createdAt: NOW,
          updatedAt: NOW,
          activeSessionCount: 0,
        },
        {
          id: 'staff-4',
          email: 'finance@veyora.pk',
          firstName: 'Omar',
          lastName: 'Raza',
          phoneNumber: null,
          isActive: true,
          isEmailVerified: true,
          mfaEnabled: false,
          roles: [staffRole('FINANCE_MANAGER')],
          lastLoginAt: null,
          createdAt: NOW,
          updatedAt: NOW,
          activeSessionCount: 0,
        },
      ];

const _invitationTokens = new Map<string, string>(
  process.env.NODE_ENV === 'production'
    ? []
    : [
        ['inv-1', 'demo-invitation-token'],
        ['inv-3', 'expired-demo-token'],
      ],
);

let _invitations: StaffInvitation[] =
  process.env.NODE_ENV === 'production'
    ? []
    : [
        {
          id: 'inv-1',
          email: 'newstaff@veyora.pk',
          roles: [staffRole('CATALOG_MANAGER')],
          status: 'PENDING',
          invitedBy: {
            id: 'staff-1',
            email: 'admin@veyora.pk',
            firstName: 'Ayesha',
            lastName: 'Malik',
          },
          expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
          lastSentAt: NOW,
          acceptedAt: null,
          revokedAt: null,
          acceptedBy: null,
          createdAt: NOW,
          updatedAt: NOW,
        },
        {
          id: 'inv-2',
          email: 'oldstaff@veyora.pk',
          roles: [staffRole('ORDER_MANAGER')],
          status: 'REVOKED',
          invitedBy: {
            id: 'staff-1',
            email: 'admin@veyora.pk',
            firstName: 'Ayesha',
            lastName: 'Malik',
          },
          expiresAt: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(),
          lastSentAt: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString(),
          acceptedAt: null,
          revokedAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString(),
          acceptedBy: null,
          createdAt: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000).toISOString(),
          updatedAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString(),
        },
        {
          id: 'inv-3',
          email: 'expired@veyora.pk',
          roles: [staffRole('SUPPORT_AGENT')],
          status: 'PENDING',
          invitedBy: {
            id: 'staff-1',
            email: 'admin@veyora.pk',
            firstName: 'Ayesha',
            lastName: 'Malik',
          },
          expiresAt: new Date(Date.now() - 60 * 60 * 1000).toISOString(),
          lastSentAt: new Date(Date.now() - 4 * 24 * 60 * 60 * 1000).toISOString(),
          acceptedAt: null,
          revokedAt: null,
          acceptedBy: null,
          createdAt: new Date(Date.now() - 4 * 24 * 60 * 60 * 1000).toISOString(),
          updatedAt: new Date(Date.now() - 4 * 24 * 60 * 60 * 1000).toISOString(),
        },
      ];

// ─── Local persistence (browser only) ────────────────────────────────────────

const MOCK_STORAGE_KEY = 'veyora_mock_admin_state_v1';

interface PersistedMockState {
  categories: Category[];
  brands: Brand[];
  sizeCharts: SizeChart[];
  products: Product[];
  priceLists: Array<Omit<PriceList, 'itemCount' | 'isCurrentlyValid'>>;
  priceItems: PriceItemRecord[];
  staff: StaffMember[];
  invitations: StaffInvitation[];
  invitationTokens: Array<[string, string]>;
}

function snapshotMockState(): PersistedMockState {
  return {
    categories: _categories,
    brands: _brands,
    sizeCharts: _sizeCharts,
    products: _products,
    priceLists: _priceLists,
    priceItems: _priceItems,
    staff: _staff,
    invitations: _invitations,
    invitationTokens: Array.from(_invitationTokens.entries()),
  };
}

function persistMockState(): void {
  if (!isMockMode() || typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(MOCK_STORAGE_KEY, JSON.stringify(snapshotMockState()));
  } catch {
    // Ignore quota / private-mode failures.
  }
}

function hydratePersistedMockState(): void {
  if (!isMockMode() || typeof window === 'undefined') return;
  try {
    const raw = window.localStorage.getItem(MOCK_STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as PersistedMockState;
    if (!parsed?.categories || !parsed?.products) return;
    _categories = parsed.categories;
    _brands = parsed.brands ?? _brands;
    _sizeCharts = parsed.sizeCharts ?? _sizeCharts;
    _products = parsed.products;
    _priceLists = parsed.priceLists ?? _priceLists;
    _priceItems = parsed.priceItems ?? _priceItems;
    _staff = parsed.staff ?? _staff;
    _invitations = parsed.invitations ?? _invitations;
    _invitationTokens.clear();
    for (const [id, token] of parsed.invitationTokens ?? []) {
      _invitationTokens.set(id, token);
    }
  } catch {
    // Corrupt payloads fall back to the in-memory seed.
  }
}

hydratePersistedMockState();

/** Test helper: clear persisted mock state and restore the seed snapshot. */
export function resetMockStateForTests(seed: PersistedMockState): void {
  requireMockMode();
  _categories = seed.categories;
  _brands = seed.brands;
  _sizeCharts = seed.sizeCharts;
  _products = seed.products;
  _priceLists = seed.priceLists;
  _priceItems = seed.priceItems;
  _staff = seed.staff;
  _invitations = seed.invitations;
  _invitationTokens.clear();
  for (const [id, token] of seed.invitationTokens) {
    _invitationTokens.set(id, token);
  }
  if (typeof window !== 'undefined') {
    window.localStorage?.removeItem(MOCK_STORAGE_KEY);
  }
}

export function getMockStateSnapshotForTests(): PersistedMockState {
  requireMockMode();
  return snapshotMockState();
}

// ─── Hydration helpers ───────────────────────────────────────────────────────

function hydrateProduct(product: Product): Product {
  return {
    ...product,
    category: _categories.find((category) => category.id === product.categoryId),
    brand: _brands.find((brand) => brand.id === product.brandId),
  };
}

function hydratePriceList(priceList: Omit<PriceList, 'itemCount' | 'isCurrentlyValid'>): PriceList {
  const nowTime = Date.now();
  const validFrom = new Date(priceList.validFrom).getTime();
  const validTo = priceList.validTo ? new Date(priceList.validTo).getTime() : null;
  return {
    ...priceList,
    itemCount: _priceItems.filter((item) => item.priceListId === priceList.id).length,
    isCurrentlyValid:
      priceList.isActive && validFrom <= nowTime && (validTo === null || nowTime < validTo),
  };
}

function hydratePriceItem(item: PriceItemRecord): PriceListItem {
  const variant = _products
    .flatMap((product) => product.variants)
    .find((candidate) => candidate.id === item.variantId);
  if (!variant) throw new Error(`Variant not found: ${item.variantId}`);
  return {
    ...item,
    variant: {
      id: variant.id,
      productId: variant.productId,
      sku: variant.sku,
      sizeLabel: variant.sizeLabel,
      colorName: variant.colorName,
      isActive: variant.isActive,
    },
  };
}

function deriveInvitation(invitation: StaffInvitation): StaffInvitation {
  if (invitation.acceptedAt) {
    return { ...invitation, status: 'ACCEPTED' };
  }
  if (invitation.revokedAt) {
    return { ...invitation, status: 'REVOKED' };
  }
  if (new Date(invitation.expiresAt).getTime() <= Date.now()) {
    return { ...invitation, status: 'EXPIRED' };
  }
  return { ...invitation, status: 'PENDING' };
}

// ─── Catalogue mock functions ────────────────────────────────────────────────

export async function mockGetCategories(): Promise<Category[]> {
  await delay();
  return _categories.filter((category) => category.isActive);
}

export async function mockGetAdminCategories(): Promise<Category[]> {
  await delay();
  // The contract returns the full tree, including inactive nodes, ordered by
  // displayOrder. The UI renders the flat list as an indented tree.
  return [..._categories].sort(
    (a, b) =>
      a.displayOrder - b.displayOrder || a.nameTranslations.en.localeCompare(b.nameTranslations.en),
  );
}

export async function mockGetCategory(id: string): Promise<Category> {
  await delay();
  const category = _categories.find((candidate) => candidate.id === id);
  if (!category) throw new Error(`Category not found: ${id}`);
  return { ...category };
}

export async function mockCreateCategory(body: Partial<Category>): Promise<Category> {
  await delay();
  const nameTranslations = body.nameTranslations;
  const englishName = requireValue(nameTranslations?.en, 'English category name');
  const slug = slugify(body.slug || englishName, 150);
  assertUniqueSlug(slug, _categories);
  if (body.parentId && !_categories.some((category) => category.id === body.parentId)) {
    throw new Error('The selected parent category does not exist.');
  }
  const category: Category = {
    id: newId('cat'),
    parentId: body.parentId ?? null,
    slug,
    nameTranslations: { ...nameTranslations, en: englishName },
    descriptionTranslations: body.descriptionTranslations ?? null,
    imageUrl: body.imageUrl?.trim() || null,
    audience: body.audience ?? 'UNISEX',
    displayOrder: body.displayOrder ?? 0,
    isActive: body.isActive ?? true,
    createdAt: now(),
    updatedAt: now(),
  };
  _categories = [..._categories, category];
  persistMockState();
  return { ...category };
}

export async function mockUpdateCategory(
  id: string,
  body: Partial<Omit<Category, 'id' | 'createdAt'>>,
): Promise<Category> {
  await delay();
  const index = _categories.findIndex((category) => category.id === id);
  if (index === -1) throw new Error(`Category not found: ${id}`);
  if (body.parentId === id) throw new Error('A category cannot be its own parent.');
  if (body.parentId && !_categories.some((category) => category.id === body.parentId)) {
    throw new Error('The selected parent category does not exist.');
  }
  if (body.isActive === false) {
    const hasChildren = _categories.some(
      (category) => category.parentId === id && category.isActive,
    );
    const hasProducts = _products.some(
      (product) => product.categoryId === id && product.status !== 'ARCHIVED',
    );
    if (hasChildren || hasProducts) {
      throw new Error(
        'Category has active children or non-archived products; move or archive them first.',
      );
    }
  }
  const slug = body.slug ? slugify(body.slug, 150) : _categories[index].slug;
  assertUniqueSlug(slug, _categories, id);
  const updated: Category = {
    ..._categories[index],
    ...body,
    slug,
    imageUrl:
      body.imageUrl === undefined ? _categories[index].imageUrl : body.imageUrl?.trim() || null,
    updatedAt: now(),
  };
  _categories = _categories.map((category) => (category.id === id ? updated : category));
  persistMockState();
  return { ...updated };
}

export async function mockDeactivateCategory(id: string): Promise<Category> {
  await delay();
  const hasChildren = _categories.some((category) => category.parentId === id);
  const hasProducts = _products.some((product) => product.categoryId === id);
  if (hasChildren || hasProducts) {
    throw new Error('The category is still in use and cannot be deactivated.');
  }
  return mockUpdateCategory(id, { isActive: false });
}

export async function mockGetBrands(
  params?: PageParams & { isActive?: boolean },
): Promise<PaginatedResponse<Brand>> {
  await delay();
  return paginate(
    params?.isActive === undefined
      ? _brands
      : _brands.filter((brand) => brand.isActive === params.isActive),
    params,
  );
}

export async function mockGetBrand(id: string): Promise<Brand> {
  await delay();
  const brand = _brands.find((candidate) => candidate.id === id);
  if (!brand) throw new Error(`Brand not found: ${id}`);
  return { ...brand };
}

export async function mockCreateBrand(body: Partial<Brand>): Promise<Brand> {
  await delay();
  const name = requireValue(body.name, 'Brand name');
  const slug = slugify(body.slug || name, 150);
  assertUniqueSlug(slug, _brands);
  const brand: Brand = {
    id: newId('brand'),
    name,
    slug,
    description: body.description ?? null,
    logoUrl: body.logoUrl ?? null,
    isActive: body.isActive ?? true,
    createdAt: now(),
    updatedAt: now(),
  };
  _brands = [..._brands, brand];
  persistMockState();
  return { ...brand };
}

export async function mockUpdateBrand(
  id: string,
  body: Partial<Omit<Brand, 'id' | 'createdAt'>>,
): Promise<Brand> {
  await delay();
  const index = _brands.findIndex((brand) => brand.id === id);
  if (index === -1) throw new Error(`Brand not found: ${id}`);
  const slug = body.slug ? slugify(body.slug, 150) : _brands[index].slug;
  assertUniqueSlug(slug, _brands, id);
  const updated: Brand = { ..._brands[index], ...body, slug, updatedAt: now() };
  _brands = _brands.map((brand) => (brand.id === id ? updated : brand));
  persistMockState();
  return { ...updated };
}

export async function mockDeactivateBrand(id: string): Promise<Brand> {
  await delay();
  persistMockState();
  return mockUpdateBrand(id, { isActive: false });
}

export async function mockGetSizeCharts(
  params?: PageParams,
): Promise<PaginatedResponse<SizeChart>> {
  await delay();
  return paginate(_sizeCharts, params);
}

export async function mockGetSizeChart(id: string): Promise<SizeChart> {
  await delay();
  const chart = _sizeCharts.find((candidate) => candidate.id === id);
  if (!chart) throw new Error(`Size chart not found: ${id}`);
  return { ...chart, dimensionsMatrix: { ...chart.dimensionsMatrix } };
}

export async function mockCreateSizeChart(body: Partial<SizeChart>): Promise<SizeChart> {
  await delay();
  const name = requireValue(body.name, 'Size chart name');
  if (body.categoryId && _sizeCharts.some((chart) => chart.categoryId === body.categoryId)) {
    throw new Error('A size chart already exists for this category.');
  }
  const chart: SizeChart = {
    id: newId('sc'),
    name,
    audience: body.audience ?? 'UNISEX',
    categoryId: body.categoryId ?? null,
    unit: body.unit ?? 'CM',
    dimensionsMatrix: body.dimensionsMatrix ?? {
      columns: [{ key: 'chest', label: { en: 'Chest' }, unit: 'CM' }],
      rows: [{ size: 'M', values: { chest: 100 } }],
    },
    createdAt: now(),
    updatedAt: now(),
  };
  _sizeCharts = [..._sizeCharts, chart];
  persistMockState();
  return { ...chart };
}

export async function mockUpdateSizeChart(
  id: string,
  body: Partial<Omit<SizeChart, 'id' | 'createdAt'>>,
): Promise<SizeChart> {
  await delay();
  const index = _sizeCharts.findIndex((chart) => chart.id === id);
  if (index === -1) throw new Error(`Size chart not found: ${id}`);
  if (
    body.categoryId &&
    _sizeCharts.some((chart) => chart.categoryId === body.categoryId && chart.id !== id)
  ) {
    throw new Error('A size chart already exists for this category.');
  }
  const updated: SizeChart = { ..._sizeCharts[index], ...body, updatedAt: now() };
  _sizeCharts = _sizeCharts.map((chart) => (chart.id === id ? updated : chart));
  persistMockState();
  return { ...updated };
}

export async function mockDeleteSizeChart(id: string): Promise<void> {
  await delay();
  if (_products.some((product) => product.sizeChartId === id)) {
    throw new Error('The size chart is still referenced by a product.');
  }
  _sizeCharts = _sizeCharts.filter((chart) => chart.id !== id);
  persistMockState();
}

export async function mockGetProducts(
  params?: PageParams & {
    status?: string;
    categoryId?: string;
    brandId?: string;
    audience?: string;
    q?: string;
  },
): Promise<PaginatedResponse<Product>> {
  await delay();
  let items = _products;
  if (params?.status) items = items.filter((product) => product.status === params.status);
  if (params?.categoryId) {
    items = items.filter((product) => product.categoryId === params.categoryId);
  }
  if (params?.brandId) items = items.filter((product) => product.brandId === params.brandId);
  if (params?.audience) items = items.filter((product) => product.audience === params.audience);
  if (params?.q?.trim()) {
    const q = params.q.trim().toLowerCase();
    items = items.filter((product) => {
      const haystack = [
        product.titleTranslations.en,
        product.titleTranslations.ur,
        product.slug,
        product.collection,
        product.season,
        ...product.variants.map((v) => v.sku),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }
  const page = paginate(items, { ...params, search: undefined });
  return { ...page, data: page.data.map(hydrateProduct) };
}

export async function mockGetProduct(id: string): Promise<Product> {
  await delay();
  const product = _products.find((candidate) => candidate.id === id);
  if (!product) throw new Error(`Product not found: ${id}`);
  return hydrateProduct(product);
}

export async function mockCreateProduct(body: Partial<Product>): Promise<Product> {
  await delay();
  const titleTranslations = body.titleTranslations;
  const englishTitle = requireValue(titleTranslations?.en, 'English product title');
  const categoryId = requireValue(body.categoryId, 'Category');
  const brandId = requireValue(body.brandId, 'Brand');
  if (!_categories.some((category) => category.id === categoryId)) {
    throw new Error('The selected category does not exist.');
  }
  if (!_brands.some((brand) => brand.id === brandId)) {
    throw new Error('The selected brand does not exist.');
  }
  const slug = slugify(body.slug || englishTitle, 200);
  assertUniqueSlug(slug, _products);
  const product: Product = {
    id: newId('prod'),
    categoryId,
    brandId,
    sizeChartId: body.sizeChartId ?? null,
    slug,
    titleTranslations: { ...titleTranslations, en: englishTitle },
    descriptionTranslations: body.descriptionTranslations ?? { en: englishTitle },
    audience: body.audience ?? 'UNISEX',
    season: body.season ?? null,
    collection: body.collection ?? null,
    fabricComposition: body.fabricComposition ?? null,
    fitType: body.fitType ?? null,
    careInstructions: body.careInstructions ?? null,
    status: 'DRAFT',
    seoMetadata: body.seoMetadata ?? null,
    archivedAt: null,
    createdAt: now(),
    updatedAt: now(),
    variants: [],
    images: [],
    attributes: [],
  };
  _products = [..._products, product];
  persistMockState();
  return hydrateProduct(product);
}

export async function mockUpdateProduct(
  id: string,
  body: Partial<Omit<Product, 'id' | 'createdAt'>>,
): Promise<Product> {
  await delay();
  const index = _products.findIndex((product) => product.id === id);
  if (index === -1) throw new Error(`Product not found: ${id}`);
  const {
    variants: _variants,
    images: _images,
    attributes: _attributes,
    category: _category,
    brand: _brand,
    ...patch
  } = body;
  const current = _products[index];
  if (patch.slug) {
    const slug = slugify(patch.slug, 200);
    assertUniqueSlug(slug, _products, id);
    patch.slug = slug;
  }
  if (patch.categoryId && !_categories.some((category) => category.id === patch.categoryId)) {
    throw new Error('The selected category does not exist.');
  }
  if (patch.brandId && !_brands.some((brand) => brand.id === patch.brandId)) {
    throw new Error('The selected brand does not exist.');
  }
  const nextStatus = patch.status ?? current.status;
  if (nextStatus === 'ACTIVE') {
    const activeVariants = current.variants.filter((variant) => variant.isActive).length;
    if (activeVariants === 0) {
      throw new Error('An active product must have at least one active variant.');
    }
  }
  const updated: Product = { ...current, ...patch, updatedAt: now() };
  _products = _products.map((product) => (product.id === id ? updated : product));
  persistMockState();
  return hydrateProduct(updated);
}

export async function mockArchiveProduct(id: string): Promise<Product> {
  await delay();
  const product = _products.find((candidate) => candidate.id === id);
  if (!product) throw new Error(`Product not found: ${id}`);
  if (product.archivedAt) return hydrateProduct(product);
  persistMockState();
  return mockUpdateProduct(id, { status: 'ARCHIVED', archivedAt: now() });
}

export async function mockCreateVariant(
  productId: string,
  body: Partial<ProductVariant>,
): Promise<ProductVariant> {
  await delay();
  const productIndex = _products.findIndex((product) => product.id === productId);
  if (productIndex === -1) throw new Error(`Product not found: ${productId}`);
  const product = _products[productIndex];
  const sizeLabel = requireValue(body.sizeLabel, 'Size label');
  const colorName = requireValue(body.colorName, 'Colour name');
  const requestedSku = body.sku || `VY-${product.slug}-${sizeLabel}-${colorName}`;
  const sku = normalizeSku(requestedSku);
  if (sku.length < 3 || sku.length > 64) {
    throw new Error('SKU must be 3–64 characters after normalization.');
  }
  if (_products.some((candidate) => candidate.variants.some((variant) => variant.sku === sku))) {
    throw new Error(`A variant with the SKU "${sku}" already exists.`);
  }
  const variant: ProductVariant = {
    id: newId('var'),
    productId,
    sku,
    barcode: body.barcode ?? null,
    sizeLabel,
    colorName,
    colorHex: body.colorHex?.toUpperCase() ?? null,
    weightGrams: body.weightGrams ?? 500,
    stockOnHand: Math.max(0, Math.floor(body.stockOnHand ?? 0)),
    lowStockThreshold: Math.max(0, Math.floor(body.lowStockThreshold ?? 5)),
    isActive: body.isActive ?? true,
    createdAt: now(),
    updatedAt: now(),
  };
  _products = _products.map((candidate) =>
    candidate.id === productId
      ? { ...candidate, variants: [...candidate.variants, variant], updatedAt: now() }
      : candidate,
  );
  persistMockState();
  return { ...variant };
}

export async function mockUpdateVariant(
  productId: string,
  variantId: string,
  body: Partial<Omit<ProductVariant, 'id' | 'productId' | 'createdAt'>>,
): Promise<ProductVariant> {
  await delay();
  const product = _products.find((candidate) => candidate.id === productId);
  if (!product) throw new Error(`Product not found: ${productId}`);
  const variant = product.variants.find((candidate) => candidate.id === variantId);
  if (!variant) throw new Error(`Variant not found: ${variantId}`);
  if (body.sku) {
    const sku = normalizeSku(body.sku);
    if (sku.length < 3 || sku.length > 64) {
      throw new Error('SKU must be 3–64 characters after normalization.');
    }
    const taken = _products.some((candidate) =>
      candidate.variants.some((other) => other.id !== variantId && other.sku === sku),
    );
    if (taken) throw new Error(`A variant with the SKU "${sku}" already exists.`);
    body.sku = sku;
  }
  if (body.isActive === false && product.status === 'ACTIVE') {
    const otherActive = product.variants.filter(
      (candidate) => candidate.id !== variantId && candidate.isActive,
    ).length;
    if (otherActive === 0) {
      throw new Error('An active product must have at least one active variant.');
    }
  }
  const updated: ProductVariant = {
    ...variant,
    ...body,
    stockOnHand:
      body.stockOnHand === undefined
        ? variant.stockOnHand
        : Math.max(0, Math.floor(body.stockOnHand)),
    lowStockThreshold:
      body.lowStockThreshold === undefined
        ? variant.lowStockThreshold
        : Math.max(0, Math.floor(body.lowStockThreshold)),
    updatedAt: now(),
  };
  _products = _products.map((candidate) =>
    candidate.id === productId
      ? {
          ...candidate,
          variants: candidate.variants.map((item) => (item.id === variantId ? updated : item)),
          updatedAt: now(),
        }
      : candidate,
  );
  persistMockState();
  return { ...updated };
}

export async function mockDeactivateVariant(
  productId: string,
  variantId: string,
): Promise<ProductVariant> {
  await delay();
  persistMockState();
  return mockUpdateVariant(productId, variantId, { isActive: false });
}

export async function mockValidateSku(
  sku: string,
  excludeVariantId?: string,
): Promise<{
  input: string;
  normalized: string;
  available: boolean;
  suggestion: string | null;
}> {
  await delay();
  const normalized = normalizeSku(sku);
  const valid = normalized.length >= 3 && normalized.length <= 64;
  const taken = _products.some((product) =>
    product.variants.some(
      (variant) => variant.id !== excludeVariantId && variant.sku === normalized,
    ),
  );
  let suggestion: string | null = null;
  if (!taken && valid) {
    suggestion = null;
  } else if (valid) {
    let suffix = 2;
    while (
      _products.some((product) =>
        product.variants.some((variant) => variant.sku === `${normalized}-${suffix}`),
      )
    ) {
      suffix += 1;
    }
    suggestion = `${normalized}-${suffix}`;
  }
  return { input: sku, normalized, available: valid && !taken, suggestion };
}

export async function mockGetProductImages(productId: string): Promise<ProductImage[]> {
  await delay();
  const product = _products.find((candidate) => candidate.id === productId);
  if (!product) throw new Error(`Product not found: ${productId}`);
  return [...product.images].sort((a, b) => a.sortOrder - b.sortOrder);
}

export async function mockAddImage(
  productId: string,
  body: {
    url: string;
    altText?: string;
    variantId?: string | null;
    isPrimary?: boolean;
    sortOrder?: number;
  },
): Promise<ProductImage> {
  await delay();
  const product = _products.find((candidate) => candidate.id === productId);
  if (!product) throw new Error(`Product not found: ${productId}`);
  const url = requireValue(body.url, 'Image URL');
  if (body.isPrimary && body.variantId) {
    throw new Error('Only product-level images may be primary.');
  }
  const image: ProductImage = {
    id: newId('img'),
    productId,
    variantId: body.variantId ?? null,
    url,
    altText: body.altText ?? null,
    sortOrder: body.sortOrder ?? product.images.length,
    isPrimary: body.isPrimary ?? false,
    createdAt: now(),
  };
  const images = body.isPrimary
    ? product.images.map((item) => ({ ...item, isPrimary: false }))
    : [...product.images];
  _products = _products.map((candidate) =>
    candidate.id === productId
      ? { ...candidate, images: [...images, image], updatedAt: now() }
      : candidate,
  );
  persistMockState();
  return { ...image };
}

export async function mockUpdateImage(
  productId: string,
  imageId: string,
  body: { altText?: string | null; isPrimary?: boolean; sortOrder?: number },
): Promise<ProductImage> {
  await delay();
  const product = _products.find((candidate) => candidate.id === productId);
  if (!product) throw new Error(`Product not found: ${productId}`);
  const image = product.images.find((candidate) => candidate.id === imageId);
  if (!image) throw new Error(`Image not found: ${imageId}`);
  if (body.isPrimary && image.variantId) {
    throw new Error('Only product-level images may be primary.');
  }
  const updated: ProductImage = {
    ...image,
    ...body,
    altText: body.altText !== undefined ? body.altText : image.altText,
  };
  const images = product.images
    .map((candidate) => {
      if (candidate.id === imageId) return updated;
      if (body.isPrimary) return { ...candidate, isPrimary: false };
      return candidate;
    })
    .sort((a, b) => a.sortOrder - b.sortOrder);
  _products = _products.map((candidate) =>
    candidate.id === productId ? { ...candidate, images, updatedAt: now() } : candidate,
  );
  persistMockState();
  return { ...updated };
}

export async function mockRemoveImage(productId: string, imageId: string): Promise<void> {
  await delay();
  const product = _products.find((candidate) => candidate.id === productId);
  if (!product) throw new Error(`Product not found: ${productId}`);
  const removed = product.images.find((image) => image.id === imageId);
  let images = product.images.filter((image) => image.id !== imageId);
  if (removed?.isPrimary) {
    const replacement = images
      .filter((image) => image.variantId === null)
      .sort((a, b) => a.sortOrder - b.sortOrder)[0];
    if (replacement) {
      images = images.map((image) =>
        image.id === replacement.id ? { ...image, isPrimary: true } : image,
      );
    }
  }
  _products = _products.map((candidate) =>
    candidate.id === productId ? { ...candidate, images, updatedAt: now() } : candidate,
  );
  persistMockState();
}

export async function mockReorderImages(
  productId: string,
  body: { imageIds: string[] },
): Promise<ProductImage[]> {
  await delay();
  const product = _products.find((candidate) => candidate.id === productId);
  if (!product) throw new Error(`Product not found: ${productId}`);
  const currentIds = product.images.map((image) => image.id);
  if (
    body.imageIds.length !== currentIds.length ||
    new Set(body.imageIds).size !== currentIds.length ||
    body.imageIds.some((id) => !currentIds.includes(id))
  ) {
    throw new Error('imageIds must contain every image of the product exactly once.');
  }
  const images = body.imageIds.map((id, index) => {
    const image = product.images.find((candidate) => candidate.id === id)!;
    return { ...image, sortOrder: index };
  });
  _products = _products.map((candidate) =>
    candidate.id === productId ? { ...candidate, images, updatedAt: now() } : candidate,
  );
  persistMockState();
  return images;
}

export async function mockReplaceAttributes(
  productId: string,
  body: { attributes: ProductAttribute[] },
): Promise<ProductAttribute[]> {
  await delay();
  const product = _products.find((candidate) => candidate.id === productId);
  if (!product) throw new Error(`Product not found: ${productId}`);
  const names = body.attributes.map((attribute) => attribute.name.trim().toLowerCase());
  if (new Set(names).size !== names.length) {
    throw new Error('Attribute names must be unique within a product.');
  }
  const attributes = body.attributes.map((attribute, index) => ({
    ...attribute,
    id: attribute.id ?? newId('attr'),
    sortOrder: attribute.sortOrder ?? index,
  }));
  _products = _products.map((candidate) =>
    candidate.id === productId ? { ...candidate, attributes, updatedAt: now() } : candidate,
  );
  persistMockState();
  return attributes;
}

// ─── Pricing mock functions ──────────────────────────────────────────────────

export async function mockGetPriceLists(
  params?: PageParams & { marketCode?: string; currencyCode?: string; isActive?: boolean },
): Promise<PaginatedResponse<PriceList>> {
  await delay();
  let items = _priceLists;
  if (params?.marketCode) {
    items = items.filter((priceList) => priceList.marketCode === params.marketCode);
  }
  if (params?.currencyCode) {
    items = items.filter((priceList) => priceList.currency.code === params.currencyCode);
  }
  if (params?.isActive !== undefined) {
    items = items.filter((priceList) => priceList.isActive === params.isActive);
  }
  const page = paginate(items, params);
  return { ...page, data: page.data.map(hydratePriceList) };
}

export async function mockGetPriceList(id: string): Promise<PriceList> {
  await delay();
  const priceList = _priceLists.find((candidate) => candidate.id === id);
  if (!priceList) throw new Error(`Price list not found: ${id}`);
  return hydratePriceList(priceList);
}

export async function mockCreatePriceList(body: {
  marketCode: string;
  currencyCode: string;
  name: string;
  isActive?: boolean;
  validFrom?: string;
  validTo?: string | null;
}): Promise<PriceList> {
  await delay();
  const marketCode = requireValue(body.marketCode, 'Market').toUpperCase();
  const currency = currencyByCode(body.currencyCode);
  if (!currency) throw new Error(`Unknown currency: ${body.currencyCode}`);
  if (!/^[A-Z]{2}$/.test(marketCode)) throw new Error('Market code must be two letters.');
  if (
    _priceLists.some(
      (priceList) =>
        priceList.marketCode === marketCode && priceList.currency.code === currency.code,
    )
  ) {
    throw new Error('A price list already exists for this market and currency.');
  }
  const validFrom = body.validFrom ?? now();
  if (
    !Number.isFinite(Date.parse(validFrom)) ||
    (body.validTo != null && !Number.isFinite(Date.parse(body.validTo)))
  ) {
    throw new Error('Enter valid dates for the price list.');
  }
  if (body.validTo && new Date(body.validTo).getTime() <= new Date(validFrom).getTime()) {
    throw new Error('validTo must be later than validFrom.');
  }
  const priceList: Omit<PriceList, 'itemCount' | 'isCurrentlyValid'> = {
    id: newId('pl'),
    marketCode,
    currency,
    name: requireValue(body.name, 'Price list name'),
    isActive: body.isActive ?? true,
    validFrom,
    validTo: body.validTo ?? null,
    createdAt: now(),
    updatedAt: now(),
  };
  _priceLists = [..._priceLists, priceList];
  persistMockState();
  return hydratePriceList(priceList);
}

export async function mockUpdatePriceList(
  id: string,
  body: Partial<Pick<PriceList, 'name' | 'isActive' | 'validFrom' | 'validTo'>>,
): Promise<PriceList> {
  await delay();
  const index = _priceLists.findIndex((priceList) => priceList.id === id);
  if (index === -1) throw new Error(`Price list not found: ${id}`);
  const current = _priceLists[index];
  const validFrom = body.validFrom ?? current.validFrom;
  const validTo = body.validTo !== undefined ? body.validTo : current.validTo;
  if (
    !Number.isFinite(Date.parse(validFrom)) ||
    (validTo !== null && !Number.isFinite(Date.parse(validTo)))
  ) {
    throw new Error('Enter valid dates for the price list.');
  }
  if (validTo && new Date(validTo).getTime() <= new Date(validFrom).getTime()) {
    throw new Error('validTo must be later than validFrom.');
  }
  const updated = {
    ...current,
    name: body.name === undefined ? current.name : requireValue(body.name, 'Price list name'),
    isActive: body.isActive ?? current.isActive,
    validFrom,
    validTo,
    updatedAt: now(),
  };
  _priceLists = _priceLists.map((priceList) => (priceList.id === id ? updated : priceList));
  persistMockState();
  return hydratePriceList(updated);
}

export async function mockGetPriceItems(
  priceListId: string,
  params?: PageParams,
): Promise<PaginatedResponse<PriceListItem>> {
  await delay();
  if (!_priceLists.some((priceList) => priceList.id === priceListId)) {
    throw new Error(`Price list not found: ${priceListId}`);
  }
  const items = _priceItems.filter((item) => item.priceListId === priceListId);
  const hydrated = items.map(hydratePriceItem);
  const search = params?.search?.trim().toLowerCase();
  const filtered = search
    ? hydrated.filter((item) => item.variant.sku.toLowerCase().includes(search))
    : hydrated;
  return paginate(filtered, params);
}

export async function mockUpsertPriceItems(
  priceListId: string,
  body: {
    items: Array<{
      variantId: string;
      amountMinorUnits: string;
      compareAtAmountMinorUnits?: string | null;
    }>;
  },
): Promise<{ created: number; updated: number }> {
  await delay();
  if (!_priceLists.some((priceList) => priceList.id === priceListId)) {
    throw new Error(`Price list not found: ${priceListId}`);
  }
  if (body.items.length === 0 || body.items.length > 500) {
    throw new Error('items must contain between 1 and 500 entries.');
  }
  const variantIds = body.items.map((item) => item.variantId);
  if (new Set(variantIds).size !== variantIds.length) {
    throw new Error('variantId values must be unique within a request.');
  }
  const knownVariants = new Set(
    _products.flatMap((product) => product.variants.map((variant) => variant.id)),
  );
  for (const entry of body.items) {
    if (!knownVariants.has(entry.variantId))
      throw new Error(`Variant not found: ${entry.variantId}`);
    if (!isPriceMinorUnitString(entry.amountMinorUnits)) {
      throw new Error('Price must be a non-negative integer within BIGINT range.');
    }
    const compareAt = entry.compareAtAmountMinorUnits;
    if (
      compareAt != null &&
      (!isPriceMinorUnitString(compareAt) || BigInt(compareAt) < BigInt(entry.amountMinorUnits))
    ) {
      throw new Error(
        'Compare-at price must be within BIGINT range and at least the selling price.',
      );
    }
  }
  let created = 0;
  let updated = 0;
  for (const entry of body.items) {
    const existing = _priceItems.find(
      (item) => item.priceListId === priceListId && item.variantId === entry.variantId,
    );
    if (existing) {
      const next = {
        ...existing,
        amountMinorUnits: entry.amountMinorUnits,
        compareAtAmountMinorUnits: entry.compareAtAmountMinorUnits ?? null,
        updatedAt: now(),
      };
      _priceItems = _priceItems.map((item) => (item.id === existing.id ? next : item));
      updated += 1;
    } else {
      _priceItems = [
        ..._priceItems,
        {
          id: newId('pi'),
          priceListId,
          variantId: entry.variantId,
          amountMinorUnits: entry.amountMinorUnits,
          compareAtAmountMinorUnits: entry.compareAtAmountMinorUnits ?? null,
          createdAt: now(),
          updatedAt: now(),
        },
      ];
      created += 1;
    }
  }
  persistMockState();
  return { created, updated };
}

export async function mockDeletePriceItem(priceListId: string, itemId: string): Promise<void> {
  await delay();
  _priceItems = _priceItems.filter(
    (item) => !(item.priceListId === priceListId && item.id === itemId),
  );
  persistMockState();
}

// ─── Staff mock functions ────────────────────────────────────────────────────

export async function mockGetStaffRoles(): Promise<StaffRole[]> {
  await delay();
  return [...STAFF_ROLES];
}

export async function mockGetStaff(
  params?: PageParams & { roleId?: string; isActive?: boolean; mfaEnabled?: boolean },
): Promise<PaginatedResponse<StaffMember>> {
  await delay();
  let items = _staff;
  if (params?.roleId)
    items = items.filter((member) => member.roles.some((role) => role.id === params.roleId));
  if (params?.isActive !== undefined) {
    items = items.filter((member) => member.isActive === params.isActive);
  }
  if (params?.mfaEnabled !== undefined) {
    items = items.filter((member) => member.mfaEnabled === params.mfaEnabled);
  }
  return paginate(items, params);
}

export async function mockGetStaffMember(id: string): Promise<StaffMember> {
  await delay();
  const member = _staff.find((candidate) => candidate.id === id);
  if (!member) throw new Error(`Staff member not found: ${id}`);
  return { ...member, roles: [...member.roles] };
}

export async function mockReplaceStaffRoles(
  id: string,
  body: { roleIds: string[] },
): Promise<StaffMember> {
  await delay();
  const index = _staff.findIndex((member) => member.id === id);
  if (index === -1) throw new Error(`Staff member not found: ${id}`);
  if (body.roleIds.length === 0) {
    throw new Error('At least one staff role is required.');
  }
  const uniqueRoleIds = [...new Set(body.roleIds)];
  if (uniqueRoleIds.some((roleId) => !isStaffRoleId(roleId))) {
    throw new Error('roleIds must contain only assignable staff roles.');
  }
  const current = _staff[index];
  const wasSuperAdmin = current.roles.some((role) => role.id === 'SUPER_ADMIN');
  const willRemainSuperAdmin = uniqueRoleIds.includes('SUPER_ADMIN');
  if (wasSuperAdmin && !willRemainSuperAdmin) {
    const otherActiveSuperAdmins = _staff.filter(
      (member) =>
        member.id !== id &&
        member.isActive &&
        member.roles.some((role) => role.id === 'SUPER_ADMIN'),
    ).length;
    if (otherActiveSuperAdmins === 0) {
      throw new Error('The last active super administrator cannot be removed.');
    }
  }
  const updated: StaffMember = {
    ...current,
    roles: uniqueRoleIds.map((roleId) => staffRole(roleId)),
    updatedAt: now(),
  };
  _staff = _staff.map((member) => (member.id === id ? updated : member));
  persistMockState();
  return { ...updated, roles: [...updated.roles] };
}

export async function mockActivateStaff(id: string): Promise<StaffMember> {
  await delay();
  const index = _staff.findIndex((member) => member.id === id);
  if (index === -1) throw new Error(`Staff member not found: ${id}`);
  const updated = { ..._staff[index], isActive: true, updatedAt: now() };
  _staff = _staff.map((member) => (member.id === id ? updated : member));
  persistMockState();
  return { ...updated };
}

export async function mockSuspendStaff(id: string): Promise<StaffMember> {
  await delay();
  const index = _staff.findIndex((member) => member.id === id);
  if (index === -1) throw new Error(`Staff member not found: ${id}`);
  const updated = {
    ..._staff[index],
    isActive: false,
    activeSessionCount: 0,
    updatedAt: now(),
  };
  _staff = _staff.map((member) => (member.id === id ? updated : member));
  persistMockState();
  return { ...updated };
}

export async function mockRevokeStaffSessions(id: string): Promise<{ revokedCount: number }> {
  await delay();
  const member = _staff.find((candidate) => candidate.id === id);
  if (!member) throw new Error(`Staff member not found: ${id}`);
  const revokedCount = member.activeSessionCount;
  _staff = _staff.map((candidate) =>
    candidate.id === id ? { ...candidate, activeSessionCount: 0, updatedAt: now() } : candidate,
  );
  persistMockState();
  return { revokedCount };
}

export async function mockGetInvitations(
  params?: PageParams & { status?: string; email?: string; roleId?: string },
): Promise<PaginatedResponse<StaffInvitation>> {
  await delay();
  let items = _invitations.map(deriveInvitation);
  if (params?.status) items = items.filter((invitation) => invitation.status === params.status);
  if (params?.email) {
    const email = params.email.trim().toLowerCase();
    items = items.filter((invitation) => invitation.email === email);
  }
  if (params?.roleId) {
    items = items.filter((invitation) =>
      invitation.roles.some((role) => role.id === params.roleId),
    );
  }
  return paginate(items, params);
}

export async function mockGetInvitation(id: string): Promise<StaffInvitation> {
  await delay();
  const invitation = _invitations.find((candidate) => candidate.id === id);
  if (!invitation) throw new Error(`Invitation not found: ${id}`);
  return deriveInvitation(invitation);
}

export async function mockCreateInvitation(body: {
  email: string;
  roleIds: string[];
  expiresInHours?: number;
}): Promise<StaffInvitation> {
  await delay();
  const email = requireValue(body.email, 'Email').toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('A valid email address is required.');
  }
  if (body.roleIds.length === 0) {
    throw new Error('At least one staff role is required.');
  }
  const uniqueRoleIds = [...new Set(body.roleIds)];
  if (uniqueRoleIds.some((roleId) => !isStaffRoleId(roleId))) {
    throw new Error('roleIds must contain only assignable staff roles.');
  }
  if (_staff.some((member) => member.email === email)) {
    throw new Error('An account with this email already exists.');
  }
  const blocking = _invitations
    .map(deriveInvitation)
    .find(
      (invitation) =>
        invitation.email === email &&
        (invitation.status === 'PENDING' || invitation.status === 'EXPIRED'),
    );
  if (blocking) {
    throw new Error(
      blocking.status === 'EXPIRED'
        ? 'An expired invitation exists for this email; revoke it before creating a new one.'
        : 'An active staff invitation already exists for this email.',
    );
  }
  const expiresInHours = Math.min(168, Math.max(1, body.expiresInHours ?? 72));
  const invitation: StaffInvitation = {
    id: newId('inv'),
    email,
    roles: uniqueRoleIds.map((roleId) => staffRole(roleId)),
    status: 'PENDING',
    invitedBy: { id: 'staff-1', email: 'admin@veyora.pk', firstName: 'Ayesha', lastName: 'Malik' },
    expiresAt: new Date(Date.now() + expiresInHours * 60 * 60 * 1000).toISOString(),
    lastSentAt: now(),
    acceptedAt: null,
    revokedAt: null,
    acceptedBy: null,
    createdAt: now(),
    updatedAt: now(),
    emailDispatched: true,
  };
  _invitations = [..._invitations, invitation];
  _invitationTokens.set(invitation.id, `mock-token-${invitation.id}`);
  persistMockState();
  return { ...invitation };
}

export async function mockResendInvitation(
  id: string,
  expiresInHours?: number,
): Promise<StaffInvitation> {
  await delay();
  const index = _invitations.findIndex((invitation) => invitation.id === id);
  if (index === -1) throw new Error(`Invitation not found: ${id}`);
  const current = deriveInvitation(_invitations[index]);
  if (current.status !== 'PENDING') {
    throw new Error('This invitation is no longer pending.');
  }
  const hours = Math.min(168, Math.max(1, expiresInHours ?? 72));
  const updated: StaffInvitation = {
    ..._invitations[index],
    expiresAt: new Date(Date.now() + hours * 60 * 60 * 1000).toISOString(),
    lastSentAt: now(),
    updatedAt: now(),
    emailDispatched: true,
  };
  _invitations = _invitations.map((invitation) => (invitation.id === id ? updated : invitation));
  _invitationTokens.set(id, `mock-token-${id}-${Date.now()}`);
  persistMockState();
  return deriveInvitation(updated);
}

export async function mockRevokeInvitation(id: string): Promise<StaffInvitation> {
  await delay();
  const index = _invitations.findIndex((invitation) => invitation.id === id);
  if (index === -1) throw new Error(`Invitation not found: ${id}`);
  const current = deriveInvitation(_invitations[index]);
  if (current.status === 'ACCEPTED') {
    throw new Error('This invitation has already been accepted.');
  }
  if (current.status === 'REVOKED') {
    return current;
  }
  const updated: StaffInvitation = {
    ..._invitations[index],
    status: 'REVOKED',
    revokedAt: now(),
    updatedAt: now(),
  };
  _invitations = _invitations.map((invitation) => (invitation.id === id ? updated : invitation));
  _invitationTokens.delete(id);
  persistMockState();
  return deriveInvitation(updated);
}

export async function mockAcceptInvitation(body: {
  token: string;
  firstName: string;
  lastName: string;
  password: string;
  phoneNumber?: string;
}): Promise<{
  userId: string;
  email: string;
  roles: StaffRole[];
  mfaRequired: true;
  requiresLogin: true;
}> {
  await delay();
  const token = requireValue(body.token, 'Invitation token');
  const invitation = _invitations
    .map(deriveInvitation)
    .find((candidate) => _invitationTokens.get(candidate.id) === token);
  if (!invitation || invitation.status !== 'PENDING') {
    throw new Error('This invitation is invalid or has expired.');
  }
  if (_staff.some((member) => member.email === invitation.email)) {
    throw new Error('An account with this email already exists.');
  }
  if (body.password.length < 10) {
    throw new Error('Password must be at least 10 characters.');
  }
  const member: StaffMember = {
    id: newId('staff'),
    email: invitation.email,
    firstName: requireValue(body.firstName, 'First name'),
    lastName: requireValue(body.lastName, 'Last name'),
    phoneNumber: body.phoneNumber ?? null,
    isActive: true,
    isEmailVerified: true,
    mfaEnabled: false,
    roles: invitation.roles,
    lastLoginAt: null,
    createdAt: now(),
    updatedAt: now(),
    activeSessionCount: 0,
  };
  _staff = [..._staff, member];
  _invitations = _invitations.map((candidate) =>
    candidate.id === invitation.id
      ? {
          ...candidate,
          status: 'ACCEPTED',
          acceptedAt: now(),
          acceptedBy: {
            id: member.id,
            email: member.email,
            firstName: member.firstName,
            lastName: member.lastName,
          },
          updatedAt: now(),
        }
      : candidate,
  );
  _invitationTokens.delete(invitation.id);
  persistMockState();
  return {
    userId: member.id,
    email: member.email,
    roles: invitation.roles,
    mfaRequired: true,
    requiresLogin: true,
  };
}

/**
 * Mock-only helper used by the invitation detail page to expose a demo
 * acceptance link. Never expose a raw token in the real Stage 5 API.
 */
export async function mockGetInvitationDemoToken(id: string): Promise<string | null> {
  await delay();
  return _invitationTokens.get(id) ?? null;
}
