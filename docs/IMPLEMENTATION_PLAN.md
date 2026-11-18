# Veyora Phased Implementation & Engineering Roadmap

**Document Version:** 1.2 (Implementation Baseline)  
**Methodology:** Phased Vertical Slices with Strict Quality Exit Gates  
**Status:** Phase 0 Approved / Pre-Implementation  
**Date:** November 2026

---

## 1. Master Phase Sequencing & Dependency Graph

```mermaid
graph TD
    P0["Phase 0: Architecture & Contracts (APPROVED)"] --> P1["Phase 1: Monorepo Foundation & Tooling"]
    P1 --> P2["Phase 2: Database Schema & Prisma Migrations"]
    P2 --> P3["Phase 3: Identity & Access Management (IAM)"]
    P3 --> P4["Phase 4: Fashion Catalog & Multi-Market Pricing"]
    P4 --> P5["Phase 5: Storefront & Product Discovery"]
    P5 --> P6["Phase 6: Cart Engine & Promotions"]
    P6 --> P7["Phase 7: Inventory Ledger & Atomic Checkout"]
    P7 --> P8["Phase 8: Pakistani Payment Adapters (Mandatory 6 Rails)"]
    P8 --> P9["Phase 9: Domestic Logistics & Reverse Logistics (RMA)"]
    P9 --> P10["Phase 10: Hardening, Security Pentest & Stage 1 Launch"]

    classDef active fill:#e1f5fe,stroke:#0288d1,stroke-width:2px;
    classDef locked fill:#f1f8e9,stroke:#388e3c,stroke-width:2px;
    class P0 active;
    class P1,P2,P3,P4,P5,P6,P7,P8,P9,P10 locked;
```

---

## 2. Detailed Phase Breakdown & Exit Criteria

### Phase 0: Architecture & Requirements Baseline

- **Scope:** System architecture, database DDL, API contracts, threat modeling, payment provider specifications, and traceability.
- **Deliverables:** `SRS.md`, `ARCHITECTURE.md`, `ADR.md`, `DATABASE.md`, `ERD.md`, `API.md`, `SECURITY.md`, `PAYMENTS.md`, `INVENTORY.md`, `INTERNATIONALIZATION.md`, `SHIPPING_RETURNS.md`, `DEPLOYMENT.md`, `IMPLEMENTATION_PLAN.md`, `TRACEABILITY.md`.
- **Exit Gate:** 100% documentation completion and formal explicit approval from repository owner.

---

### Phase 1: Monorepo Foundation, Tooling & CI/CD

- **Scope:** Setup pnpm monorepo workspaces (`apps/web`, `apps/api`, `packages/contracts`, `packages/types`, `packages/database`, `packages/config`). Setup ESLint, Prettier, TypeScript strict configs, and GitHub Actions CI workflow. Setup local Docker Compose for PostgreSQL 16 and Redis 7.
- **Deliverables:** Working local development environment, green CI pipeline passing lint, typecheck, and build on empty packages.
- **Exit Gate:** Reproducible clean setup via `pnpm install && pnpm build && pnpm test`.

---

### Phase 2: Database Foundation, Migrations & Seed Strategy

- **Scope:** Implement Prisma schema representing all 10 domain clusters defined in `DATABASE.md`. Generate and execute initial PostgreSQL migration. Create database seed scripts with baseline data (currencies, Pakistan market config, default admin roles, `LHR-WH-01` central warehouse).
- **Deliverables:** Validated Prisma schema, reversible migration files, idempotent seed script.
- **Exit Gate:** Schema passes verification; automated tests run against seeded database container without constraint errors.

---

### Phase 3: Identity & Access Management (IAM)

**Status: Complete (November 2026).**

- **Scope:** User registration, password hashing (Argon2id), dual-token JWT authentication, HTTP-only refresh cookies, password reset workflow, RBAC guards in NestJS, and mandatory TOTP MFA for administrative roles.
- **Delivered:**
  - ADRs 023–029: DB-driven permission matrix, rotating hashed refresh tokens with family reuse detection, AES-256-GCM MFA secrets, provider-independent email with a guarded dev sink, append-only ledger triggers, error-envelope readiness, and no seeded bootstrap admin.
  - Additive migration `20261117151129_phase3_iam_rbac_sessions_tokens` (`permissions`, `role_permissions`, `user_sessions`, `user_tokens`, ledger triggers) plus an idempotent seed (26 permissions, 9 roles, 107 grants).
  - `/api/v1/auth/*` endpoints: register, login, MFA challenge/setup/verify/disable, refresh, logout, me, verify/resend email, forgot/reset/change password, and session list/revoke/revoke-all.
  - Global `RateLimitGuard` → `JwtAuthGuard` → `PermissionsGuard` chain; deny-by-default `@Public()` opt-out; per-request session revocation checks; staff MFA gate with a narrow self-service exempt set.
  - Storefront pages for login (incl. TOTP step), registration, email verification, forgot/reset password and account management (sessions, password, MFA).
  - Integration harness against a disposable fresh database (migrations + seed) covering registration/duplicate email, lockout, suspension, token expiry/one-time use, rotation, reuse detection, session revocation, RBAC/MFA gate, rate limiting, atomic password reset, fresh-DB migration and seed idempotency.
