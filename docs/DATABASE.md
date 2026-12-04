# Veyora Database Architecture & Specification

**Document Version:** 1.4 (Phase 4 Stage 2 Database Amendment)
**Database Engine:** PostgreSQL 16+  
**ORM & Migrations:** Prisma ORM 7.x — Rust-free client, driver adapters, `prisma.config.ts` (see ADR-017)  
**Character Set:** UTF-8 (`en_US.UTF-8` / `C.UTF-8`) with Full Unicode & RTL Support  
**Primary Key Convention:** UUID v4 / ULID (Time-sortable UUID)

---

## 1. Database Design Principles & Conventions

1. **Strict Relational Integrity:** Enforce foreign key constraints, `ON DELETE RESTRICT` for financial and inventory ledgers, and database-level `CHECK` constraints to prevent invalid business states.
2. **Minor-Unit Monetary Storage:** All financial amounts are stored as 64-bit signed integers (`BIGINT`), representing minor currency units (e.g., Paisas in PKR, Cents in USD/EUR, Pence in GBP, Halalas in SAR).
3. **Optimistic & Pessimistic Concurrency Controls:** High-contention entities (such as inventory balances and coupon usages) utilize atomic conditional SQL updates and row-level locking (`SELECT ... FOR UPDATE`).
4. **Immutable Audit Trails:** Transaction histories, stock movements, payment events, and audit logs are append-only. Application database roles do not possess `DELETE` privileges on these tables.
5. **Soft-Delete with Snapshotting:** Catalog items and user accounts utilize soft-deletion (`deleted_at` / `archived_at`). Historical orders permanently snapshot product titles, SKU codes, prices, and customer addresses to remain unaffected by future catalog edits.
6. **Naming Conventions:**
   - Tables: `snake_case`, pluralized (e.g., `product_variants`, `order_items`).
   - Columns: `snake_case` (e.g., `created_at`, `is_active`, `unit_price_minor_units`).
   - Foreign Keys: `<singular_entity>_id` (e.g., `product_id`, `warehouse_id`).
   - Indexes: `idx_<table_name>_<column_name(s)>`.
   - Unique Constraints: `uq_<table_name>_<column_name(s)>`.

---

## 2. PostgreSQL Schema Definitions (Prisma-Compatible DDL)

### 2.1 Identity & Access Management (IAM)

```sql
-- User Accounts (Staff and Customers)
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email VARCHAR(255) NOT NULL,
    phone_number VARCHAR(30),
    password_hash VARCHAR(255) NOT NULL,
    first_name VARCHAR(100) NOT NULL,
    last_name VARCHAR(100) NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    is_email_verified BOOLEAN NOT NULL DEFAULT FALSE,
    is_phone_verified BOOLEAN NOT NULL DEFAULT FALSE,
    mfa_enabled BOOLEAN NOT NULL DEFAULT FALSE,
    mfa_secret VARCHAR(255),
    failed_login_attempts INT NOT NULL DEFAULT 0,
    locked_until TIMESTAMP WITH TIME ZONE,
    last_login_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    deleted_at TIMESTAMP WITH TIME ZONE,
    CONSTRAINT uq_users_email UNIQUE (email)
);

CREATE INDEX idx_users_phone ON users(phone_number) WHERE phone_number IS NOT NULL;
CREATE INDEX idx_users_email ON users(email);

-- Roles and Permissions (RBAC)
CREATE TABLE roles (
    id VARCHAR(50) PRIMARY KEY, -- 'SUPER_ADMIN', 'CUSTOMER', 'STORE_ADMIN', etc.
    name VARCHAR(100) NOT NULL,
    description TEXT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE user_roles (
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role_id VARCHAR(50) NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
    assigned_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, role_id)
);

-- Customer Addresses
CREATE TABLE customer_addresses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    address_type VARCHAR(20) NOT NULL DEFAULT 'SHIPPING', -- 'SHIPPING', 'BILLING'
    full_name VARCHAR(200) NOT NULL,
    phone_number VARCHAR(30) NOT NULL,
    address_line_1 VARCHAR(255) NOT NULL,
    address_line_2 VARCHAR(255),
    city VARCHAR(100) NOT NULL,
    state_province VARCHAR(100),
    postal_code VARCHAR(20),
    country_code VARCHAR(2) NOT NULL, -- ISO 3166-1 alpha-2
    is_default BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_addresses_user_id ON customer_addresses(user_id);
```

### 2.2 Markets, Currencies & Price Lists

