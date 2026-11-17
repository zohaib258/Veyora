# Veyora Global Fashion E-Commerce Platform

## Software Requirements Specification (SRS) v1.2 — Consolidated Baseline

**Document Version:** 1.2 (Consolidated Architecture Baseline)  
**Status:** Approved by Owner / Ready for Phase 0 Review  
**Date:** November 2026  
**Primary Stack:** Next.js (App Router) + NestJS + PostgreSQL + Redis/BullMQ  
**Hosting Target:** Vercel (Web / Serverless Tier) + Managed PostgreSQL & Redis  
**Business Model:** Single-Vendor International Fashion Retailer (Pakistan Domestic Launch; UK, US, UAE, Saudi Arabia, Germany Post-Phase 1)

---

## 1. Document Control & Revision History

| Version       | Date       | Author / Role               | Changes / Notes                                                                                                                                                                                                                                                                                                                                                                            |
| :------------ | :--------- | :-------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **v1.0**      | 2026-10-15 | Architecture Team           | Initial draft for multi-market fashion e-commerce.                                                                                                                                                                                                                                                                                                                                         |
| **v1.1**      | 2026-10-28 | Product Operations          | Added variant-level inventory, size guides, and initial gateway reviews.                                                                                                                                                                                                                                                                                                                   |
| **v1.2**      | 2026-11-05 | Principal Architect         | Consolidated modular monolith baseline, single-vendor mandate, AI workflow rules.                                                                                                                                                                                                                                                                                                          |
| **v1.2-Rev1** | 2026-11-17 | Owner & Principal Architect | **Approved Decisions Incorporated:** Confirmed Vercel hosting; locked 6 mandatory Pakistani Phase 1 payment methods (Safepay, JazzCash, Easypaisa, NayaPay, Bank Transfer, COD with SMS OTP); confirmed Lahore Central Warehouse (`LHR-WH-01`); confirmed hybrid logistics (Lahore Own Fleet + TCS/Leopards/Trax); confirmed DAP international incoterms under Pakistani corporate entity. |

---

## 2. Executive Summary & Vision

Veyora is an enterprise-grade, single-vendor fashion e-commerce platform dedicated to offering contemporary apparel for **Men, Women, and Children**. The platform begins with a robust domestic rollout in **Pakistan** before expanding to international customer bases in the **United Kingdom**, **United States**, **United Arab Emirates**, **Saudi Arabia**, and **Germany**.

To balance rapid market entry with long-term maintainability, the system is engineered as a **Modular Monolith** within a TypeScript monorepo (`apps/web`, `apps/api`, `packages/contracts`, `packages/types`). The storefront is powered by **Next.js (App Router)** hosted on **Vercel**, backed by a **NestJS** REST API, **PostgreSQL** relational persistence, and **Redis/BullMQ** for transactional background job processing.

---

## 3. Confirmed Business Decisions & Operational Baseline

```mermaid
mindmap
  root((Veyora Baseline))
    Brand & Model
      Brand: Veyora (Configurable, unhardcoded)
      Single-Vendor (No marketplace commissions)
      Audience: Men, Women, Children
    Markets & Rollout
      Phase 1: Pakistan (PKR)
      Post-Phase 1: UK, US, UAE, Saudi Arabia, Germany
      Entity: Pakistan Business Entity Baseline
      Customs: DAP (Delivered at Place)
    Payment Rails (Phase 1 Locked)
      Safepay (Cards / Checkout)
      JazzCash (Wallet / OTC)
      Easypaisa (Wallet / OTC)
      NayaPay (Arc Direct / Raast)
      Bank Transfer (Manual Slip Review)
      COD (Mandatory SMS OTP)
    Logistics & Warehousing
      Hub: Lahore Central Warehouse (LHR-WH-01)
      Fleet: Lahore Own Delivery Fleet
      Couriers: TCS, Leopards, Trax (Nationwide)
    Infrastructure
      Web: Vercel (Next.js App Router)
      API: NestJS Modular Monolith
      Database: Managed PostgreSQL (Prisma ORM)
      Queue: Redis + BullMQ (Transactional Outbox)
```

