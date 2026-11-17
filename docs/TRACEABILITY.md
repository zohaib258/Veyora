# Veyora Requirements Traceability Matrix (RTM)

**Document Version:** 1.2 (Traceability Baseline)  
**Status:** Approved by Owner / Phase 0 Baseline  
**Scope:** 100% Mapping of Functional (FR-001 to FR-022) & Non-Functional Requirements  
**Date:** November 2026

---

## 1. Functional Requirements Traceability Matrix

|   Req ID   | Requirement Summary                   | Architecture Module  | Primary Database Tables                                | Primary API Endpoints         | Target Phase | Verification & Test Coverage                                          |
| :--------: | :------------------------------------ | :------------------- | :----------------------------------------------------- | :---------------------------- | :----------: | :-------------------------------------------------------------------- |
| **FR-001** | Market Configuration & Localization   | `CoreModule`         | `markets`, `currencies`                                | `/api/v1/markets`             |   Phase 2    | Unit tests on market toggle; integration test on currency defaults.   |
| **FR-002** | Identity, Access & Session Management | `IamModule`          | `users`, `roles`, `user_roles`                         | `/api/v1/auth/*`              |   Phase 3    | Argon2id hash tests, JWT refresh rotation tests, TOTP MFA tests.      |
| **FR-003** | Fashion Catalogue & PIM               | `CatalogModule`      | `products`, `categories`                               | `/api/v1/catalog/products`    |   Phase 4    | Soft-delete tests, localized JSONB translation fallback tests.        |
| **FR-004** | Variant & SKU Management              | `CatalogModule`      | `product_variants`                                     | `/api/v1/catalog/variants`    |   Phase 4    | Unique SKU constraint tests, variant status filter tests.             |
| **FR-005** | Sizing Charts & Fit Guidance          | `CatalogModule`      | `size_charts`                                          | `/api/v1/catalog/size-charts` |   Phase 4    | Sizing inheritance tests (category fallback).                         |
| **FR-006** | Pricing Engine & Multi-Currency       | `PricingModule`      | `price_lists`, `price_list_items`                      | `/api/v1/pricing/*`           |   Phase 4    | Minor unit `BIGINT` math tests, market price override tests.          |
| **FR-007** | Product Discovery & Search            | `CatalogModule`      | `products`, `categories`                               | `/api/v1/catalog/search`      |   Phase 5    | PostgreSQL FTS tests, faceted filtering query latency tests.          |
| **FR-008** | Cart & Wishlist Management            | `CartModule`         | `carts`, `cart_items`                                  | `/api/v1/cart/*`              |   Phase 6    | Guest cart cookie tests, login cart merge stock conflict tests.       |
| **FR-009** | Checkout Engine & Price Freeze        | `CheckoutModule`     | `stock_reservations`                                   | `/api/v1/checkout/*`          |   Phase 7    | 15-minute reservation TTL expiration tests.                           |
| **FR-010** | Order Management (OMS) & Snapshots    | `OrderModule`        | `orders`, `order_items`, `order_status_history`        | `/api/v1/orders/*`            |   Phase 7    | Commercial snapshot immutability tests, status state machine tests.   |
| **FR-011** | Payment Adapter Hub                   | `PaymentModule`      | `payment_attempts`, `payment_events`                   | `/api/v1/payments/*`          |   Phase 8    | HMAC webhook verification tests, event deduplication tests.           |
| **FR-012** | Pakistani Payments (6 Rails)          | `PaymentModule`      | `bank_transfer_proofs`, `cod_verifications`            | `/api/v1/payments/*`          |   Phase 8    | E2E sandbox tests for Safepay, JazzCash, Easypaisa, NayaPay, BT, COD. |
| **FR-013** | Inventory Ledger & Concurrency        | `InventoryModule`    | `inventory_balances`, `stock_movements`, `warehouses`  | `/api/v1/inventory/*`         |   Phase 7    | Concurrent load test on 1 item with 100 threads (zero oversell).      |
| **FR-014** | Domestic Logistics (Fleet + Courier)  | `ShippingModule`     | `shipments`, `delivery_zones`, `delivery_assignments`  | `/api/v1/logistics/*`         |   Phase 9    | Own-fleet dispatch tests, TCS/Leopards/Trax adapter mock tests.       |
| **FR-015** | Returns & Reverse Logistics (RMA)     | `ReturnsModule`      | `return_requests`, `return_items`, `exchange_requests` | `/api/v1/returns/*`           |   Phase 9    | Restock grading tests, automated exchange child order tests.          |
| **FR-016** | Promotions & Coupons Engine           | `PromotionModule`    | `promotions`, `coupons`                                | `/api/v1/promotions/*`        |   Phase 6    | Single-use coupon concurrency tests, coupon stacking tests.           |
| **FR-017** | Reviews & Ratings                     | `ReviewModule`       | `product_reviews`                                      | `/api/v1/reviews/*`           |   Phase 5    | Verified buyer gate tests (must be in `DELIVERED` status).            |
| **FR-018** | Transactional Notifications           | `NotificationModule` | `outbox_events`                                        | Background Workers            |   Phase 7    | Outbox event delivery tests, BullMQ retry and DLQ tests.              |
| **FR-019** | Back-Office Administration            | `AdminModule`        | All system tables                                      | `/api/v1/admin/*`             |  Phase 3-9   | Least-privilege RBAC role authorization barrier tests.                |
| **FR-020** | Operational Reporting                 | `ReportingModule`    | Analytical read views                                  | `/api/v1/reports/*`           |   Phase 9    | Aggregation query performance tests on read replicas.                 |
| **FR-021** | Tamper-Evident Audit Logging          | `AuditModule`        | `audit_events`                                         | Read-only admin view          |   Phase 3    | Immutable append-only tests (ensure DB user cannot update/delete).    |
| **FR-022** | Localization & Bidirectional RTL      | `WebStorefront`      | `JSONB` translations                                   | Next.js Frontend              |   Phase 5    | Urdu/Arabic RTL visual tests, font rendering, direction toggling.     |