```sql
-- Supported Currencies
CREATE TABLE currencies (
    code VARCHAR(3) PRIMARY KEY, -- 'PKR', 'USD', 'GBP', 'AED', 'SAR', 'EUR'
    name VARCHAR(50) NOT NULL,
    symbol VARCHAR(10) NOT NULL,
    decimal_digits INT NOT NULL DEFAULT 2,
    minor_unit_factor INT NOT NULL DEFAULT 100,
    is_active BOOLEAN NOT NULL DEFAULT TRUE
);

-- Target Markets
CREATE TABLE markets (
    code VARCHAR(2) PRIMARY KEY, -- 'PK', 'GB', 'US', 'AE', 'SA', 'DE'
    name VARCHAR(100) NOT NULL,
    default_currency_code VARCHAR(3) NOT NULL REFERENCES currencies(code),
    default_locale VARCHAR(10) NOT NULL DEFAULT 'en-US',
    timezone VARCHAR(50) NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT FALSE,
    customs_terms VARCHAR(20) NOT NULL DEFAULT 'DAP', -- 'DAP', 'DDP'
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Market Price Lists
CREATE TABLE price_lists (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    market_code VARCHAR(2) NOT NULL REFERENCES markets(code),
    currency_code VARCHAR(3) NOT NULL REFERENCES currencies(code),
    name VARCHAR(100) NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    valid_from TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    valid_to TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_price_lists_market_currency UNIQUE (market_code, currency_code),
    CONSTRAINT chk_price_lists_validity_window CHECK (valid_to IS NULL OR valid_to > valid_from)
);
```

### 2.3 Fashion Catalogue & Product Variants

```sql
-- Categories (Self-referential tree)
CREATE TABLE categories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    parent_id UUID REFERENCES categories(id) ON DELETE RESTRICT,
    slug VARCHAR(150) NOT NULL,
    name_translations JSONB NOT NULL, -- {"en": "Shirts", "ur": "قمیضیں"}
    description_translations JSONB,
    audience VARCHAR(20) NOT NULL, -- 'MEN', 'WOMEN', 'KIDS', 'UNISEX'
    display_order INT NOT NULL DEFAULT 0,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_categories_slug UNIQUE (slug)
);

CREATE INDEX idx_categories_parent ON categories(parent_id);
CREATE INDEX idx_categories_audience ON categories(audience);

-- Sizing Charts
CREATE TABLE size_charts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(100) NOT NULL,
    audience VARCHAR(20) NOT NULL,
    category_id UUID REFERENCES categories(id) ON DELETE SET NULL,
    unit VARCHAR(10) NOT NULL DEFAULT 'CM', -- 'CM', 'INCH'
    dimensions_matrix JSONB NOT NULL, -- Matrix of measurements by size (Chest, Waist, Length)
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Base Products
CREATE TABLE products (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    category_id UUID NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
    size_chart_id UUID REFERENCES size_charts(id) ON DELETE SET NULL,
    slug VARCHAR(200) NOT NULL,
    title_translations JSONB NOT NULL, -- {"en": "Classic Cotton Oxford Shirt"}
    description_translations JSONB NOT NULL,
    brand VARCHAR(100) NOT NULL DEFAULT 'Veyora',
    audience VARCHAR(20) NOT NULL,
    season VARCHAR(50),
    collection VARCHAR(100),
    fabric_composition VARCHAR(200),
    fit_type VARCHAR(50), -- 'Slim Fit', 'Regular Fit', 'Oversized'
    care_instructions TEXT,
    status VARCHAR(20) NOT NULL DEFAULT 'DRAFT', -- 'DRAFT', 'ACTIVE', 'ARCHIVED'
    seo_metadata JSONB,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    archived_at TIMESTAMP WITH TIME ZONE,
    CONSTRAINT uq_products_slug UNIQUE (slug)
);

CREATE INDEX idx_products_category ON products(category_id);
CREATE INDEX idx_products_status ON products(status);
CREATE INDEX idx_products_search ON products USING GIN (to_tsvector('english', title_translations->>'en'));

-- Product Variants (Sellable SKUs)
CREATE TABLE product_variants (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    sku VARCHAR(64) NOT NULL,
    barcode VARCHAR(64),
    size_label VARCHAR(30) NOT NULL, -- 'S', 'M', 'L', 'XL', '32x34'
    color_name VARCHAR(50) NOT NULL, -- 'Navy Blue'
    color_hex VARCHAR(7),            -- '#000080'
    weight_grams INT NOT NULL DEFAULT 500,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_variants_sku UNIQUE (sku)
);

CREATE INDEX idx_variants_product ON product_variants(product_id);
CREATE INDEX idx_variants_sku ON product_variants(sku);

-- Variant Price List Items
CREATE TABLE price_list_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    price_list_id UUID NOT NULL REFERENCES price_lists(id) ON DELETE CASCADE,
    variant_id UUID NOT NULL REFERENCES product_variants(id) ON DELETE CASCADE,
    amount_minor_units BIGINT NOT NULL,
    compare_at_amount_minor_units BIGINT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_price_items_list_variant UNIQUE (price_list_id, variant_id),
    CONSTRAINT chk_price_items_amount_non_negative CHECK (amount_minor_units >= 0),
    CONSTRAINT chk_price_items_compare_at CHECK (
        compare_at_amount_minor_units IS NULL
        OR compare_at_amount_minor_units >= amount_minor_units
    )
);

CREATE INDEX idx_price_items_variant ON price_list_items(variant_id);
```