1. **Brand Identity:** Veyora. All branding copy, logos, and market settings are database/configuration-driven; no hardcoding in business logic.
2. **Business Model:** Single-vendor fashion retail. Marketplace capabilities (multi-vendor onboarding, commissions, vendor payouts) are strictly out of scope.
3. **Core Target Markets:**
   - **Stage 1 (Domestic):** Pakistan (`PK`). Primary currency: PKR.
   - **Stage 2 (Pilots):** United Kingdom (`GB` / GBP) and/or United Arab Emirates (`AE` / AED).
   - **Stage 3 (Expansion):** United States (`US` / USD) and Germany (`DE` / EUR).
   - **Stage 4 (Expansion):** Saudi Arabia (`SA` / SAR) with full Arabic RTL readiness.
4. **Hosting Platform:** **Vercel** for the web tier and storefront, integrated with managed cloud PostgreSQL (e.g. Neon, Supabase, or AWS RDS) and managed Redis (Upstash or Redis Cloud).
5. **Phase 1 Payment Mandate:** All six approved Pakistani payment methods are mandatory: Safepay, JazzCash, Easypaisa, NayaPay, Bank Transfer, and SMS OTP-verified COD.
6. **Warehouse Baseline:** Central fulfillment center located in **Lahore, Pakistan** (`LHR-WH-01`), backed by a multi-warehouse data model.
7. **Logistics Baseline:** Hybrid delivery comprising Veyora's own delivery fleet in Lahore and commercial courier integrations (TCS, Leopards, Trax) nationwide.
8. **International Legal Entity & Customs:** Pakistani corporate entity baseline. International orders ship under **DAP (Delivered at Place)** incoterms with customer-facing customs notices.

---

## 4. User Roles & Permission Matrix

The system enforces strict server-side Role-Based Access Control (RBAC) across 10 distinct system actors:

| Role ID    | Role Name             | Classification | Core Responsibilities & Scope                                                                   |
| :--------- | :-------------------- | :------------- | :---------------------------------------------------------------------------------------------- |
| **ROL-01** | **Guest**             | External       | Public browsing, search, view size charts, add to cart, guest checkout with OTP.                |
| **ROL-02** | **Customer**          | External       | Profile management, multiple shipping addresses, order history, wishlist, RMA initiation.       |
| **ROL-03** | **Super Admin**       | Internal Staff | Global system configuration, market enablement, staff RBAC assignment, audit oversight.         |
| **ROL-04** | **Store Admin**       | Internal Staff | Storewide operational dashboards, announcements, operational policy configuration.              |
| **ROL-05** | **Catalog Manager**   | Internal Staff | Products, variants, SKUs, categories, size charts, collections, media asset management.         |
| **ROL-06** | **Inventory Manager** | Internal Staff | Warehouse stock balances, manual adjustments, stock take/cycle counts, inbound receipts.        |
| **ROL-07** | **Order Manager**     | Internal Staff | Order fulfillment pipeline: pick/pack/ship transitions, hold/cancellation, split shipments.     |
| **ROL-08** | **Finance Manager**   | Internal Staff | Bank transfer slip approval, refund approvals, gateway fee & courier remittance reconciliation. |
| **ROL-09** | **Support Agent**     | Internal Staff | Customer inquiry resolution, order tracking lookup, RMA initiation on customer behalf.          |
| **ROL-10** | **Delivery Manager**  | Internal Staff | Lahore own-fleet zone setup, rider dispatch assignments, delivery exceptions, POD validation.   |

---

## 5. Functional Requirements Catalog

