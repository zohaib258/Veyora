# Veyora Entity-Relationship Diagram (ERD)

**Document Version:** 1.3 (Phase 4 Stage 2 ERD Amendment)
**Database Engine:** PostgreSQL 16+  
**Target Domain Clusters:** 10 Core Subsystems  
**Date:** November 2026

---

## 1. Domain Clusters & Overview

The Veyora database model is divided into 10 logical domain clusters:

1. **Identity & RBAC:** Users, roles, user_roles, addresses, staff invitations.
2. **Markets & Localization:** Markets, currencies, price lists, price list items.
3. **Catalog & Attributes:** Categories, size charts, products, product variants.
4. **Warehouses & Inventory:** Warehouses, inventory balances, stock reservations, stock movements.
5. **Orders & Commercials:** Orders, order items, order status history.
6. **Payments & Reconciliations:** Payment attempts, payment events, bank transfer proofs, COD verifications.
7. **Logistics & Shipments:** Shipments, delivery zones, delivery assignments.
8. **Reverse Logistics (RMA):** Return requests, return items, exchange requests.
9. **Promotions & Social:** Promotions, coupons, reviews.
10. **System Operations:** Outbox events, audit events.

---

## 2. Global Entity-Relationship Diagram (Mermaid)

```mermaid
erDiagram
    %% ==========================================
    %% 1. IDENTITY & ACCESS (IAM)
    %% ==========================================
    USERS ||--o{ USER_ROLES : "assigned"
    ROLES ||--o{ USER_ROLES : "categorizes"
    USERS ||--o{ CUSTOMER_ADDRESSES : "maintains"
    USERS ||--o{ STAFF_INVITATIONS : "invites"
    USERS ||--o{ STAFF_INVITATIONS : "accepts"
    STAFF_INVITATIONS ||--o{ STAFF_INVITATION_ROLES : "grants"
    ROLES ||--o{ STAFF_INVITATION_ROLES : "assigned_as"

    %% ==========================================
    %% 2. MARKETS, CURRENCIES & PRICING
    %% ==========================================
    CURRENCIES ||--o{ MARKETS : "default_currency"
    CURRENCIES ||--o{ PRICE_LISTS : "denominated_in"
    MARKETS ||--o{ PRICE_LISTS : "configures"
    PRICE_LISTS ||--o{ PRICE_LIST_ITEMS : "contains"
    PRODUCT_VARIANTS ||--o{ PRICE_LIST_ITEMS : "priced_as"

    %% ==========================================
    %% 3. CATALOG & SIZING
    %% ==========================================
    CATEGORIES ||--o{ CATEGORIES : "parent_of"
    CATEGORIES ||--o{ PRODUCTS : "contains"
    CATEGORIES ||--o{ SIZE_CHART : "references"
    PRODUCTS ||--o{ PRODUCT_VARIANTS : "owns"
    SIZE_CHART ||--o{ PRODUCTS : "guides"

    %% ==========================================
    %% 4. INVENTORY & WAREHOUSING
    %% ==========================================
    WAREHOUSES ||--o{ INVENTORY_BALANCES : "stores"
    PRODUCT_VARIANTS ||--o{ INVENTORY_BALANCES : "held_at"
    WAREHOUSES ||--o{ STOCK_RESERVATIONS : "reserves_from"
    PRODUCT_VARIANTS ||--o{ STOCK_RESERVATIONS : "allocated_for"
    WAREHOUSES ||--o{ STOCK_MOVEMENTS : "logs"
    PRODUCT_VARIANTS ||--o{ STOCK_MOVEMENTS : "tracked_in"

    %% ==========================================
    %% 5. ORDERS & COMMERCIAL SNAPSHOTS
    %% ==========================================
    USERS ||--o{ ORDERS : "places"
    MARKETS ||--o{ ORDERS : "destined_for"
    CURRENCIES ||--o{ ORDERS : "billed_in"
    ORDERS ||--o{ ORDER_ITEMS : "comprises"
    PRODUCT_VARIANTS ||--o{ ORDER_ITEMS : "purchased_as"
    ORDERS ||--o{ ORDER_STATUS_HISTORY : "transitions"

    %% ==========================================
    %% 6. PAYMENTS & VERIFICATIONS
    %% ==========================================
    ORDERS ||--o{ PAYMENT_ATTEMPTS : "settled_by"
    CURRENCIES ||--o{ PAYMENT_ATTEMPTS : "charged_in"
    PAYMENT_ATTEMPTS ||--o| BANK_TRANSFER_PROOFS : "verified_via"
    ORDERS ||--o| COD_VERIFICATIONS : "secured_by"

    %% ==========================================
    %% 7. SHIPMENTS & FLEET
    %% ==========================================
    ORDERS ||--o{ SHIPMENTS : "dispatched_in"
    SHIPMENTS ||--o| DELIVERY_ASSIGNMENTS : "assigned_to"
    USERS ||--o{ DELIVERY_ASSIGNMENTS : "delivered_by_rider"

    %% ==========================================
    %% 8. REVERSE LOGISTICS (RMA)
    %% ==========================================
    ORDERS ||--o{ RETURN_REQUESTS : "returns"
    RETURN_REQUESTS ||--o{ RETURN_ITEMS : "contains"
    ORDER_ITEMS ||--o{ RETURN_ITEMS : "returned_line"
    RETURN_ITEMS ||--o| EXCHANGE_REQUESTS : "initiates"
    PRODUCT_VARIANTS ||--o{ EXCHANGE_REQUESTS : "targets_variant"

    %% ==========================================
    %% 9. AUDIT & OUTBOX
    %% ==========================================
    USERS ||--o{ AUDIT_EVENTS : "performed_by"
```