### 2.4 Warehouses, Inventory Ledger & Reservations

```sql
-- Physical Warehouses
CREATE TABLE warehouses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code VARCHAR(50) NOT NULL, -- 'LHR-WH-01'
    name VARCHAR(100) NOT NULL,
    country_code VARCHAR(2) NOT NULL DEFAULT 'PK',
    city VARCHAR(100) NOT NULL DEFAULT 'Lahore',
    address_line VARCHAR(255) NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_warehouses_code UNIQUE (code)
);

-- Variant Balances per Warehouse
CREATE TABLE inventory_balances (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    warehouse_id UUID NOT NULL REFERENCES warehouses(id) ON DELETE RESTRICT,
    variant_id UUID NOT NULL REFERENCES product_variants(id) ON DELETE RESTRICT,
    on_hand_quantity INT NOT NULL DEFAULT 0,
    reserved_quantity INT NOT NULL DEFAULT 0,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_inventory_wh_variant UNIQUE (warehouse_id, variant_id),
    CONSTRAINT chk_non_negative_on_hand CHECK (on_hand_quantity >= 0),
    CONSTRAINT chk_non_negative_reserved CHECK (reserved_quantity >= 0),
    CONSTRAINT chk_reserved_lte_on_hand CHECK (reserved_quantity <= on_hand_quantity)
);

CREATE INDEX idx_inventory_variant ON inventory_balances(variant_id);

-- Atomic Checkout Reservations
CREATE TABLE stock_reservations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    variant_id UUID NOT NULL REFERENCES product_variants(id) ON DELETE RESTRICT,
    warehouse_id UUID NOT NULL REFERENCES warehouses(id) ON DELETE RESTRICT,
    cart_id UUID,
    order_id UUID,
    quantity INT NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'PENDING', -- 'PENDING', 'COMMITTED', 'RELEASED', 'EXPIRED'
    expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_positive_reservation CHECK (quantity > 0)
);

CREATE INDEX idx_reservations_status_expires ON stock_reservations(status, expires_at);
CREATE INDEX idx_reservations_cart ON stock_reservations(cart_id) WHERE cart_id IS NOT NULL;

-- Immutable Stock Movement Ledger
CREATE TABLE stock_movements (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    warehouse_id UUID NOT NULL REFERENCES warehouses(id) ON DELETE RESTRICT,
    variant_id UUID NOT NULL REFERENCES product_variants(id) ON DELETE RESTRICT,
    movement_type VARCHAR(30) NOT NULL, -- 'PURCHASE_RECEIPT', 'ORDER_ALLOCATION', 'RETURN_RESTOCK', 'DAMAGE_SCRAP', 'TRANSFER'
    quantity_delta INT NOT NULL,
    balance_after INT NOT NULL,
    reference_type VARCHAR(50), -- 'ORDER', 'RMA', 'MANUAL_ADJUSTMENT'
    reference_id VARCHAR(100),
    performed_by_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_movements_variant ON stock_movements(variant_id);
CREATE INDEX idx_movements_warehouse ON stock_movements(warehouse_id);
```

### 2.5 Orders, Commercial Snapshots & Order Items