```mermaid
graph LR
    subgraph CoreFRModules ["Core Functional Modules (FR-001 to FR-022)"]
        FR_Mkt["FR-001: Markets & Config"]
        FR_IAM["FR-002: IAM & RBAC"]
        FR_Cat["FR-003: Catalog & Content"]
        FR_Var["FR-004: Variant & SKU Engine"]
        FR_Siz["FR-005: Sizing Guides"]
        FR_Prc["FR-006: Pricing & Multi-Currency"]
        FR_Dsc["FR-007: Product Discovery"]
        FR_Crt["FR-008: Cart & Wishlist"]
        FR_Chk["FR-009: Checkout Engine"]
        FR_Ord["FR-010: Order Management"]
        FR_Pay["FR-011: Payment Gateway Hub"]
        FR_Alt["FR-012: COD & Bank Transfer"]
        FR_Inv["FR-013: Inventory Ledger"]
        FR_Shp["FR-014: Logistics & Couriers"]
        FR_Ret["FR-015: Returns & Exchanges"]
        FR_Prm["FR-016: Promotions & Coupons"]
        FR_Rev["FR-017: Reviews & Ratings"]
        FR_Not["FR-018: Notifications"]
        FR_Adm["FR-019: Store Admin Operations"]
        FR_Rep["FR-020: Reporting & Analytics"]
        FR_Aud["FR-021: Audit Trail"]
        FR_Loc["FR-022: Localization & RTL"]
    end
```

### Detailed Requirements Specification

#### FR-001: Market Configuration & Localization

- **Description:** Maintain country-specific operational rules for Pakistan, UK, US, UAE, Saudi Arabia, and Germany.
- **Capabilities:** Configure currency, default locale, time zone, address validation formats, available payment/shipping methods, and legal policy versions per market.
- **Acceptance Criteria:**
  1. Market enablement is independent of database seed; toggling market status must take effect immediately on storefront routing.
  2. Inactive markets must disallow checkout while displaying a localized "Coming Soon" notification.

#### FR-002: Identity, Access & Session Management

- **Description:** Secure registration, authentication, session lifecycle, and RBAC for customers and internal staff.
- **Capabilities:** Email/password authentication with Argon2id hashing, dual-token JWT (short-lived access + rotating HTTP-only refresh cookies), secure password reset workflows, and mandatory TOTP-based Multi-Factor Authentication (MFA) for administrative staff.
- **Acceptance Criteria:**
  1. Staff members with `Super Admin`, `Store Admin`, or `Finance Manager` roles cannot access dashboard endpoints without verified MFA.
  2. Rate limiting must trigger a temporary account lockout after 5 consecutive failed login attempts within 15 minutes.

#### FR-003: Fashion Catalogue & Product Information Management (PIM)

- **Description:** Comprehensive product catalog management tailored for fashion apparel.
- **Capabilities:** Manage products with title, slug, description, category hierarchy, audience (Men, Women, Kids, Unisex), season, collection, fabric composition, fit type, care instructions, image galleries, and SEO metadata.
- **Acceptance Criteria:**
  1. Base products act as display containers and must not hold inventory quantities directly.
  2. Deleting a product must soft-delete (`archived_at`) to preserve historical order integrity.

#### FR-004: Product Variant & SKU Management

- **Description:** Each sellable combination of Size, Color, and Fit must have an explicit variant identity.
- **Capabilities:** Unique alphanumeric SKU generation, barcode assignment, weight/dimensions, color hex codes, and individual variant activation status.
- **Acceptance Criteria:**
  1. The system must enforce a global database `UNIQUE` constraint on the `sku` column.
  2. Disabling a variant must instantly remove it from checkout eligibility while maintaining historical order line linkages.

#### FR-005: Sizing Charts & Fit Guidance

- **Description:** Provide comprehensive sizing guidance to minimize size-related returns.
- **Capabilities:** Global category charts, product-specific dimension matrices, measurement unit toggling (Centimeters / Inches), and fit indicators (Slim, Regular, Oversized).
- **Acceptance Criteria:**
  1. Size charts must render seamlessly on mobile devices with touch-friendly dimension tables.
  2. If a product lacks an explicit chart, it must automatically inherit the parent category's chart.