---

## 3. Entity Attributes & Cardinality Breakdown

### 3.1 Identity & Access Management (IAM)

```mermaid
erDiagram
    USERS {
        uuid id PK
        string email UK
        string phone_number
        string password_hash
        string first_name
        string last_name
        boolean is_active
        boolean is_email_verified
        boolean is_phone_verified
        boolean mfa_enabled
        int failed_login_attempts
        timestamp locked_until
        timestamp created_at
    }
    ROLES {
        string id PK "SUPER_ADMIN, STORE_ADMIN, etc."
        string name
        string description
    }
    USER_ROLES {
        uuid user_id PK, FK
        string role_id PK, FK
        timestamp assigned_at
    }
    CUSTOMER_ADDRESSES {
        uuid id PK
        uuid user_id FK
        string address_type "SHIPPING, BILLING"
        string full_name
        string phone_number
        string address_line_1
        string city
        string state_province
        string postal_code
        string country_code
        boolean is_default
    }
    STAFF_INVITATIONS {
        uuid id PK
        string email "normalized; unique while pending"
        string token_hash UK "SHA-256 only"
        uuid invited_by_user_id FK
        uuid accepted_by_user_id FK "nullable"
        timestamp expires_at
        timestamp accepted_at "nullable"
        timestamp revoked_at "nullable"
        timestamp last_sent_at
    }
    STAFF_INVITATION_ROLES {
        uuid invitation_id PK, FK
        string role_id PK, FK
    }
    USERS ||--o{ USER_ROLES : "has"
    ROLES ||--o{ USER_ROLES : "classifies"
    USERS ||--o{ CUSTOMER_ADDRESSES : "owns"
    USERS ||--o{ STAFF_INVITATIONS : "invites"
    USERS ||--o{ STAFF_INVITATIONS : "accepts"
    STAFF_INVITATIONS ||--o{ STAFF_INVITATION_ROLES : "grants"
    ROLES ||--o{ STAFF_INVITATION_ROLES : "assigns"
```

- **Cardinalities:**
  - `USERS` to `USER_ROLES`: **1 to Many** (A user can possess multiple roles; e.g. Store Admin + Support Agent).
  - `USERS` to `CUSTOMER_ADDRESSES`: **1 to Many** (A customer can save multiple shipping/billing addresses).
  - `USERS` to `STAFF_INVITATIONS`: **1 to Many** as inviter and acceptor (invitations retain who sent them; acceptance records the created user).
  - `STAFF_INVITATIONS` to `STAFF_INVITATION_ROLES`: **1 to Many** (initial role grants applied atomically on acceptance).