```sql
-- Orders
CREATE TABLE orders (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_number VARCHAR(50) NOT NULL, -- e.g. 'VYR-202611-10042'
    customer_id UUID REFERENCES users(id) ON DELETE SET NULL,
    market_code VARCHAR(2) NOT NULL REFERENCES markets(code),
    currency_code VARCHAR(3) NOT NULL REFERENCES currencies(code),
    status VARCHAR(30) NOT NULL DEFAULT 'PENDING', -- 'PENDING', 'PAYMENT_PENDING', 'CONFIRMED', 'PROCESSING', 'SHIPPED', 'DELIVERED', 'CANCELLED', 'RETURNED'
    payment_status VARCHAR(30) NOT NULL DEFAULT 'UNPAID', -- 'UNPAID', 'AUTHORIZED', 'PAID', 'PARTIALLY_REFUNDED', 'REFUNDED'
    fulfillment_status VARCHAR(30) NOT NULL DEFAULT 'UNFULFILLED', -- 'UNFULFILLED', 'ALLOCATED', 'PICKED', 'PACKED', 'SHIPPED', 'DELIVERED'
    subtotal_minor_units BIGINT NOT NULL,
    discount_total_minor_units BIGINT NOT NULL DEFAULT 0,
    shipping_total_minor_units BIGINT NOT NULL DEFAULT 0,
    tax_total_minor_units BIGINT NOT NULL DEFAULT 0,
    grand_total_minor_units BIGINT NOT NULL,
    customer_email VARCHAR(255) NOT NULL,
    customer_phone VARCHAR(30) NOT NULL,
    shipping_address_snapshot JSONB NOT NULL,
    billing_address_snapshot JSONB NOT NULL,
    placed_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_orders_order_number UNIQUE (order_number),
    CONSTRAINT chk_positive_grand_total CHECK (grand_total_minor_units >= 0)
);

CREATE INDEX idx_orders_customer ON orders(customer_id);
CREATE INDEX idx_orders_status ON orders(status);
CREATE INDEX idx_orders_created ON orders(created_at DESC);

-- Immutable Order Line Items
CREATE TABLE order_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    variant_id UUID NOT NULL REFERENCES product_variants(id) ON DELETE RESTRICT,
    sku_snapshot VARCHAR(64) NOT NULL,
    title_snapshot VARCHAR(255) NOT NULL,
    variant_attributes_snapshot JSONB NOT NULL, -- {"size": "M", "color": "Navy"}
    unit_price_minor_units BIGINT NOT NULL,
    quantity INT NOT NULL,
    discount_amount_minor_units BIGINT NOT NULL DEFAULT 0,
    tax_amount_minor_units BIGINT NOT NULL DEFAULT 0,
    line_total_minor_units BIGINT NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_positive_qty CHECK (quantity > 0)
);

CREATE INDEX idx_order_items_order ON order_items(order_id);
CREATE INDEX idx_order_items_variant ON order_items(variant_id);

-- Order Status Transition History
CREATE TABLE order_status_history (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    from_status VARCHAR(30) NOT NULL,
    to_status VARCHAR(30) NOT NULL,
    changed_by_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    reason TEXT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_order_history_order ON order_status_history(order_id);
```

### 2.6 Payments, Webhooks & COD

```sql
-- Payment Attempts
CREATE TABLE payment_attempts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id UUID NOT NULL REFERENCES orders(id) ON DELETE RESTRICT,
    provider_name VARCHAR(50) NOT NULL, -- 'SAFEPAY', 'JAZZCASH', 'EASYPAISA', 'NAYAPAY', 'BANK_TRANSFER', 'COD'
    transaction_reference VARCHAR(150),
    idempotency_key VARCHAR(100) NOT NULL,
    amount_minor_units BIGINT NOT NULL,
    currency_code VARCHAR(3) NOT NULL REFERENCES currencies(code),
    status VARCHAR(30) NOT NULL DEFAULT 'INITIATED', -- 'INITIATED', 'PENDING_CUSTOMER', 'AUTHORIZED', 'CAPTURED', 'FAILED', 'CANCELLED'
    raw_response_hash VARCHAR(64),
    error_code VARCHAR(50),
    error_message TEXT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_payments_idempotency UNIQUE (idempotency_key)
);

CREATE INDEX idx_payments_order ON payment_attempts(order_id);
CREATE INDEX idx_payments_reference ON payment_attempts(transaction_reference) WHERE transaction_reference IS NOT NULL;

-- Payment Webhook Event Deduplication
CREATE TABLE payment_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    provider_name VARCHAR(50) NOT NULL,
    provider_event_id VARCHAR(150) NOT NULL,
    event_type VARCHAR(100) NOT NULL,
    payload JSONB NOT NULL,
    is_processed BOOLEAN NOT NULL DEFAULT FALSE,
    processed_at TIMESTAMP WITH TIME ZONE,
    error_message TEXT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_payment_events_provider_event UNIQUE (provider_name, provider_event_id)
);

-- Bank Transfer Verification Records
CREATE TABLE bank_transfer_proofs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    payment_attempt_id UUID NOT NULL REFERENCES payment_attempts(id) ON DELETE CASCADE,
    slip_image_url VARCHAR(500) NOT NULL,
    sender_bank_name VARCHAR(100),
    sender_account_title VARCHAR(150),
    reference_number VARCHAR(100),
    status VARCHAR(30) NOT NULL DEFAULT 'SUBMITTED', -- 'SUBMITTED', 'APPROVED', 'REJECTED'
    rejection_reason TEXT,
    verified_by_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    verified_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- COD Verification & Risk Engine
CREATE TABLE cod_verifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    phone_number VARCHAR(30) NOT NULL,
    otp_code_hash VARCHAR(255) NOT NULL,
    attempts_count INT NOT NULL DEFAULT 0,
    expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
    is_verified BOOLEAN NOT NULL DEFAULT FALSE,
    verified_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_cod_verifications_order ON cod_verifications(order_id);
```