#### FR-006: Pricing Engine & Multi-Currency Handling

- **Description:** Precise, currency-safe monetary calculations supporting localized market price lists.
- **Capabilities:** Market price lists take precedence over dynamic FX conversion. All monetary amounts stored as signed 64-bit integers (`BIGINT`) representing minor currency units (e.g. Paisas, Cents, Halalas). Decouple customer presentment currency, payment transaction currency, and settlement currency.
- **Acceptance Criteria:**
  1. Zero binary floating point math allowed anywhere in pricing calculation code paths.
  2. Confirmed orders must snapshot line prices, discount allocations, taxes, and shipping fees permanently.

#### FR-007: Product Discovery, Search & Filtering

- **Description:** High-performance catalog browsing and search.
- **Capabilities:** PostgreSQL Full-Text Search (FTS) with trigram matching, faceted filtering (size, color, fit, price range, audience, collection), multi-attribute sorting, and cursor-based pagination.
- **Acceptance Criteria:**
  1. Search results under 10,000 SKUs must return in p95 < 150ms.
  2. Filters must update dynamically based on remaining available variant stock.

#### FR-008: Cart & Wishlist Management

- **Description:** Persistent shopping carts and customer wishlists.
- **Capabilities:** Guest carts tracked via signed cookies; authenticated customer carts persisted in database; intelligent cart merging on login with stock conflict resolution.
- **Acceptance Criteria:**
  1. Upon login, guest cart items merge with existing customer cart items; if total quantity exceeds stock, cart adjusts to maximum available stock and notifies the customer.
  2. Items added to cart do not decrement inventory until checkout reservation begins.

#### FR-009: Checkout Validation & Price Freeze Engine

- **Description:** Multi-step atomic checkout pipeline.
- **Capabilities:** Pre-flight address validation, market product eligibility check, atomic 15-minute stock reservation, price freeze, promotion validation, and localized tax/shipping fee calculation.
- **Acceptance Criteria:**
  1. Checkout must automatically release stock reservations and invalidate the price freeze if payment is not initiated within 15 minutes.
  2. Out-of-stock items encountered during checkout transition must block order placement with clear user messaging.

#### FR-010: Order Management System (OMS) & Commercial Snapshots

- **Description:** End-to-end order lifecycle management with immutable audit logs.
- **Capabilities:** Explicit state machine transitions (`PENDING`, `PAYMENT_PENDING`, `CONFIRMED`, `PROCESSING`, `SHIPPED`, `DELIVERED`, `CANCELLED`, `RETURNED`). Complete commercial snapshotting of order lines, customer details, and shipping address.
- **Acceptance Criteria:**
  1. Once an order enters `CONFIRMED`, commercial details cannot be modified; any correction requires a formal cancellation or refund transaction.
  2. Every state change writes an immutable entry into `order_status_history` with actor ID and timestamp.

#### FR-011: Payment Gateway Adapter Hub

- **Description:** Provider-neutral payment interface isolating core order flows from gateway intricacies.
- **Capabilities:** Unified `IPaymentProvider` contract. Supports payment initiation, signed server-to-server webhook ingestion, replay attack protection via deduplication tables, status polling, and programmatic refund issuance.
- **Acceptance Criteria:**
  1. Order payment status must never be confirmed based solely on browser redirects or client-side responses.
  2. Webhooks must verify cryptographic signatures (e.g. HMAC-SHA256) and timestamp freshness within 5 minutes drift.

#### FR-012: Alternative & Offline Payments (COD & Bank Transfer)

- **Description:** Domestic Pakistani payment rails required for Phase 1.
- **Capabilities:**
  - **Cash on Delivery (COD):** Mandatory SMS OTP verification before order placement, configurable order value ceiling (25,000 PKR default), courier cash collection tracking, and customer refusal blacklisting.
  - **Bank Transfer (IBFT):** Generates unique order reference, displays corporate bank details, accepts payment slip/receipt upload, holds stock for 24 hours, and requires Finance Manager manual sign-off before fulfillment.