---

## 2. Non-Functional Requirements Traceability Matrix

|     NFR ID     | Requirement Category        | Architecture Strategy & Control                         | Verification Mechanism                                       | Target Phase |
| :------------: | :-------------------------- | :------------------------------------------------------ | :----------------------------------------------------------- | :----------: |
| **NFR-SEC-01** | Zero Card Data (PCI SAQ A)  | Tokenization and hosted checkout via Safepay / NayaPay. | Architecture code review & payload inspection.               |   Phase 8    |
| **NFR-SEC-02** | Password Security           | Argon2id hashing with minimum 19MB memory cost.         | Unit test on password hashing and verification.              |   Phase 3    |
| **NFR-SEC-03** | Webhook Cryptography        | HMAC-SHA256 signature and timestamp validation.         | Integration tests simulating valid & tampered signatures.    |   Phase 8    |
| **NFR-SEC-04** | Administrative MFA          | TOTP two-factor authentication on all staff roles.      | Integration test verifying 403 on staff routes without 2FA.  |   Phase 3    |
| **NFR-PRF-01** | Storefront Latency          | Next.js SSR / ISR with Vercel Global Edge CDN caching.  | Lighthouse CI & k6 synthetic load tests (p95 < 150ms).       |   Phase 5    |
| **NFR-PRF-02** | Checkout Latency            | Atomic SQL conditional updates and connection pooling.  | k6 load test on `/api/v1/checkout/reserve` (p95 < 250ms).    |   Phase 7    |
| **NFR-REL-01** | Zero Overselling Guarantee  | Row-level locks and non-negative database constraints.  | High-concurrency automated test suite (100 parallel buyers). |   Phase 7    |
| **NFR-REL-02** | Financial Minor Unit Math   | 64-bit integer (`BIGINT`) storage for all amounts.      | Mathematical precision unit tests across currencies.         |   Phase 4    |
| **NFR-REL-03** | Eventual Consistency        | Transactional Outbox Pattern with BullMQ workers.       | Integration test verifying message delivery after commit.    |   Phase 7    |
| **NFR-AVL-01** | High Availability           | Vercel serverless edge + Managed PostgreSQL HA.         | Disaster recovery drill and health check endpoints.          |   Phase 10   |
| **NFR-ACC-01** | Accessibility (WCAG 2.2 AA) | Semantic HTML, high contrast, screen reader labels.     | Automated Axe / Pa11y accessibility testing in CI.           |   Phase 5    |
| **NFR-MNT-01** | Strict Type Safety          | Monorepo TypeScript strict mode, shared contracts.      | GitHub Actions CI `pnpm typecheck` enforcement.              |   Phase 1    |