### 2.7 Shipping, Couriers & Own Fleet

```sql
-- Shipments
CREATE TABLE shipments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id UUID NOT NULL REFERENCES orders(id) ON DELETE RESTRICT,
    fulfillment_method VARCHAR(20) NOT NULL, -- 'OWN_FLEET', 'COMMERCIAL_COURIER'
    courier_code VARCHAR(50), -- 'TCS', 'LEOPARDS', 'TRAX' (Null for own fleet)
    tracking_number VARCHAR(100),
    shipping_label_url VARCHAR(500),
    status VARCHAR(30) NOT NULL DEFAULT 'MANIFESTED', -- 'MANIFESTED', 'PICKED_UP', 'IN_TRANSIT', 'OUT_FOR_DELIVERY', 'DELIVERED', 'FAILED', 'RTO'
    dispatch_date TIMESTAMP WITH TIME ZONE,
    delivered_date TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_shipments_order ON shipments(order_id);
CREATE INDEX idx_shipments_tracking ON shipments(tracking_number) WHERE tracking_number IS NOT NULL;

-- Lahore Own Delivery Zones
CREATE TABLE delivery_zones (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(100) NOT NULL, -- 'Gulberg & Cantt Zone'
    city VARCHAR(100) NOT NULL DEFAULT 'Lahore',
    zone_boundary_polygon JSONB, -- GeoJSON polygon coordinates
    postal_codes TEXT[],
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Own Delivery Rider Assignments & POD
CREATE TABLE delivery_assignments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    shipment_id UUID NOT NULL REFERENCES shipments(id) ON DELETE RESTRICT,
    rider_user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    status VARCHAR(30) NOT NULL DEFAULT 'ASSIGNED', -- 'ASSIGNED', 'OUT_FOR_DELIVERY', 'COMPLETED', 'FAILED'
    pod_signature_url VARCHAR(500),
    pod_photo_url VARCHAR(500),
    cash_collected_minor_units BIGINT NOT NULL DEFAULT 0,
    cash_remitted BOOLEAN NOT NULL DEFAULT FALSE,
    cash_remitted_at TIMESTAMP WITH TIME ZONE,
    assigned_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    completed_at TIMESTAMP WITH TIME ZONE
);
```

### 2.8 Reverse Logistics (RMA) & Returns

```sql
-- Return Requests
CREATE TABLE return_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id UUID NOT NULL REFERENCES orders(id) ON DELETE RESTRICT,
    return_number VARCHAR(50) NOT NULL, -- 'RMA-202611-0042'
    status VARCHAR(30) NOT NULL DEFAULT 'REQUESTED', -- 'REQUESTED', 'APPROVED', 'RECEIVED', 'INSPECTED', 'COMPLETED', 'REJECTED'
    reason_code VARCHAR(50) NOT NULL, -- 'SIZE_TOO_SMALL', 'FABRIC_DEFECT', 'WRONG_ITEM'
    customer_notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_return_number UNIQUE (return_number)
);

-- Returned Items & Inspection Grading
CREATE TABLE return_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    return_request_id UUID NOT NULL REFERENCES return_requests(id) ON DELETE CASCADE,
    order_item_id UUID NOT NULL REFERENCES order_items(id) ON DELETE RESTRICT,
    quantity INT NOT NULL DEFAULT 1,
    inspection_result VARCHAR(30), -- 'RESTOCKABLE', 'DAMAGED_SCRAP', 'WRONG_ITEM'
    inspection_notes TEXT,
    inspected_by_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    inspected_at TIMESTAMP WITH TIME ZONE
);

-- Exchange Requests
CREATE TABLE exchange_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    return_item_id UUID NOT NULL REFERENCES return_items(id) ON DELETE CASCADE,
    target_variant_id UUID NOT NULL REFERENCES product_variants(id) ON DELETE RESTRICT,
    replacement_order_id UUID REFERENCES orders(id) ON DELETE SET NULL,
    price_difference_minor_units BIGINT NOT NULL DEFAULT 0,
    status VARCHAR(30) NOT NULL DEFAULT 'PENDING' -- 'PENDING', 'APPROVED', 'FULFILLED', 'REJECTED'
);
```

### 2.9 Transactional Outbox & Tamper-Evident Audit Logging