---

### 3.2 Catalog, Sizing & Market Pricing

```mermaid
erDiagram
    CATEGORIES {
        uuid id PK
        uuid parent_id FK "nullable self-ref"
        string slug UK
        jsonb name_translations
        string audience "MEN, WOMEN, KIDS"
        boolean is_active
    }
    SIZE_CHART {
        uuid id PK
        string name
        string audience
        string unit "CM, INCH"
        jsonb dimensions_matrix
    }
    PRODUCTS {
        uuid id PK
        uuid category_id FK
        uuid size_chart_id FK "nullable"
        string slug UK
        jsonb title_translations
        jsonb description_translations
        string brand "Default: Veyora"
        string audience
        string fit_type
        string status "DRAFT, ACTIVE, ARCHIVED"
    }
    PRODUCT_VARIANTS {
        uuid id PK
        uuid product_id FK
        string sku UK
        string barcode
        string size_label "S, M, L, XL"
        string color_name "Navy Blue"
        string color_hex "#000080"
        int weight_grams
        boolean is_active
    }
    PRICE_LISTS {
        uuid id PK
        string market_code FK "PK, GB, US, etc."
        string currency_code FK "PKR, GBP, USD"
        string name
        boolean is_active
        timestamp valid_from
        timestamp valid_to "nullable; > valid_from"
    }
    PRICE_LIST_ITEMS {
        uuid id PK
        uuid price_list_id FK
        uuid variant_id FK
        bigint amount_minor_units "CHECK >= 0"
        bigint compare_at_amount_minor_units "nullable; >= amount"
    }
    CATEGORIES ||--o{ PRODUCTS : "contains"
    SIZE_CHART ||--o{ PRODUCTS : "guides"
    PRODUCTS ||--o{ PRODUCT_VARIANTS : "owns"
    MARKETS ||--o{ PRICE_LISTS : "configures"
    CURRENCIES ||--o{ PRICE_LISTS : "denominated_in"
    PRICE_LISTS ||--o{ PRICE_LIST_ITEMS : "prices"
    PRODUCT_VARIANTS ||--o{ PRICE_LIST_ITEMS : "has_price"
```

- **Cardinalities:**
  - `PRODUCTS` to `PRODUCT_VARIANTS`: **1 to Many** (One product has multiple size/color variants).
  - `PRODUCT_VARIANTS` to `PRICE_LIST_ITEMS`: **1 to Many** (One variant has a distinct price per market price list).
  - `CATEGORIES` to `CATEGORIES`: **1 to Many** (Parent category to subcategories).

---

### 3.3 Warehouses & Inventory Management

```mermaid
erDiagram
    WAREHOUSES {
        uuid id PK
        string code UK "LHR-WH-01"
        string name
        string country_code
        string city
        boolean is_active
    }
    INVENTORY_BALANCES {
        uuid id PK
        uuid warehouse_id FK
        uuid variant_id FK
        int on_hand_quantity
        int reserved_quantity
    }
    STOCK_RESERVATIONS {
        uuid id PK
        uuid variant_id FK
        uuid warehouse_id FK
        uuid cart_id "nullable"
        uuid order_id "nullable"
        int quantity
        string status "PENDING, COMMITTED, RELEASED"
        timestamp expires_at
    }
    STOCK_MOVEMENTS {
        uuid id PK
        uuid warehouse_id FK
        uuid variant_id FK
        string movement_type "PURCHASE, ALLOCATION, RESTOCK, SCRAP"
        int quantity_delta
        int balance_after
        string reference_type "ORDER, RMA, ADJUSTMENT"
        string reference_id
    }
    WAREHOUSES ||--o{ INVENTORY_BALANCES : "stocks"
    PRODUCT_VARIANTS ||--o{ INVENTORY_BALANCES : "quantified_at"
    WAREHOUSES ||--o{ STOCK_RESERVATIONS : "reserves_at"
    WAREHOUSES ||--o{ STOCK_MOVEMENTS : "logs_at"
```

