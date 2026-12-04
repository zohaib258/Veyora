# Veyora Phased Implementation & Engineering Roadmap

**Document Version:** 1.5 (Phase 4 Stage 3 Contracts)
**Methodology:** Phased Vertical Slices with Strict Quality Exit Gates
**Status:** Phase 3 Complete / Phase 4 Stage 3 — Awaiting Contract Review
**Date:** November 2026

---

## 1. Master Phase Sequencing & Dependency Graph

```mermaid
graph TD
    P0["Phase 0: Architecture & Contracts (APPROVED)"] --> P1["Phase 1: Monorepo Foundation & Tooling"]
    P1 --> P2["Phase 2: Database Schema & Prisma Migrations"]
    P2 --> P3["Phase 3: Identity & Access Management (IAM)"]
    P3 --> P4["Phase 4: Fashion Catalogue, Multi-Market Pricing & Staff Administration (STAGE 3 CONTRACTS)"]
    P4 --> P5["Phase 5: Storefront & Product Discovery"]
    P5 --> P6["Phase 6: Cart Engine & Promotions"]
    P6 --> P7["Phase 7: Inventory Ledger & Atomic Checkout"]
    P7 --> P8["Phase 8: Pakistani Payment Adapters (Mandatory 6 Rails)"]
    P8 --> P9["Phase 9: Domestic Logistics & Reverse Logistics (RMA)"]
    P9 --> P10["Phase 10: Hardening, Security Pentest & Stage 1 Launch"]

    classDef complete fill:#e8f5e9,stroke:#2e7d32,stroke-width:2px;
    classDef active fill:#e1f5fe,stroke:#0288d1,stroke-width:2px;
    classDef locked fill:#f1f8e9,stroke:#388e3c,stroke-width:2px;
    class P0,P1,P2,P3 complete;
    class P4 active;
    class P5,P6,P7,P8,P9,P10 locked;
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
- **Exit Gate:** Met at Phase 3 closure — 30/30 unit tests, 34/34 integration tests, typecheck/lint/format/build green. The current full suite (including Phase 4 Stage 2 schema tests) is 44/44 unit and 42/42 integration tests; CI runs the integration suite against PostgreSQL 16 and Redis 7 service containers.

---

### Phase 4: Fashion Catalogue, Multi-Market Pricing & Staff Administration

**Status: Stage 3 — API contracts, DTO/validation specifications, permission mappings, and documentation complete (awaiting contract review). No controllers, services, frontend feature code, or database changes were made in Stage 3.**

- **Scope:** Three approved workstreams:
  - **A — Fashion Catalogue:** Category hierarchy (parent/child, ordering, cycle prevention), brands, base products, sellable variants with globally unique SKUs, size charts with category inheritance, product media URLs (ADR-019), flexible attributes, and catalog-manager CRUD APIs. SKU generation is deterministic, manually overridable, normalized, and collision-safe.
  - **B — Multi-Market Pricing:** Market-specific price lists and variant price items, multi-currency support using integer minor units, currency metadata (`decimal_digits`, `minor_unit_factor`), active/validity-window resolution, and market-price lookups. No floating-point math and no implicit FX conversion.
  - **C — Staff Administration (ADR-029):** Staff invitations and provisioning, initial and subsequent role assignment, permission-based authorization, mandatory TOTP MFA enforcement, activation/suspension with session revocation, and audit logging for every administrative mutation.
- **Dependencies:**
  - Phase 2 catalogue tables (`brands`, `categories`, `size_charts`, `products`, `product_variants`, `product_images`, `product_attributes`) already exist.
  - Phase 3 IAM (`PermissionsGuard`, `MFA_EXEMPT_PERMISSIONS`, `AuditService`, `SessionService`, `PasswordService`, hashed one-time tokens, `MailerService`) is reused; no parallel authorization or invitation mechanism is introduced.
  - Approved ADR-003/007/018/019/021/023/029; ADR-030 is proposed for the one-time first-super-admin bootstrap. No other new ADR is expected for the planned scope.
- **Required database migrations (Stage 2, additive only):**
  1. `price_lists` and `price_list_items` per `DATABASE.md` §2.2/§2.3, including UUID primary keys, market/currency foreign keys, unique `(market_code, currency_code)`, unique `(price_list_id, variant_id)`, non-negative amount checks, validity-window checks, and lookup indexes.
  2. `staff_invitations` plus `staff_invitation_roles` for hashed, expiring, single-use invitations and initial role assignment. The invitation token uses the same hashed-token pattern as `user_tokens` without storing raw tokens. Existing `users`, `user_roles`, and audit tables are reused; the seed remains user-less (ADR-029).
  - No destructive changes to Phase 2/3 tables. All migrations follow the existing Prisma migration workflow; `prisma db push` is prohibited.
- **API surface (Stage 3 contracts in [`API_PHASE4.md`](./API_PHASE4.md)):**
  - **Catalogue public:** `GET /api/v1/catalog/categories`, `GET /api/v1/catalog/products`, `GET /api/v1/catalog/products/:slug`, `GET /api/v1/catalog/size-charts/:id`.
  - **Catalogue admin:** category, brand, and size-chart CRUD; product create/read/update/archive; variant create/update/deactivate; SKU validation; product image CRUD/order; and transactional attribute replacement under `/api/v1/catalog/admin/*`.
  - **Pricing public:** `GET /api/v1/pricing/markets/:marketCode/products/:slug` and `GET /api/v1/pricing/markets/:marketCode/variants/:variantId` resolve the active, currently valid price list for the requested market and currency. When `X-Currency-Code` is omitted, the market's default currency is used; an explicitly requested currency must have its own active list. There is no FX conversion or silent currency substitution. Catalogue responses may include a resolved price summary using the same service.
  - **Pricing admin:** price-list list/create/read/update, item list/bulk transactional upsert/delete under `/api/v1/pricing/admin/*`.
  - **Staff admin:** staff/invitation list, invite, resend, revoke, role replacement, activate, suspend, and session revocation under `/api/v1/admin/staff/*`. A one-time CLI bootstrap (ADR-030, proposed) creates the first `SUPER_ADMIN`; all subsequent staff use invitations.
  - **Invitation acceptance (public, token-gated):** `POST /api/v1/auth/staff-invitations/accept` sets the invitee's name/password, creates the email-verified user and role assignments atomically, marks the invitation consumed, and writes an audit event. It returns `201` and issues no tokens or cookies; the invitee uses the existing login/MFA flow.
  - All responses use the existing success/error envelopes; monetary values are JSON strings of integer minor units plus currency metadata, never floating-point numbers.
- **Permissions and authorization:**
  - Catalogue and pricing reuse the existing DB-driven permissions: `catalog:read` for admin reads, `catalog:write` for create/update/price changes, and `catalog:delete` for destructive/archive operations. No hardcoded role checks.
  - Staff administration reuses `users:manage` (currently held only by `SUPER_ADMIN`). `audit:read` remains available for future audit viewing but is not required to write audit events. Staff provisioning, role, and status mutations write their audit row in the same transaction as the mutation; the existing best-effort audit path remains for non-critical events.
  - All admin catalogue, pricing, and staff mutations write audit events (`CATALOG_*`, `PRICE_LIST_*`, `PRICE_ITEM_*`, and `STAFF_*`), including before/after state where applicable. Raw invitation tokens and passwords are never audited.
  - The existing MFA gate applies automatically to every non-exempt staff permission; no staff-admin endpoint may bypass it. Invitation acceptance is public only because it is token-gated and rate-limited.
  - `/auth/me` will include the caller's effective permission keys (additive and backward-compatible) so the admin frontend can hide unavailable navigation; the backend remains the authorization authority.
  - New rate-limit scopes: `staff-invitation-accept` (5/15 min per IP), `staff-invitation-resend` (10/hour per IP), and `public-pricing` (120/min per IP).
- **Frontend scope (Stage 5):**
  - Permission-gated admin shell with navigation for Catalogue, Pricing, and Staff.
  - Catalogue: category tree, brand/size-chart maintenance, product list (draft/active/archived), product editor with translations, variants/SKU validation, media URLs, and attributes.
  - Pricing: price-list maintenance by market/currency and a variant price-item editor showing minor units plus formatted display values.
  - Staff: invitation list/create/resend/revoke, staff list/detail, role assignment, activate/suspend, and session-revocation feedback.
  - Public staff invitation acceptance page; first staff login surfaces MFA enrollment before admin features.
  - No fictional upload, payment, shipping, or external provider integration is added; media is stored as validated URLs per ADR-019.
- **Stage plan and review gates:**

  | Stage | Output                                                                                                         | Review gate         |
  | :---: | :------------------------------------------------------------------------------------------------------------- | :------------------ |
  |   1   | Three-workstream scope, dependencies, migrations, API/permission/frontend outline, backlog                     | Owner approval      |
  |   2   | Prisma models, additive migration applied on a fresh DB, `DATABASE.md`/`ERD.md` updates, constraint tests      | Migration review    |
  |   3   | DTOs, API contracts, validation rules, permission mappings, `API.md` updates — complete, awaiting review       | Contract review     |
  |   4   | Backend modules/services/tests in order A → B → C, plus the ADR-030 bootstrap CLI only if that ADR is approved | Backend test review |
  |   5   | Admin catalogue, pricing, staff, and invitation-acceptance UI                                                  | UI review           |
  |   6   | Full unit/integration/typecheck/lint/format/build gates plus manual auth and admin regression                  | Phase 4 exit gate   |

- **Stage 3 contract decisions (recorded 2026-11-19):**
  - The authoritative Phase 4 contract baseline is [`docs/API_PHASE4.md`](./API_PHASE4.md); [`docs/API.md`](./API.md) remains the canonical endpoint/permission index and global convention document.
  - No new permission keys are introduced. Catalogue and pricing use `catalog:read`, `catalog:write`, and `catalog:delete`; staff administration uses `users:manage`. No parallel role-check authorization path is permitted.
  - Pricing resolves only the exact `(market_code, currency_code)` list, with no FX conversion and no cross-market or cross-currency fallback. Monetary values are BIGINT minor units serialized as JSON strings in requests and responses.
  - The assignable staff-role allowlist is exactly eight roles: `SUPER_ADMIN`, `STORE_ADMIN`, `CATALOG_MANAGER`, `INVENTORY_MANAGER`, `ORDER_MANAGER`, `FINANCE_MANAGER`, `SUPPORT_AGENT`, and `DELIVERY_MANAGER`. `CUSTOMER` and `GUEST` are excluded. The list must exist once in shared code.
  - Invitation status is derived as `PENDING`, `EXPIRED`, `ACCEPTED`, or `REVOKED`. Resend is allowed only for `PENDING`; revoke is allowed for `PENDING` and `EXPIRED`; an expired-but-unrevoked invitation continues to block replacement until explicitly revoked because of the Stage 2 partial unique index.
  - Invitation acceptance uses one transaction with a row lock or conditional `UPDATE ... RETURNING`, and inserts the acceptance audit row through the same transaction client. The acceptance response is `201` with no tokens or cookies; the invitee signs in through the existing login/MFA flow.
  - `/auth/me` adds only `permissions: string[]`; all existing fields and customer-auth routes remain unchanged.
  - Phase 4 adds no new `Idempotency-Key` requirement. Error envelopes retain the HTTP reason-phrase `error` values produced by the global exception filter.
  - CSRF/login-CSRF (`SEC-001`) and production CORS fail-closed validation (`SEC-002`) remain mandatory production blockers. ADR-030 remains proposed; the bootstrap CLI is not implemented in Stage 3.

- **Test strategy:**
  - Unit tests for SKU generation/validation, price-list resolution and minor-unit formatting, invitation state transitions, role-assignment policy, and DTO validation.
  - Integration tests for catalogue/pricing/staff CRUD authorization, staff-MFA denial, category cycles, SKU and price-item uniqueness under concurrency, invitation expiry/single-use/resend/revoke, atomic acceptance, suspension and session revocation, and audit events.
  - Web tests for permission-gated navigation, minor-unit formatting, and invitation-acceptance form validation using the existing Vitest/jsdom setup.
- **Workstream acceptance criteria:**
  - **Catalogue:** Category cycles rejected; unique slug/SKU constraints enforced under concurrency; archived products excluded from public reads; inactive variants excluded from sale; category/size-chart deletion rejected when referenced; size-chart inheritance works; media ordering and single-primary invariants enforced; attributes replace atomically; authorization and staff-MFA tests pass.
  - **Pricing:** No float arithmetic; BIGINT minor units validated and serialized as strings; currency metadata consistency (`minorUnitFactor = 10^decimalDigits`) validated; active/valid price-list resolution correct; 0-, 2-, and 3-decimal currencies tested; no implicit FX fallback; price-list/item uniqueness and transactional upserts enforced.
  - **Staff:** Invitation tokens hashed, expiring, single-use, and invalidated on resend/revoke; raw tokens are never stored or logged; existing account emails are rejected rather than silently promoted; acceptance creates the email-verified user and roles atomically; only staff roles are assignable (`CUSTOMER`/`GUEST` rejected); MFA gate enforced; the first-super-admin bootstrap refuses to run when an active `SUPER_ADMIN` exists and is audited; suspension revokes sessions atomically; self-suspension, self-role removal, and last-super-admin lockout prevented; all administrative mutations audited; customer authentication remains unchanged.
- **Out of scope:** Storefront discovery UI and full-text/faceted search behavior (Phase 5), cart/checkout/order snapshots (Phases 6–7), inventory operations (Phase 7), payment/courier integrations (Phases 8–9), production CSRF/CORS hardening (tracked as production blockers in `docs/BACKLOG.md`), and any seeded staff account.
- **Exit Gate:** All three workstreams implemented and reviewed; additive migrations applied cleanly on a fresh database; unit/integration suites cover business rules, authorization, validation, concurrency, and failure paths; lint/format/typecheck/build green; customer-auth regression passes; no production deployment until the security blockers in `docs/BACKLOG.md` are closed.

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