```sql
-- Transactional Outbox Events
CREATE TABLE outbox_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    aggregate_type VARCHAR(50) NOT NULL, -- 'ORDER', 'PAYMENT', 'SHIPMENT', 'INVENTORY'
    aggregate_id VARCHAR(100) NOT NULL,
    event_type VARCHAR(100) NOT NULL,
    payload JSONB NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'PENDING', -- 'PENDING', 'PUBLISHED', 'FAILED'
    retry_count INT NOT NULL DEFAULT 0,
    error_message TEXT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    processed_at TIMESTAMP WITH TIME ZONE
);

CREATE INDEX idx_outbox_pending ON outbox_events(status, created_at) WHERE status = 'PENDING';

-- Tamper-Evident Operational Audit Trail
CREATE TABLE audit_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    actor_id UUID REFERENCES users(id) ON DELETE SET NULL,
    actor_type VARCHAR(20) NOT NULL, -- 'USER', 'SYSTEM', 'WEBHOOK'
    action VARCHAR(100) NOT NULL,     -- 'ORDER_CANCELLED', 'REFUND_APPROVED', 'PRICE_CHANGED'
    resource_type VARCHAR(50) NOT NULL,
    resource_id VARCHAR(100) NOT NULL,
    before_state JSONB,
    after_state JSONB,
    ip_address VARCHAR(45),
    user_agent TEXT,
    correlation_id VARCHAR(100) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_audit_resource ON audit_events(resource_type, resource_id);
CREATE INDEX idx_audit_correlation ON audit_events(correlation_id);
CREATE INDEX idx_audit_actor ON audit_events(actor_id);
```

### 2.10 Phase 3 IAM Extensions (Applied)

Migration `20261117151129_phase3_iam_rbac_sessions_tokens` adds the database-backed permission matrix and the session/token stores used by ADR-023 and ADR-024.

```sql
-- Permission catalog (26 entries seeded from @veyora/types Permission enum)
CREATE TABLE permissions (
    id VARCHAR(100) PRIMARY KEY, -- e.g. 'orders:read', 'mfa:manage'
    description TEXT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Role -> permission assignments (107 rows across 9 roles in the seed)
CREATE TABLE role_permissions (
    role_id VARCHAR(50) NOT NULL REFERENCES roles(id) ON DELETE CASCADE ON UPDATE CASCADE,
    permission_id VARCHAR(100) NOT NULL REFERENCES permissions(id) ON DELETE CASCADE ON UPDATE CASCADE,
    PRIMARY KEY (role_id, permission_id)
);

-- Refresh-token session chain (one row per issued token, hash only)
CREATE TABLE user_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    family_id UUID NOT NULL,                          -- root session id; shared by all rotations
    token_hash VARCHAR(64) NOT NULL,                  -- SHA-256 of the opaque 256-bit refresh token
    expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
    revoked_at TIMESTAMP WITH TIME ZONE,
    revoked_reason VARCHAR(50),                       -- ROTATED | LOGOUT | REUSE_DETECTED | PASSWORD_CHANGED | USER_REVOKED | EXPIRED
    replaced_by_id UUID,
    last_used_at TIMESTAMP WITH TIME ZONE,
    ip_address VARCHAR(45),
    user_agent TEXT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_sessions_token_hash UNIQUE (token_hash)
);

CREATE INDEX idx_sessions_user_created ON user_sessions(user_id, created_at);
CREATE INDEX idx_sessions_family ON user_sessions(family_id);

-- One-time email verification / password reset tokens (hashes only)
CREATE TABLE user_tokens (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    type VARCHAR(30) NOT NULL,                        -- EMAIL_VERIFICATION | PASSWORD_RESET
    token_hash VARCHAR(64) NOT NULL,
    expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
    consumed_at TIMESTAMP WITH TIME ZONE,
    invalidated_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_user_tokens_token_hash UNIQUE (token_hash)
);

CREATE INDEX idx_user_tokens_user_type ON user_tokens(user_id, type);
CREATE INDEX idx_user_tokens_type_expiry ON user_tokens(type, expires_at);

-- Append-only enforcement for the ledgers (ADR-027 / FR-021).
CREATE OR REPLACE FUNCTION veyora_forbid_ledger_mutation() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION '% on table % is not permitted: the table is append-only (ADR-027)', TG_OP, TG_TABLE_NAME
    USING ERRCODE = '55006';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_audit_events_append_only
  BEFORE UPDATE OR DELETE OR TRUNCATE ON audit_events
  FOR EACH STATEMENT EXECUTE FUNCTION veyora_forbid_ledger_mutation();

CREATE TRIGGER trg_stock_movements_append_only
  BEFORE UPDATE OR DELETE OR TRUNCATE ON stock_movements
  FOR EACH STATEMENT EXECUTE FUNCTION veyora_forbid_ledger_mutation();
```

Notes:

