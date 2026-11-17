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
