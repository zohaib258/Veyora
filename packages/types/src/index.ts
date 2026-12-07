/**
 * Veyora Core Domain Types & Enums
 * Phase 1 Monorepo Baseline
 */

// User & Staff Roles (RBAC)
export enum Role {
  SUPER_ADMIN = 'SUPER_ADMIN',
  STORE_ADMIN = 'STORE_ADMIN',
  CATALOG_MANAGER = 'CATALOG_MANAGER',
  INVENTORY_MANAGER = 'INVENTORY_MANAGER',
  ORDER_MANAGER = 'ORDER_MANAGER',
  FINANCE_MANAGER = 'FINANCE_MANAGER',
  SUPPORT_AGENT = 'SUPPORT_AGENT',
  DELIVERY_MANAGER = 'DELIVERY_MANAGER',
  CUSTOMER = 'CUSTOMER',
  GUEST = 'GUEST',
}

/**
 * Roles that may be assigned to internal staff (Phase 4 Stage 3, ADR-029).
 * `CUSTOMER` and `GUEST` are deliberately excluded. This is the single
 * allowlist used by invitation creation, role replacement, and acceptance
 * revalidation; do not duplicate it in controllers, services, or DTOs.
 */
export const STAFF_ROLE_IDS = [
  Role.SUPER_ADMIN,
  Role.STORE_ADMIN,
  Role.CATALOG_MANAGER,
  Role.INVENTORY_MANAGER,
  Role.ORDER_MANAGER,
  Role.FINANCE_MANAGER,
  Role.SUPPORT_AGENT,
  Role.DELIVERY_MANAGER,
] as const;

export type StaffRoleId = (typeof STAFF_ROLE_IDS)[number];
export type TransactionalEmailDelivery = 'smtp-accepted' | 'local-mail-file' | 'retry-required';

const STAFF_ROLE_ID_SET: ReadonlySet<string> = new Set(STAFF_ROLE_IDS);

/** Narrowing guard for untrusted role identifiers. */
export function isStaffRoleId(value: string): value is StaffRoleId {
  return STAFF_ROLE_ID_SET.has(value);
}

// Target Markets
export enum MarketCode {
  PK = 'PK',
  GB = 'GB',
  US = 'US',
  AE = 'AE',
  SA = 'SA',
  DE = 'DE',
}

// Supported Currencies (ISO 4217)
export enum CurrencyCode {
  PKR = 'PKR',
  GBP = 'GBP',
  USD = 'USD',
  AED = 'AED',
  SAR = 'SAR',
  EUR = 'EUR',
}

// Fashion Audience Categorization
export enum Audience {
  MEN = 'MEN',
  WOMEN = 'WOMEN',
  KIDS = 'KIDS',
  UNISEX = 'UNISEX',
}

// Order Fulfillment & Commercial State Machines
export enum OrderStatus {
  PENDING = 'PENDING',
  PAYMENT_PENDING = 'PAYMENT_PENDING',
  CONFIRMED = 'CONFIRMED',
  PROCESSING = 'PROCESSING',
  SHIPPED = 'SHIPPED',
  DELIVERED = 'DELIVERED',
  CANCELLED = 'CANCELLED',
  RETURNED = 'RETURNED',
}

export enum PaymentStatus {
  UNPAID = 'UNPAID',
  PENDING_CUSTOMER = 'PENDING_CUSTOMER',
  AUTHORIZED = 'AUTHORIZED',
  PAID = 'PAID',
  FAILED = 'FAILED',
  CANCELLED = 'CANCELLED',
  PARTIALLY_REFUNDED = 'PARTIALLY_REFUNDED',
  REFUNDED = 'REFUNDED',
}

// Mandatory Phase 1 Payment Providers
export enum PaymentProviderName {
  SAFEPAY = 'SAFEPAY',
  JAZZCASH = 'JAZZCASH',
  EASYPAISA = 'EASYPAISA',
  NAYAPAY = 'NAYAPAY',
  BANK_TRANSFER = 'BANK_TRANSFER',
  COD = 'COD',
}

// Fulfillment & Courier Logistics
export enum FulfillmentStatus {
  UNFULFILLED = 'UNFULFILLED',
  ALLOCATED = 'ALLOCATED',
  PICKED = 'PICKED',
  PACKED = 'PACKED',
  SHIPPED = 'SHIPPED',
  DELIVERED = 'DELIVERED',
}

export enum CourierCode {
  TCS = 'TCS',
  LEOPARDS = 'LEOPARDS',
  TRAX = 'TRAX',
}

// Stock Movements & Reverse Logistics
export enum StockMovementType {
  PURCHASE_RECEIPT = 'PURCHASE_RECEIPT',
  ORDER_ALLOCATION = 'ORDER_ALLOCATION',
  RETURN_RESTOCK = 'RETURN_RESTOCK',
  DAMAGE_SCRAP = 'DAMAGE_SCRAP',
  CYCLE_COUNT_ADJ = 'CYCLE_COUNT_ADJ',
  WAREHOUSE_TRANSFER = 'WAREHOUSE_TRANSFER',
}

export enum ReturnStatus {
  REQUESTED = 'REQUESTED',
  APPROVED = 'APPROVED',
  RECEIVED = 'RECEIVED',
  INSPECTED = 'INSPECTED',
  COMPLETED = 'COMPLETED',
  REJECTED = 'REJECTED',
}

export enum InspectionResult {
  RESTOCKABLE = 'RESTOCKABLE',
  DAMAGED_SCRAP = 'DAMAGED_SCRAP',
  WRONG_ITEM = 'WRONG_ITEM',
}

// =============================================================================
// IAM Permission Catalog (ADR-023)
// Stable `resource:action` keys; self-scoped actions carry the `-own` suffix.
// The role -> permission assignment matrix is seeded in @veyora/database.
// =============================================================================

export enum Permission {
  // Customer self-service
  PROFILE_READ_OWN = 'profile:read-own',
  PROFILE_UPDATE_OWN = 'profile:update-own',
  ADDRESS_MANAGE_OWN = 'address:manage-own',
  SESSION_MANAGE_OWN = 'session:manage-own',
  ORDERS_READ_OWN = 'orders:read-own',

  // Catalog
  CATALOG_READ = 'catalog:read',
  CATALOG_WRITE = 'catalog:write',
  CATALOG_DELETE = 'catalog:delete',

  // Inventory
  INVENTORY_READ = 'inventory:read',
  INVENTORY_WRITE = 'inventory:write',
  INVENTORY_ADJUST = 'inventory:adjust',

  // Orders
  ORDERS_READ = 'orders:read',
  ORDERS_WRITE = 'orders:write',

  // Payments & finance
  PAYMENTS_READ = 'payments:read',
  PAYMENTS_VERIFY = 'payments:verify',
  REFUNDS_APPROVE = 'refunds:approve',

  // Returns
  RETURNS_READ = 'returns:read',
  RETURNS_WRITE = 'returns:write',

  // Logistics
  SHIPPING_MANAGE = 'shipping:manage',

  // Customers (staff-facing)
  CUSTOMERS_READ = 'customers:read',
  CUSTOMERS_WRITE = 'customers:write',

  // Platform administration
  USERS_MANAGE = 'users:manage',
  MARKETS_MANAGE = 'markets:manage',
  REPORTS_READ = 'reports:read',
  AUDIT_READ = 'audit:read',

  // MFA self-management (staff roles)
  MFA_MANAGE = 'mfa:manage',
}