- `users.mfa_secret` stores an AES-256-GCM envelope (`v1:<iv>:<tag>:<ciphertext>`), never a plaintext TOTP secret (ADR-025). TOTP **pending** secrets live only in that column until activation; disabling MFA clears it.
- Rows in `user_sessions` are never deleted on rotation; the revocation fields form the audit chain. Expired/reused families are retained for investigation.
- `user_tokens` rows are marked consumed/invalidated rather than deleted so token replay attempts remain visible to audit.

### 2.11 Phase 4 Pricing & Staff Administration (Stage 2 Applied)

Migration `20261119111843_phase4_pricing_staff_admin` materializes the pricing tables from §2.2/§2.3
and adds the staff-invitation tables required by ADR-029. The catalogue tables from Phase 2 are
unchanged, and the seed remains user-less.

- `price_lists` stores one list per `(market_code, currency_code)` with a half-open validity window
  `[valid_from, valid_to)`.
- `price_list_items` stores `BIGINT` minor-unit prices with non-negative amount and
  `compare_at_amount_minor_units >= amount_minor_units` checks.
- `staff_invitations` stores normalized invitee emails and SHA-256 token hashes only; raw invitation
  tokens are never persisted.

```sql
CREATE TABLE staff_invitations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email VARCHAR(255) NOT NULL,
    token_hash VARCHAR(64) NOT NULL,
    invited_by_user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
    accepted_at TIMESTAMP WITH TIME ZONE,
    revoked_at TIMESTAMP WITH TIME ZONE,
    accepted_by_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    last_sent_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_staff_invitations_token_hash UNIQUE (token_hash),
    CONSTRAINT chk_staff_invitations_email_normalized CHECK (email = lower(btrim(email))),
    CONSTRAINT chk_staff_invitations_expiry CHECK (expires_at > created_at),
    CONSTRAINT chk_staff_invitations_terminal_state CHECK (accepted_at IS NULL OR revoked_at IS NULL),
    CONSTRAINT chk_staff_invitations_accepted_by CHECK (
        accepted_at IS NOT NULL OR accepted_by_user_id IS NULL
    )
);

CREATE INDEX idx_staff_invitations_email ON staff_invitations(email);
CREATE INDEX idx_staff_invitations_expires ON staff_invitations(expires_at);

-- Accepted/revoked rows remain for audit; only pending rows compete.
CREATE UNIQUE INDEX uq_staff_invitations_pending_email
    ON staff_invitations(email)
    WHERE accepted_at IS NULL AND revoked_at IS NULL;

CREATE TABLE staff_invitation_roles (
    invitation_id UUID NOT NULL REFERENCES staff_invitations(id) ON DELETE CASCADE,
    role_id VARCHAR(50) NOT NULL REFERENCES roles(id) ON DELETE RESTRICT,
    PRIMARY KEY (invitation_id, role_id)
);
```

Lifecycle rules enforced in the database:

- Only one pending invitation may exist per normalized email. An expired but unrevoked invitation
  still counts as pending and must be explicitly revoked before re-inviting the address.
- `accepted_at` and `revoked_at` are mutually exclusive; `accepted_by_user_id` requires an
  acceptance timestamp.
- Invitation role grants cascade only when the invitation itself is deleted; deleting a role is
  restricted while an invitation references it.

---

## 3. Database Indexes, Partitioning & Archiving Strategy

1. **High-Performance Query Indexes:**
   - Compound index on `inventory_balances (warehouse_id, variant_id)` with `CHECK (reserved_quantity <= on_hand_quantity)` prevents overselling and guarantees fast stock lookups.
   - GIN Index on `products.title_translations` supports high-speed bilingual PostgreSQL full-text search.
   - Filtered index on `outbox_events (status, created_at) WHERE status = 'PENDING'` ensures outbox polling does not scan historical events.
2. **Data Retention & Partitioning Roadmap:**
   - **`audit_events` & `outbox_events`:** Scheduled for PostgreSQL range partitioning by month (`created_at`) when the table exceeds 10 million rows.
   - **`payment_events`:** Retained for a minimum of 7 years in cold storage for statutory financial auditing; purged from operational database after 18 months via scheduled archiving cron.

---

## 4. Phase 2 Implementation Status (November 2026)

The canonical DDL in §2 remains the source of truth for the full platform. Phase 2 implements the
**foundation subgraph** in Prisma (ADR-017 conventions) as migration
`20261117151500_phase2_domain_foundation`:

