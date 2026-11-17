/**
 * Veyora Phase 2 Database Seed
 * Idempotent baseline reference data (docs/IMPLEMENTATION_PLAN.md Phase 2):
 *   - ISO countries & ISO 4217 currencies
 *   - Pakistan-first market configuration (ADR-011)
 *   - Default RBAC roles (ADR-020)
 *   - Default `Veyora` brand (ADR-012/018)
 *   - `LHR-WH-01` central Lahore warehouse (ADR-015)
 *
 * Run explicitly with `pnpm --filter @veyora/database exec prisma db seed`
 * (Prisma 7 no longer auto-seeds after `migrate dev`).
 */

import { config as loadEnv } from 'dotenv';
import { resolve } from 'node:path';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client';

// Load the package-local `.env`, then the monorepo root `.env` (no override).
loadEnv({ path: resolve(process.cwd(), '.env') });
loadEnv({ path: resolve(process.cwd(), '../../.env') });

// --- Reference data ---------------------------------------------------------

const COUNTRIES = [
  { code: 'PK', name: 'Pakistan', iso3: 'PAK', callingCode: '+92' },
  { code: 'GB', name: 'United Kingdom', iso3: 'GBR', callingCode: '+44' },
  { code: 'US', name: 'United States', iso3: 'USA', callingCode: '+1' },
  { code: 'AE', name: 'United Arab Emirates', iso3: 'ARE', callingCode: '+971' },
  { code: 'SA', name: 'Saudi Arabia', iso3: 'SAU', callingCode: '+966' },
  { code: 'DE', name: 'Germany', iso3: 'DEU', callingCode: '+49' },
] as const;

const CURRENCIES = [
  { code: 'PKR', name: 'Pakistani Rupee', symbol: '₨', decimalDigits: 2, minorUnitFactor: 100 },
  { code: 'USD', name: 'US Dollar', symbol: '$', decimalDigits: 2, minorUnitFactor: 100 },
  { code: 'GBP', name: 'Pound Sterling', symbol: '£', decimalDigits: 2, minorUnitFactor: 100 },
  { code: 'AED', name: 'UAE Dirham', symbol: 'د.إ', decimalDigits: 2, minorUnitFactor: 100 },
  { code: 'SAR', name: 'Saudi Riyal', symbol: '﷼', decimalDigits: 2, minorUnitFactor: 100 },
  { code: 'EUR', name: 'Euro', symbol: '€', decimalDigits: 2, minorUnitFactor: 100 },
] as const;

/// Staged market rollout (ADR-011): Pakistan active, internationals dormant.
const MARKETS = [
  {
    code: 'PK',
    name: 'Pakistan',
    defaultCurrencyCode: 'PKR',
    defaultLocale: 'en-PK',
    timezone: 'Asia/Karachi',
    isActive: true,
    customsTerms: 'DAP',
  },
  {
    code: 'GB',
    name: 'United Kingdom',
    defaultCurrencyCode: 'GBP',
    defaultLocale: 'en-GB',
    timezone: 'Europe/London',
    isActive: false,
    customsTerms: 'DAP',
  },
  {
    code: 'US',
    name: 'United States',
    defaultCurrencyCode: 'USD',
    defaultLocale: 'en-US',
    timezone: 'America/New_York',
    isActive: false,
    customsTerms: 'DAP',
  },
  {
    code: 'AE',
    name: 'United Arab Emirates',
    defaultCurrencyCode: 'AED',
    defaultLocale: 'en-AE',
    timezone: 'Asia/Dubai',
    isActive: false,
    customsTerms: 'DAP',
  },
  {
    code: 'SA',
    name: 'Saudi Arabia',
    defaultCurrencyCode: 'SAR',
    defaultLocale: 'en-SA',
    timezone: 'Asia/Riyadh',
    isActive: false,
    customsTerms: 'DAP',
  },
  {
    code: 'DE',
    name: 'Germany',
    defaultCurrencyCode: 'EUR',
    defaultLocale: 'de-DE',
    timezone: 'Europe/Berlin',
    isActive: false,
    customsTerms: 'DAP',
  },
] as const;