- **Exit Gate:** Met — 30/30 unit tests, 34/34 integration tests, typecheck/lint/format/build green. CI runs the integration suite against PostgreSQL 16 and Redis 7 service containers.

---

### Phase 4: Fashion Catalogue & Multi-Market Pricing

- **Scope:** Category hierarchy management, base products, sellable variants with unique SKUs, size charts, market price lists, and currency precision handling. Admin CRUD APIs for catalog managers.
- **Deliverables:** `/api/v1/catalog/*` endpoints, Prisma repositories, and automated SKU validation tests.
- **Exit Gate:** Unique SKU constraint validated; market price list lookups verified without floating-point math.

---

### Phase 5: Storefront UI & Product Discovery

- **Scope:** Next.js storefront pages (Home, Category listing, Product details, Sizing modal, Search). PostgreSQL full-text search with faceted filtering (size, color, fit, price range). Mobile-responsive and RTL layout support (Urdu direction switching).
- **Deliverables:** `apps/web` storefront components, search API, WCAG 2.2 AA accessibility validation.
- **Exit Gate:** Lighthouse score > 90 on performance and accessibility; p95 search latency < 150ms.

---

### Phase 6: Cart Engine, Wishlist & Promotions

- **Scope:** Persistent customer cart, signed cookie guest cart, cart merging upon login with stock conflict resolution. Coupon and discount engine with usage limits and race condition safeguards.
- **Deliverables:** `/api/v1/cart/*` endpoints, cart merge algorithms, promotion validation rules.
- **Exit Gate:** Cart merge correctly adjusts quantities when stock is limited; single-use coupons cannot be applied twice concurrently.

---

### Phase 7: Multi-Warehouse Inventory & Atomic Checkout

- **Scope:** Multi-warehouse stock balances for `LHR-WH-01`, atomic 15-minute checkout stock reservations with TTL, immutable commercial snapshots, order entity creation, and transactional outbox event emission.
- **Deliverables:** `/api/v1/checkout/*` endpoints, outbox relay worker, k6 concurrency load test scripts.
- **Exit Gate:** Zero stock overselling validated under 100 concurrent checkout requests for a single remaining item.

---

### Phase 8: Mandatory Pakistani Payment Adapters

- **Scope:** Independent payment adapters for Safepay, JazzCash, Easypaisa, NayaPay Arc, manual Bank Transfer (slip upload/finance sign-off), and Cash on Delivery (mandatory SMS OTP verification). Webhook handlers with HMAC verification and deduplication.
- **Deliverables:** `/api/v1/payments/*` endpoints, provider adapters, webhook tests with mock payloads.
- **Exit Gate:** All 6 payment workflows complete end-to-end in sandbox environments; zero trust of frontend redirects enforced.

---

### Phase 9: Domestic Logistics, Fleet & Reverse Logistics (RMA)

- **Scope:** Lahore own-fleet rider assignment and digital POD capture; commercial courier adapters for TCS, Leopards, and Trax with tracking webhooks and AWB label generation; RMA return requests, warehouse inspection grading, and size/color exchanges.
- **Deliverables:** `/api/v1/logistics/*` and `/api/v1/returns/*` endpoints, courier integration tests.
- **Exit Gate:** Tracking webhooks correctly update order status; restock inspection successfully increments warehouse balance.

---

### Phase 10: Hardening, Security Audit & Stage 1 Launch

- **Scope:** End-to-end smoke testing, penetration testing review, production environment provisioning on Vercel, managed PostgreSQL/Redis setup, automated database backup verification, and DNS configuration.
- **Deliverables:** Staging sign-off report, disaster recovery drill results, production deployment.
- **Exit Gate:** Owner explicit authorization to switch DNS and activate real merchant gateway credentials.

---

## 3. Engineering Risk Register

|  Risk ID   | Description & Potential Impact                                                     | Likelihood |  Impact  | Proactive Mitigation Strategy                                                                                       |
| :--------: | :--------------------------------------------------------------------------------- | :--------: | :------: | :------------------------------------------------------------------------------------------------------------------ |
| **RSK-01** | Payment gateway merchant onboarding delays (e.g. NayaPay / JazzCash underwriting). |    High    |   High   | Implement and verify all adapters against sandbox APIs in Phase 8; merchant paperwork initiated in parallel.        |
| **RSK-02** | Courier API volatility or unannounced schema changes (TCS/Leopards).               |   Medium   |   High   | Isolate courier calls behind `ICourierProvider` adapter contract; log raw payloads; implement retry queues.         |
| **RSK-03** | Flash-sale inventory overselling due to race conditions.                           |   Medium   | Critical | Enforce atomic SQL conditional updates and deterministic row-locking orders; validated via automated k6 load tests. |
| **RSK-04** | SMS OTP gateway delays causing high checkout abandonment on COD orders.            |   Medium   |   High   | Integrate multiple SMS gateway routes with automatic failover if OTP is not delivered within 15 seconds.            |
| **RSK-05** | High return-to-origin (RTO) rates on domestic COD orders.                          |    High    |   High   | Enforce mandatory SMS OTP phone verification, 25,000 PKR order ceiling, and auto-blacklisting on repeat refusals.   |