| Cluster                                          | Tables implemented in Phase 2                                                                                                     | Deferred to                                                   |
| :----------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------ |
| IAM                                              | `users`, `roles`, `user_roles`, `customer_addresses`                                                                              | `permissions` matrix → Phase 3 (ADR-023, now applied)         |
| Markets & Localization                           | `countries`, `currencies`, `markets`                                                                                              | `price_lists`, `price_list_items` → Phase 4 (Stage 2 applied) |
| Catalog                                          | `brands` (ADR-018), `categories`, `size_charts`, `products`, `product_variants`, `product_images`, `product_attributes` (ADR-019) | —                                                             |
| Warehousing                                      | `warehouses`, `inventory_balances`, `stock_reservations`, `stock_movements`                                                       | Atomic reservation engine logic → Phase 7                     |
| System Operations                                | `audit_events`                                                                                                                    | `outbox_events` → Phase 7/8 (BullMQ, ADR-008)                 |
| Orders / Payments / Logistics / RMA / Promotions | —                                                                                                                                 | §2.5–2.8 & promotion clusters → Phases 5–9                    |

### 4.1 Phase 2 decisions applied on top of §2 DDL

1. **`brands` table added** replacing the free-text `products.brand` column (ADR-018).
2. **`countries` table added** as ISO 3166-1 alpha-2 reference data; `customer_addresses.country_code`
   and `warehouses.country_code` now carry foreign keys to it. `markets.code` **is** the country code
   (1:1) and intentionally has no separate FK.
3. **`product_images` / `product_attributes` added** per ADR-019.
4. **Status/enum columns remain `VARCHAR`** with canonical value sets in `@veyora/types` (ADR-022).
5. **Monetary columns remain BIGINT minor-unit integers** (ADR-021); they appear in later-phase
   tables (`price_list_items`, `orders`, ...).
6. **Database-level `CHECK` invariants** added via the migration's hand-tuned SQL section:
   non-negative stock, `reserved_quantity <= on_hand_quantity`, positive reservation quantities, and
   the bilingual GIN full-text index on `products`.
7. **`updatedAt` maintenance** is performed by Prisma Client (`@updatedAt`); no database triggers in
   Phase 2 (raw-SQL updates in later phases must set it explicitly or use Prisma).

### 4.2 Phase 3 Implementation Status (November 2026)

Phase 3 applies one additive migration, `20261117151129_phase3_iam_rbac_sessions_tokens`:

| Change              | Detail                                                                                                            |
| :------------------ | :---------------------------------------------------------------------------------------------------------------- |
| `permissions`       | 26-entry catalog seeded from `@veyora/types`; primary key is the permission string.                               |
| `role_permissions`  | 107 role-permission rows for 9 roles; DB-driven authorization (ADR-023).                                          |
| `user_sessions`     | Rotating refresh-token chain, SHA-256 token hashes only, `family_id` reuse containment (ADR-024).                 |
| `user_tokens`       | Single-use hashed verification/reset tokens with purpose, expiry, consumption and invalidation (ADR-024).         |
| Append-only ledgers | `veyora_forbid_ledger_mutation()` + statement triggers on `audit_events` and `stock_movements` (ADR-027, FR-021). |
| `users.mfa_secret`  | Existing column now holds AES-256-GCM envelopes (`v1:...`), never plaintext TOTP seeds (ADR-025).                 |

Seeded data is idempotent: re-running `prisma db seed` does not duplicate reference rows, roles, permissions or grants. No bootstrap administrator is seeded (ADR-029); the integration suite verifies both the fresh-database migration and seed idempotency.

### 4.3 Phase 4 Implementation Status (Stage 2, November 2026)

Stage 2 applies one additive migration, `20261119111843_phase4_pricing_staff_admin`:

| Change                               | Detail                                                                                                                                                  |
| :----------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `price_lists`                        | UUID primary key, market/currency foreign keys, unique `(market_code, currency_code)`, half-open validity-window check.                                 |
| `price_list_items`                   | UUID primary key, unique `(price_list_id, variant_id)`, `BIGINT` minor-unit amount, non-negative amount check, and `compare_at >= amount` check.        |
| `staff_invitations`                  | SHA-256 token hash unique, normalized-email check, expiry-after-creation check, accepted/revoked mutual exclusion, and acceptance-metadata consistency. |
| `staff_invitation_roles`             | Composite `(invitation_id, role_id)` primary key; invitation cascade, role restrict.                                                                    |
| `uq_staff_invitations_pending_email` | Partial unique index on `email` where `accepted_at IS NULL AND revoked_at IS NULL`; expired invitations stay pending until explicitly revoked.          |
| Existing Phase 2/3 objects           | No columns, indexes, constraints, triggers or seed rows are changed. Catalogue tables were already complete.                                            |

The Phase 4 schema integration suite verifies the fresh migration, table presence, exact check
constraints, BIGINT price round-tripping, uniqueness, validity windows, invitation lifecycle, email
normalization, and pending-email index behavior. API, frontend and bootstrap-CLI work remain in
later stages.