- **Acceptance Criteria:**
  1. Unverified COD orders cannot transition to `CONFIRMED`.
  2. Bank transfer orders must auto-cancel and release stock if proof is not uploaded within 24 hours.

#### FR-013: Multi-Warehouse Inventory Ledger & Concurrency

- **Description:** Variant-level stock balances and audit movements across warehouses.
- **Capabilities:** Phase 1 operates from Lahore Central Warehouse (`LHR-WH-01`). Multi-warehouse schema tracking `on_hand_quantity` and `reserved_quantity`. Atomic reservation via row-level locks (`SELECT ... FOR UPDATE`) or atomic SQL conditional updates. Immutable stock movement ledger (Receipts, Allocations, Returns, Adjustments).
- **Acceptance Criteria:**
  1. Concurrency test under 100 simultaneous checkouts for a single remaining item must result in exactly 1 successful reservation and 99 clean out-of-stock rejections.
  2. Negative inventory balances are strictly prohibited via database check constraints (`on_hand_quantity >= reserved_quantity`).

#### FR-014: Domestic & Cross-Border Logistics

- **Description:** Hybrid fulfillment model supporting own delivery and commercial couriers.
- **Capabilities:**
  - **Lahore Own Fleet:** Configurable delivery zones, rider assignments, mobile delivery status updates, digital Proof of Delivery (POD: signature/photo), and daily cash remittance tracking.
  - **Commercial Couriers:** Provider-neutral `ICourierProvider` adapter supporting **TCS**, **Leopards**, and **Trax** for booking, tracking webhooks, label printing, and COD settlement.
- **Acceptance Criteria:**
  1. Orders destined for Lahore configured zones must route to own fleet dispatch by default, with manual fallback to commercial couriers.
  2. Tracking updates from courier webhooks must reflect in customer order tracking in real-time.

#### FR-015: Returns, Exchanges & Reverse Logistics (RMA)

- **Description:** Structured returns and exchange management for fashion apparel.
- **Capabilities:** Customer return request within market policy window (e.g., 7 days domestic), return reasons, pickup scheduling, warehouse physical inspection grading (`RESTOCKABLE`, `DAMAGED_SCRAP`, `WRONG_ITEM`), size/color exchange generation, and refund release.
- **Acceptance Criteria:**
  1. Approved exchanges automatically generate a child replacement order linked to the original return item.
  2. Restocking an item automatically increments warehouse `on_hand_quantity` and creates an audit `StockMovement`.

#### FR-016: Promotions, Discounts & Coupon Engine

- **Description:** Flexible promotion engine with strict abuse prevention.
- **Capabilities:** Percentage discounts, fixed amount off, free shipping, buy-X-get-Y. Market-specific scheduling, minimum spend criteria, customer usage limits, and single-use coupon protection.
- **Acceptance Criteria:**
  1. Single-use coupons must increment usage atomically inside the checkout transaction to prevent multi-tab race condition abuse.
  2. Coupons cannot stack unless explicitly configured with `allow_stacking = true`.

#### FR-017: Customer Reviews & Social Proof

- **Description:** Verified customer feedback and rating aggregation.
- **Capabilities:** 1 to 5 star ratings, review title, review body, and verified buyer badge. Back-office moderation queue before public display.
- **Acceptance Criteria:**
  1. Reviews can only be submitted by registered customers whose order containing the specific product is in `DELIVERED` status.
  2. Published reviews recalculate product aggregate rating asynchronously via outbox events.

#### FR-018: Transactional Notifications