- **Cardinalities:**
  - `WAREHOUSES` × `PRODUCT_VARIANTS` to `INVENTORY_BALANCES`: **Unique Composite (1 to 1 per combination)**.
  - `PRODUCT_VARIANTS` to `STOCK_MOVEMENTS`: **1 to Many** (Immutable ledger of all stock changes).

---

### 3.4 Orders, Payments & Fulfillment

```mermaid
erDiagram
    ORDERS {
        uuid id PK
        string order_number UK
        uuid customer_id FK "nullable for guest"
        string market_code FK
        string currency_code FK
        string status "PENDING, CONFIRMED, SHIPPED, etc."
        string payment_status "UNPAID, PAID, REFUNDED"
        bigint subtotal_minor_units
        bigint discount_total_minor_units
        bigint shipping_total_minor_units
        bigint grand_total_minor_units
        jsonb shipping_address_snapshot
        jsonb billing_address_snapshot
    }
    ORDER_ITEMS {
        uuid id PK
        uuid order_id FK
        uuid variant_id FK
        string sku_snapshot
        string title_snapshot
        jsonb variant_attributes_snapshot
        bigint unit_price_minor_units
        int quantity
        bigint line_total_minor_units
    }
    PAYMENT_ATTEMPTS {
        uuid id PK
        uuid order_id FK
        string provider_name "SAFEPAY, JAZZCASH, EASYPAISA, NAYAPAY, BT, COD"
        string idempotency_key UK
        bigint amount_minor_units
        string currency_code
        string status "INITIATED, CAPTURED, FAILED"
    }
    SHIPMENTS {
        uuid id PK
        uuid order_id FK
        string fulfillment_method "OWN_FLEET, COMMERCIAL_COURIER"
        string courier_code "TCS, LEOPARDS, TRAX"
        string tracking_number
        string status "MANIFESTED, IN_TRANSIT, DELIVERED, RTO"
    }
    ORDERS ||--o{ ORDER_ITEMS : "contains"
    ORDERS ||--o{ PAYMENT_ATTEMPTS : "funded_by"
    ORDERS ||--o{ SHIPMENTS : "delivered_via"
```

- **Cardinalities:**
  - `ORDERS` to `ORDER_ITEMS`: **1 to Many** (An order has one or more line items).
  - `ORDERS` to `PAYMENT_ATTEMPTS`: **1 to Many** (Supports payment retries or multi-step authorizations).
  - `ORDERS` to `SHIPMENTS`: **1 to Many** (Supports split shipments when items originate from different locations or times).

---

## 4. Implemented Subgraph (Phases 2–4, November 2026)

The full §2 diagram describes the target end-state (Phases 2–9). The current physical schema contains
the Phase 2 foundation, the Phase 3 IAM extensions and the Phase 4 pricing/staff-invitation tables
(see `docs/DATABASE.md` §2.10–2.11 and §4). Orders, payments, logistics, RMA, promotions and the
outbox remain **deferred** to their respective phases.