/// RBAC role keys, mirroring the `Role` enum in `@veyora/types` (ADR-020).
const ROLES = [
  {
    id: 'SUPER_ADMIN',
    name: 'Super Administrator',
    description: 'Full platform control, cross-market configuration and staff management.',
  },
  {
    id: 'STORE_ADMIN',
    name: 'Store Administrator',
    description: 'Market-level commercial operations and staff supervision.',
  },
  {
    id: 'CATALOG_MANAGER',
    name: 'Catalog Manager',
    description: 'Manages brands, categories, products, variants and media.',
  },
  {
    id: 'INVENTORY_MANAGER',
    name: 'Inventory Manager',
    description: 'Manages warehouses, stock ledgers, counts and transfers.',
  },
  {
    id: 'ORDER_MANAGER',
    name: 'Order Manager',
    description: 'Manages order lifecycle, fulfillment and cancellations.',
  },
  {
    id: 'FINANCE_MANAGER',
    name: 'Finance Manager',
    description: 'Manages payments, refunds, reconciliations and COD cash remittance.',
  },
  {
    id: 'SUPPORT_AGENT',
    name: 'Support Agent',
    description: 'Handles customer queries, returns and order assistance.',
  },
  {
    id: 'DELIVERY_MANAGER',
    name: 'Delivery Manager',
    description: 'Manages own-fleet riders, courier integrations and RMA logistics.',
  },
  { id: 'CUSTOMER', name: 'Customer', description: 'Shopper account for the Veyora storefront.' },
] as const;

async function seed() {
  const connectionString = process.env['DATABASE_URL'];
  if (!connectionString) {
    throw new Error('DATABASE_URL is not set. Provide it via the monorepo root .env file.');
  }

  const adapter = new PrismaPg({ connectionString });
  const prisma = new PrismaClient({ adapter, log: ['warn', 'error'] });

  try {
    for (const country of COUNTRIES) {
      await prisma.country.upsert({
        where: { code: country.code },
        update: { name: country.name, iso3: country.iso3, callingCode: country.callingCode },
        create: { ...country },
      });
    }
    console.log(`✔ Countries seeded: ${COUNTRIES.length}`);

    for (const currency of CURRENCIES) {
      await prisma.currency.upsert({
        where: { code: currency.code },
        update: { ...currency },
        create: { ...currency },
      });
    }
    console.log(`✔ Currencies seeded: ${CURRENCIES.length}`);

    for (const market of MARKETS) {
      await prisma.market.upsert({
        where: { code: market.code },
        update: { ...market },
        create: { ...market },
      });
    }
    console.log(
      `✔ Markets seeded: ${MARKETS.length} (active: ${MARKETS.filter((m) => m.isActive)
        .map((m) => m.code)
        .join(', ')})`,
    );

    for (const role of ROLES) {
      await prisma.role.upsert({
        where: { id: role.id },
        update: { name: role.name, description: role.description },
        create: { ...role },
      });
    }
    console.log(`✔ Roles seeded: ${ROLES.length}`);

    await prisma.brand.upsert({
      where: { slug: 'veyora' },
      update: { name: 'Veyora' },
      create: {
        name: 'Veyora',
        slug: 'veyora',
        description: 'Veyora house brand — contemporary fashion for Men, Women and Children.',
      },
    });
    console.log('✔ Default brand seeded: Veyora');

    await prisma.warehouse.upsert({
      where: { code: 'LHR-WH-01' },
      update: {},
      create: {
        code: 'LHR-WH-01',
        name: 'Veyora Central Warehouse — Lahore',
        countryCode: 'PK',
        city: 'Lahore',
        addressLine: 'Veyora Fulfillment Center, Sundar Industrial Estate, Lahore, Punjab',
      },
    });
    console.log('✔ Central warehouse seeded: LHR-WH-01 (Lahore)');

    const [countries, currencies, markets, roles, brands, warehouses] = await Promise.all([
      prisma.country.count(),
      prisma.currency.count(),
      prisma.market.count(),
      prisma.role.count(),
      prisma.brand.count(),
      prisma.warehouse.count(),
    ]);
    console.log(
      `Seed verification → countries=${countries} currencies=${currencies} markets=${markets} roles=${roles} brands=${brands} warehouses=${warehouses}`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

seed()
  .then(() => {
    console.log('Seed completed successfully.');
    process.exit(0);
  })
  .catch((error) => {
    console.error('Seed failed:', error instanceof Error ? error.message : error);
    process.exit(1);
  });