- **Description:** Multi-channel notifications for critical order milestones.
- **Capabilities:** Asynchronous transactional email and SMS dispatch (Order Placed, Payment Received, Dispatched, Out for Delivery, Delivered, Refund Processed) using BullMQ background workers with retry policies and Dead-Letter Queues (DLQ).
- **Acceptance Criteria:**
  1. Notification failure must not block or rollback core database transactions.
  2. All emails and SMS messages must support localized templates based on order market and language.

#### FR-019: Back-Office Administration

- **Description:** Centralized operational portal for internal staff.
- **Capabilities:** Role-filtered management interfaces for Catalog, Warehousing, Orders, Payments, Finance, Support, and Fleet Management.
- **Acceptance Criteria:**
  1. Operational actions must adhere to least-privilege RBAC.
  2. UI must provide breadcrumbs, bulk order actions, CSV exports, and search across operational records.

#### FR-020: Operational & Financial Reporting

- **Description:** Real-time and scheduled business intelligence reports.
- **Capabilities:** Gross/net sales by market and currency, inventory valuation and turnover, return rate by SKU and reason code, gateway fee breakdown, and courier delivery success rates.
- **Acceptance Criteria:**
  1. Heavy reporting queries must execute with non-locking read semantics (`READ COMMITTED` or read-replicas) to avoid impacting checkout transactions.

#### FR-021: Tamper-Evident Audit Logging

- **Description:** Comprehensive tracking of security-critical and financial events.
- **Capabilities:** Immutable audit table recording `actor_id`, `actor_type`, `action`, `resource_type`, `resource_id`, `before_state`, `after_state`, `ip_address`, `user_agent`, and `correlation_id`.
- **Acceptance Criteria:**
  1. Application database credentials must not have `DELETE` or `UPDATE` permissions on the `audit_events` table.
  2. All manual bank slip approvals and admin refunds must log an audit entry.

#### FR-022: Multi-Language & RTL Localization

- **Description:** Localized storefront presentation supporting Urdu and Arabic scripts.
- **Capabilities:** English baseline, Urdu with Right-to-Left (RTL) layout, and Arabic RTL readiness. Dynamic direction switching (`dir="rtl"`), localized numeric/date formatting, and bilingual catalog attributes.
- **Acceptance Criteria:**
  1. Switching to Urdu or Arabic must mirror storefront navigation, cards, and input fields without visual degradation or layout clipping.
  2. Product titles, descriptions, and category names must store localized translations in database JSONB fields.

---

## 6. Non-Functional Requirements (NFR)

```mermaid
mindmap
  root((Veyora NFRs))
    Security & Privacy
      OWASP Top 10 Defenses
      Argon2id Password Hashing
      Mandatory Staff TOTP MFA
      Zero Cardholder Data (PCI SAQ A)
      Signed Webhook Deduplication
      Data Privacy (GDPR / PDPL / PECA)
    Performance & Latency
      p95 < 150ms Browsing & Catalog
      p95 < 250ms Cart & Checkout
      Vercel Edge CDN Asset Delivery
      PostgreSQL Connection Pooling
    Reliability & Consistency
      Zero Overselling Concurrency
      Transactional Outbox Event Model
      Minor-Unit BIGINT Money Model
      Automated Database Backups (PITR)
    Accessibility & Quality
      WCAG 2.2 Level AA
      Strict TypeScript Monorepo
      100% Requirements Traceability
      Automated CI Lint, Test, Build
```

### Detailed NFR Matrix