```mermaid
erDiagram
    %% 1. IDENTITY & RBAC
    USERS ||--o{ USER_ROLES : "assigned"
    ROLES ||--o{ USER_ROLES : "categorizes"
    USERS ||--o{ CUSTOMER_ADDRESSES : "maintains"
    USERS ||--o{ STAFF_INVITATIONS : "invites"
    USERS ||--o{ STAFF_INVITATIONS : "accepts"
    STAFF_INVITATIONS ||--o{ STAFF_INVITATION_ROLES : "grants"
    ROLES ||--o{ STAFF_INVITATION_ROLES : "assigned_as"
    USERS ||--o{ STOCK_MOVEMENTS : "performs"
    USERS ||--o{ AUDIT_EVENTS : "acts"
    ROLES ||--o{ ROLE_PERMISSIONS : "grants"
    PERMISSIONS ||--o{ ROLE_PERMISSIONS : "granted_to"
    USERS ||--o{ USER_SESSIONS : "holds"
    USERS ||--o{ USER_TOKENS : "receives"

    %% 2. MARKETS & LOCALIZATION (REFERENCE DATA)
    COUNTRIES ||--o{ CUSTOMER_ADDRESSES : "locates"
    COUNTRIES ||--o{ WAREHOUSES : "hosts"
    CURRENCIES ||--o{ MARKETS : "default_currency"
    CURRENCIES ||--o{ PRICE_LISTS : "denominated_in"
    MARKETS ||--o{ PRICE_LISTS : "configures"
    PRICE_LISTS ||--o{ PRICE_LIST_ITEMS : "contains"
    PRODUCT_VARIANTS ||--o{ PRICE_LIST_ITEMS : "priced_as"

    %% 3. CATALOG
    CATEGORIES ||--o{ CATEGORIES : "parent_of"
    CATEGORIES ||--o{ PRODUCTS : "contains"
    BRANDS ||--o{ PRODUCTS : "published_by"
    SIZE_CHARTS ||--o{ PRODUCTS : "guides"
    PRODUCTS ||--o{ PRODUCT_VARIANTS : "owns"
    PRODUCTS ||--o{ PRODUCT_IMAGES : "showcases"
    PRODUCTS ||--o{ PRODUCT_ATTRIBUTES : "describes"
    PRODUCT_VARIANTS }o--|| PRODUCT_IMAGES : "color_shots"

    %% 4. WAREHOUSING & INVENTORY
    WAREHOUSES ||--o{ INVENTORY_BALANCES : "stores"
    PRODUCT_VARIANTS ||--o{ INVENTORY_BALANCES : "held_at"
    WAREHOUSES ||--o{ STOCK_MOVEMENTS : "journalizes"
    PRODUCT_VARIANTS ||--o{ STOCK_MOVEMENTS : "moves"
    WAREHOUSES ||--o{ STOCK_RESERVATIONS : "reserves_from"
    PRODUCT_VARIANTS ||--o{ STOCK_RESERVATIONS : "reserved_as"

    USERS {
        uuid id PK
        varchar email UK
        varchar phone_number
        varchar password_hash
        boolean is_active
        boolean mfa_enabled
        timestamptz deleted_at "soft delete"
    }
    ROLES {
        varchar id PK "SUPER_ADMIN, CUSTOMER, ..."
    }
    PERMISSIONS {
        varchar id PK "resource:action"
        text description
    }
    ROLE_PERMISSIONS {
        varchar role_id PK, FK
        varchar permission_id PK, FK
    }
    USER_SESSIONS {
        uuid id PK
        uuid user_id FK
        uuid family_id "rotation chain"
        varchar token_hash UK "SHA-256 only"
        timestamptz expires_at
        timestamptz revoked_at "nullable"
    }
    USER_TOKENS {
        uuid id PK
        uuid user_id FK
        varchar type "EMAIL_VERIFICATION, PASSWORD_RESET"
        varchar token_hash UK "SHA-256 only"
        timestamptz expires_at
        timestamptz consumed_at "nullable"
    }
    USER_ROLES {
        uuid user_id PK
        varchar role_id PK
    }
    CUSTOMER_ADDRESSES {
        uuid id PK
        uuid user_id FK
        varchar address_type "SHIPPING, BILLING"
        varchar country_code FK
        boolean is_default
    }
    STAFF_INVITATIONS {
        uuid id PK
        varchar email "normalized; unique while pending"
        varchar token_hash UK "SHA-256 only"
        uuid invited_by_user_id FK
        uuid accepted_by_user_id FK "nullable"
        timestamptz expires_at "> created_at"
        timestamptz accepted_at "nullable"
        timestamptz revoked_at "nullable"
        timestamptz last_sent_at
    }
    STAFF_INVITATION_ROLES {
        uuid invitation_id PK, FK
        varchar role_id PK, FK
    }
    COUNTRIES {
        varchar code PK "ISO 3166-1 alpha-2"
    }
    CURRENCIES {
        varchar code PK "PKR, USD, ..."
        int minor_unit_factor "100 paisa/cents per unit"
    }
    MARKETS {
        varchar code PK "ISO country code"
        varchar default_currency_code FK
        varchar customs_terms "DAP, DDP"
        boolean is_active "PK active only (ADR-011)"
    }
    PRICE_LISTS {
        uuid id PK
        varchar market_code FK
        varchar currency_code FK
        varchar name
        boolean is_active
        timestamptz valid_from
        timestamptz valid_to "nullable; > valid_from"
    }
    PRICE_LIST_ITEMS {
        uuid id PK
        uuid price_list_id FK "CASCADE"
        uuid variant_id FK "CASCADE"
        bigint amount_minor_units "CHECK >= 0"
        bigint compare_at_amount_minor_units "nullable; >= amount"
    }
    BRANDS {
        uuid id PK
        varchar slug UK
        boolean is_active
    }
    CATEGORIES {
        uuid id PK
        uuid parent_id FK "self-referential tree"
        varchar slug UK
        jsonb name_translations "en + ur (ADR-007)"
        varchar audience "MEN, WOMEN, KIDS, UNISEX"
    }
    PRODUCTS {
        uuid id PK
        uuid category_id FK
        uuid brand_id FK
        uuid size_chart_id FK "nullable"
        varchar slug UK
        jsonb title_translations
        varchar status "DRAFT, ACTIVE, ARCHIVED"
        timestamptz archived_at "soft delete"
    }
    PRODUCT_VARIANTS {
        uuid id PK
        uuid product_id FK "CASCADE"
        varchar sku UK
        varchar size_label
        varchar color_name
    }
    PRODUCT_IMAGES {
        uuid id PK
        uuid product_id FK "CASCADE"
        uuid variant_id FK "nullable"
        boolean is_primary
    }
    PRODUCT_ATTRIBUTES {
        uuid id PK
        uuid product_id FK "CASCADE"
        varchar name "UNIQUE with product_id"
        varchar value
    }
    WAREHOUSES {
        uuid id PK
        varchar code UK "LHR-WH-01 (ADR-015)"
        varchar country_code FK
    }
    INVENTORY_BALANCES {
        uuid id PK
        uuid warehouse_id FK
        uuid variant_id FK
        int on_hand_quantity "CHECK >= 0"
        int reserved_quantity "CHECK <= on_hand"
    }
    STOCK_RESERVATIONS {
        uuid id PK
        uuid variant_id FK
        uuid warehouse_id FK
        int quantity "CHECK > 0"
        varchar status "PENDING, COMMITTED, RELEASED, EXPIRED"
        timestamptz expires_at
    }
    STOCK_MOVEMENTS {
        uuid id PK
        uuid warehouse_id FK
        uuid variant_id FK
        varchar movement_type "PURCHASE_RECEIPT, ORDER_ALLOCATION, ..."
        int quantity_delta
        int balance_after "ledger running balance"
    }
    AUDIT_EVENTS {
        uuid id PK
        uuid actor_id FK "nullable"
        varchar action
        varchar resource_type
        varchar resource_id
        varchar correlation_id
    }
```

- **Deletion rules (Phases 2–4):** `CASCADE` only for owned children (addresses, user roles, variants,
  images, attributes, invitation-role grants); `RESTRICT` for ledgers, stock references and invitation
  inviters/roles (inventory, movements, reservations, category/brand/warehouse links, `roles`);
  `SET NULL` for optional actors (`performed_by_user_id`, `actor_id`, invitation `accepted_by_user_id`)
  so audit and invitation history survive user deletion.
- **Ledger integrity:** `stock_movements` is append-only with a running `balance_after` per movement;
  `inventory_balances` enforces `reserved_quantity <= on_hand_quantity` and non-negativity via
  database `CHECK` constraints.
- **Pricing integrity:** `price_lists` enforces the uniqueness of `(market_code, currency_code)` and a
  positive half-open validity window; `price_list_items` stores exact minor units and enforces
  `amount_minor_units >= 0` and `compare_at_amount_minor_units >= amount_minor_units`.
- **Invitation integrity:** invitation emails are stored normalized; at most one pending invitation
  exists per email via a partial unique index; accepted/revoked states are mutually exclusive; only
  SHA-256 token hashes are stored.