| Category            | Identifier     | Metric / Standard              | Verification & Acceptance Method                                                                       |
| :------------------ | :------------- | :----------------------------- | :----------------------------------------------------------------------------------------------------- |
| **Security**        | **NFR-SEC-01** | Zero Card Data (PCI-DSS SAQ A) | No PAN/CVV stored or transmitted through Veyora servers; verified by architecture audit.               |
| **Security**        | **NFR-SEC-02** | Password Security              | Argon2id hashing with minimum 19MB memory cost, 2 iterations, 1 parallelism thread.                    |
| **Security**        | **NFR-SEC-03** | Webhook Cryptography           | All inbound webhooks must validate HMAC-SHA256 signatures and timestamp freshness (< 5 mins).          |
| **Security**        | **NFR-SEC-04** | Administrative MFA             | TOTP-based 2FA mandatory for all internal staff roles before granting dashboard access.                |
| **Performance**     | **NFR-PRF-01** | Storefront Page Latency        | Server-side rendered (SSR) catalog pages p95 latency < 150ms under 500 concurrent users.               |
| **Performance**     | **NFR-PRF-02** | Checkout Latency               | Checkout validation and reservation pipeline p95 latency < 250ms.                                      |
| **Performance**     | **NFR-PRF-03** | Media Delivery                 | Images optimized via Vercel / Cloudflare CDN in WebP/AVIF formats; average payload < 100KB.            |
| **Reliability**     | **NFR-REL-01** | Inventory Correctness          | Strict zero-overselling guarantee; validated by concurrent load tests on limited stock.                |
| **Reliability**     | **NFR-REL-02** | Financial Precision            | All monetary calculations use 64-bit integer minor units (`BIGINT`); binary float strictly prohibited. |
| **Reliability**     | **NFR-REL-03** | Eventual Consistency           | Asynchronous domain events dispatched via Transactional Outbox Pattern to eliminate lost messages.     |
| **Availability**    | **NFR-AVL-01** | System Uptime                  | 99.9% uptime target for web storefront and core REST API, excluding scheduled maintenance.             |
| **Availability**    | **NFR-AVL-02** | Recovery Objectives            | Target Recovery Point Objective (RPO) < 5 minutes; Recovery Time Objective (RTO) < 60 minutes.         |
| **Compliance**      | **NFR-CMP-01** | Data Privacy                   | Architecture designed for GDPR (UK/EU), PDPL (Saudi Arabia), and PECA (Pakistan) compliance.           |
| **Accessibility**   | **NFR-ACC-01** | Frontend Usability             | Conformance to WCAG 2.2 Level AA guidelines across all customer-facing storefront views.               |
| **Maintainability** | **NFR-MNT-01** | Codebase Strictness            | 100% TypeScript strict mode enabled across monorepo; zero implicit `any`; automated CI validation.     |

---

## 7. Assumptions, External Dependencies & Operational Gates

### Confirmed Architectural Assumptions

1. **Monorepo Structure:** The codebase is managed as a TypeScript monorepo with workspaces:
   - `apps/web`: Next.js storefront and administrative portal.
   - `apps/api`: NestJS modular monolith REST API.
   - `packages/contracts`: Shared DTOs, API interfaces, and Zod/class-validator schemas.
   - `packages/types`: Shared domain types, enums, and utility types.
2. **PostgreSQL as Primary Engine:** Relational schema managed via Prisma ORM migrations, utilizing explicit constraints, foreign keys, and indexes.

### External Integration Dependencies (Phase 1 Domestic)

- **Payment Gateways:** Safepay, JazzCash, Easypaisa, NayaPay Arc merchant production accounts.
- **SMS Gateway:** Local Pakistani SMS provider (e.g. TeleStax, Brandverse, or Twilio) for COD OTP verification.
- **Commercial Couriers:** TCS Web APIs, Leopards Express API, Trax Logistics API.
- **Transactional Email:** SMTPS / SendGrid / Postmark for transactional order notifications.

### Formal Release Gates (Stage 1 Exit Criteria)

- [ ] All 22 Functional Requirements implemented and verified with automated test suites.
- [ ] Concurrency testing validates zero stock overselling under peak simulated checkout bursts.
- [ ] All 6 Pakistani payment methods verified in sandbox environments with automated end-to-end webhook flows.
- [ ] SMS OTP delivery confirmed under 10-second delivery SLA across all major Pakistani cellular carriers (Jazz, Zong, Telenor, Ufone).
- [ ] Backup restore drill executed on managed PostgreSQL instance with verifiable RTO/RPO metrics.
