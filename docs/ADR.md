# Veyora Architecture Decision Records (ADRs)

**Document Version:** 1.3 (Phase 4 Planning)
**Status:** Approved baseline; ADR-030 proposed for Phase 4 bootstrap
**Date:** November 2026

---

## Index of Architecture Decision Records

| ADR ID      | Decision Title                                             | Status       | Date       | Approver                    |
| :---------- | :--------------------------------------------------------- | :----------- | :--------- | :-------------------------- |
| **ADR-001** | Modular Monolith Architecture Pattern                      | **Approved** | 2026-11-05 | Owner & Principal Architect |
| **ADR-002** | TypeScript Monorepo Architecture                           | **Approved** | 2026-11-05 | Principal Architect         |
| **ADR-003** | Precision Money Handling & Market Price Lists              | **Approved** | 2026-11-05 | Finance & Architecture      |
| **ADR-004** | Variant-Level Inventory & Unique SKU Identity              | **Approved** | 2026-11-05 | Catalog Operations          |
| **ADR-005** | Provider-Neutral Payment Adapter Engine                    | **Approved** | 2026-11-05 | Architecture Team           |
| **ADR-006** | Hybrid Logistics: Own Fleet & Courier Adapters             | **Approved** | 2026-11-05 | Logistics Operations        |
| **ADR-007** | Tri-Lingual Localization & Bidirectional RTL Support       | **Approved** | 2026-11-05 | Product & Design            |
| **ADR-008** | Transactional Outbox Pattern with BullMQ                   | **Approved** | 2026-11-05 | Principal Architect         |
| **ADR-009** | PostgreSQL Native Full-Text Search Baseline                | **Approved** | 2026-11-05 | Architecture Team           |
| **ADR-010** | Web Tier Hosting on Vercel                                 | **Approved** | 2026-11-17 | Owner Confirmed             |
| **ADR-011** | Staged Market Rollout Strategy (Pakistan First)            | **Approved** | 2026-11-05 | Executive Leadership        |
| **ADR-012** | Single-Vendor Operating Model (No Marketplace)             | **Approved** | 2026-11-05 | Executive Leadership        |
| **ADR-013** | Brand Name "Veyora" & Unhardcoded Configurations           | **Approved** | 2026-11-05 | Brand & Legal Team          |
| **ADR-014** | Mandatory Inclusion of Six Pakistani Phase 1 Payment Rails | **Approved** | 2026-11-17 | Owner Confirmed             |
| **ADR-015** | Central Warehouse in Lahore (`LHR-WH-01`)                  | **Approved** | 2026-11-17 | Owner Confirmed             |
| **ADR-016** | Post-Phase 1 International Customs via DAP Incoterms       | **Approved** | 2026-11-17 | Owner Confirmed             |
| **ADR-017** | Prisma ORM 7 with Rust-Free Client & Driver Adapters       | **Approved** | 2026-11-17 | Owner Confirmed             |
| **ADR-018** | Brands as a First-Class Catalog Entity                     | **Approved** | 2026-11-17 | Owner Confirmed             |
| **ADR-019** | Product Media & Flexible Product Attributes                | **Approved** | 2026-11-17 | Owner Confirmed             |
| **ADR-020** | RBAC Role Keys in Phase 2, Permission Matrix in Phase 3    | **Approved** | 2026-11-17 | Owner Confirmed             |
| **ADR-021** | Money Storage Reaffirmed: BIGINT Minor-Unit Integers       | **Approved** | 2026-11-17 | Owner Confirmed             |
| **ADR-022** | Status Columns as VARCHAR with Application-Level Enums     | **Approved** | 2026-11-17 | Owner Confirmed             |
| **ADR-023** | RBAC Permission Matrix Resolution (ADR-020)                | **Approved** | 2026-11-17 | Owner Confirmed             |
| **ADR-024** | Session Model: Rotating Refresh Tokens & Reuse Detection   | **Approved** | 2026-11-17 | Owner Confirmed             |
| **ADR-025** | MFA Secrets Encrypted at Rest (AES-256-GCM)                | **Approved** | 2026-11-17 | Owner Confirmed             |
| **ADR-026** | Provider-Independent Email Delivery with Dev Sink Guard    | **Approved** | 2026-11-17 | Owner Confirmed             |
| **ADR-027** | Append-Only Ledger Enforcement via Database Triggers       | **Approved** | 2026-11-17 | Owner Confirmed             |
| **ADR-028** | Degraded Readiness Uses the Standard Error Envelope        | **Approved** | 2026-11-17 | Owner Confirmed             |
| **ADR-029** | No Seeded Bootstrap Admin; Staff Provisioning in Phase 4   | **Approved** | 2026-11-17 | Owner Confirmed             |
| **ADR-030** | First Staff Administrator Bootstrap via One-Time CLI       | **Proposed** | 2026-11-19 | Awaiting Owner Approval     |

---

## Detailed Records

### ADR-001: Modular Monolith Architecture Pattern

- **Status:** Approved
- **Context:** E-commerce startups frequently fall into the trap of adopting microservices prematurely. This introduces network serialization costs, distributed transaction failures (Sagas/2PC), complex deployment orchestration (Kubernetes), and poor developer velocity. Conversely, an unstructured monolith results in an unmaintainable "big ball of mud".
- **Decision:** Build Veyora as a strictly modular monolith using NestJS. Domain boundaries (`iam`, `catalog`, `pricing`, `inventory`, `orders`, `payments`, `shipping`) are enforced via NestJS modules and isolated repositories. Cross-module queries are executed via domain services, not direct foreign database table joins.
- **Alternatives Considered:**
  1. _Microservices:_ Rejected due to operational complexity and unnecessary distributed transaction latency.
  2. _Unstructured MVC Monolith:_ Rejected due to high risk of code tangling and lack of domain isolation.
- **Consequences:**
  - _Positive:_ Simplified debugging, single deployment pipeline, zero network latency between domain modules, ACID database transactions across domains when required.
  - _Negative:_ If module boundaries are not strictly respected in code reviews, tight coupling could occur.

---

### ADR-002: TypeScript Monorepo Architecture

- **Status:** Approved
- **Context:** The system requires tight alignment between the Next.js storefront (`apps/web`), the NestJS REST API (`apps/api`), and shared data models.
- **Decision:** Implement a pnpm workspace monorepo consisting of `apps/web`, `apps/api`, `packages/contracts` (DTOs and Zod validation schemas), `packages/types` (domain enums and models), and `packages/database` (Prisma schema and migrations).
- **Alternatives Considered:**
  1. _Polyrepo (Separate Git repositories):_ Rejected due to duplicated type definitions, schema drift between frontend and backend, and coordinating multi-repo versioning.
- **Consequences:**
  - _Positive:_ Instant end-to-end type safety, atomic refactoring across frontend and backend, unified linting and CI pipelines.
  - _Negative:_ Slightly larger initial repository clone size; requires disciplined monorepo CI caching.

---

### ADR-003: Precision Money Handling & Market Price Lists

- **Status:** Approved
- **Context:** Fashion e-commerce across multiple international currencies (PKR, GBP, USD, AED, SAR, EUR) requires strict monetary accuracy. Binary floating-point arithmetic (e.g. `0.1 + 0.2 = 0.30000000000000004`) causes rounding errors and financial reconciliation discrepancies. Live dynamic currency conversion also causes price volatility that confuses customers.
- **Decision:**
  1. All monetary values are represented as signed 64-bit integers (`BIGINT`) representing minor currency units (e.g. Paisas, Cents, Pence, Halalas).
  2. Market prices are driven by static merchant-approved **Market Price Lists**, rather than dynamic real-time FX conversions.
  3. Every confirmed order permanently snapshots exact line item amounts, applied discounts, and taxes.
- **Alternatives Considered:**
  1. _IEEE-754 Floating Point (`FLOAT` / `DOUBLE`):_ Strictly forbidden.
  2. _Live Foreign Exchange (FX) Conversion:_ Rejected for customer prices due to volatile cart values and currency risk.
- **Consequences:**
  - _Positive:_ 100% financial calculation accuracy; exact mathematical reconciliation with payment gateway statements.
  - _Negative:_ Frontend must format minor units to human-readable strings based on currency exponent rules.

---

### ADR-004: Variant-Level Inventory & Unique SKU Identity

- **Status:** Approved
- **Context:** In fashion retail, customers do not purchase a generic "Polo Shirt"; they purchase a specific "Polo Shirt — Navy Blue — Medium — Slim Fit". Tracking stock at the base product level results in overselling specific sizes.
- **Decision:** Base `Product` entities act solely as marketing and display containers. All physical inventory, barcodes, and unique SKUs belong exclusively to `ProductVariant` entities. Stock is recorded per variant per warehouse.
- **Alternatives Considered:**
  1. _Product-Level Stock:_ Rejected as incompatible with apparel retail.
- **Consequences:**
  - _Positive:_ Precise inventory tracking, zero size overselling, accurate size availability filtering.
  - _Negative:_ Increased number of database rows; requires automated SKU generation routines.

---

### ADR-005: Provider-Neutral Payment Adapter Engine

- **Status:** Approved
- **Context:** Veyora must support multiple payment gateways in Pakistan (Safepay, JazzCash, Easypaisa, NayaPay) and international providers post-Phase 1. Hardcoding vendor-specific APIs into checkout logic leads to brittle code.
- **Decision:** Implement a provider-neutral `IPaymentProvider` interface. All gateways implement standard methods: `initializePayment()`, `verifyPayment()`, `verifyWebhook()`, and `processRefund()`. Payment state transitions are managed centrally by the core `PaymentService`.
- **Alternatives Considered:**
  1. _Direct Gateway Calls inside Checkout Controller:_ Rejected due to vendor lock-in and high maintenance cost.
- **Consequences:**
  - _Positive:_ New payment gateways can be introduced without touching checkout or order fulfillment code.
  - _Negative:_ Custom gateway features must be mapped into normalized abstraction payloads.

---

### ADR-006: Hybrid Logistics: Own Fleet & Courier Adapters

- **Status:** Approved
- **Context:** In Pakistan, urban deliveries in major hubs (Lahore) can achieve higher customer satisfaction and lower delivery costs with an in-house fleet, whereas nationwide delivery requires commercial couriers.
- **Decision:** Implement a hybrid fulfillment model. In Lahore, orders in active delivery zones route to Veyora's own delivery fleet. All other domestic orders route to commercial courier adapters (`TCS`, `Leopards`, `Trax`) implementing a unified `ICourierProvider` contract.
- **Alternatives Considered:**
  1. _100% Third-Party Couriers:_ Rejected due to higher COD handling fees and slower urban SLAs in the primary market.
  2. _100% Own Fleet:_ Rejected as financially unfeasible for nationwide coverage.
- **Consequences:**
  - _Positive:_ Optimized urban delivery speed in Lahore, combined with nationwide reach via established courier partners.
  - _Negative:_ Requires maintaining both internal rider dispatch workflows and external courier API integrations.

---

### ADR-007: Tri-Lingual Localization & Bidirectional RTL Support

- **Status:** Approved
- **Context:** Veyora targets Pakistan (Urdu), UK/US (English), and Saudi Arabia/UAE (Arabic). Urdu and Arabic are written Right-to-Left (RTL).
- **Decision:** Architect the storefront and database for tri-lingual support from Day 1. The Next.js frontend utilizes Tailwind CSS RTL plugins and dynamic `dir="rtl"` attributes. Database entities store localized copy (titles, descriptions) in JSONB structures (`{ "en": "...", "ur": "...", "ar": "..." }`).
- **Alternatives Considered:**
  1. _English-Only Initial MVP:_ Rejected because Urdu and Arabic readiness is a confirmed core business requirement.
- **Consequences:**
  - _Positive:_ Seamless expansion into Gulf and Urdu-speaking domestic demographics without frontend refactoring.
  - _Negative:_ Catalog management requires translating product descriptions into multiple languages.

---

### ADR-008: Transactional Outbox Pattern with BullMQ

- **Status:** Approved
- **Context:** Creating an order requires dispatching asynchronous side effects (sending confirmation emails, SMS OTPs, notifying courier APIs). Triggering these side effects directly inside the HTTP request can result in lost events if the process crashes before execution.
- **Decision:** Implement the **Transactional Outbox Pattern**. Business state changes and outbox event records are saved within the same atomic database transaction. An outbox poller forwards pending events to BullMQ (backed by Redis), which handles retries and Dead-Letter Queues.
- **Alternatives Considered:**
  1. _Synchronous In-Process Execution:_ Rejected because slow external API calls degrade checkout response times.
  2. _Direct Dual Writes to Redis during Checkout:_ Rejected due to risk of split-brain state if the Redis write fails after SQL commit.
- **Consequences:**
  - _Positive:_ Guaranteed at-least-once message delivery; decoupled background processing.
  - _Negative:_ Requires an outbox poller background task and worker process.

---

### ADR-009: PostgreSQL Native Full-Text Search Baseline

- **Status:** Approved
- **Context:** Product discovery requires search across titles, descriptions, categories, and tags. Setting up external search engines (Elasticsearch, Meilisearch) adds operational overhead during initial rollout.
- **Decision:** Utilize PostgreSQL's built-in `tsvector` and trigram (`pg_trgm`) indexing for initial product discovery. Introduce dedicated external search clusters only after catalog size and query traffic justify the operational complexity.
- **Alternatives Considered:**
  1. _Elasticsearch / OpenSearch:_ Rejected for Phase 1 due to high memory footprint and infrastructure management overhead.
  2. _Meilisearch:_ Rejected to keep data persistence consolidated inside PostgreSQL for Phase 1.
- **Consequences:**
  - _Positive:_ Zero additional infrastructure to maintain; immediate transactional consistency between catalog updates and search indexes.
  - _Negative:_ Advanced typo-tolerance and complex vector search capabilities are more limited than dedicated search engines.

---

### ADR-010: Web Tier Hosting on Vercel

- **Status:** Approved
- **Context:** The hosting strategy was previously ambiguous. The owner has explicitly confirmed Vercel as the deployment platform for the web tier.
- **Decision:** Host the Next.js storefront and administrative portal (`apps/web`) on **Vercel**, leveraging its global Edge CDN, image optimization, and serverless compute. Pair Vercel with managed PostgreSQL (e.g. Neon, Supabase, or AWS RDS) and managed Redis (Upstash) with dedicated worker execution for BullMQ queues.
- **Alternatives Considered:**
  1. _Self-Managed VPS / Bare Metal:_ Rejected due to high maintenance overhead and lack of managed CDN.
  2. _AWS ECS / Fargate Container Cluster:_ Deferred; may be evaluated if background worker volume requires persistent non-serverless nodes.
- **Consequences:**
  - _Positive:_ World-class Next.js integration, zero server maintenance, automated CI/CD preview deployments, global CDN edge caching.
  - _Negative:_ Long-running BullMQ workers require either a companion lightweight container service or serverless-compatible queue consumers.

---

### ADR-011: Staged Market Rollout Strategy (Pakistan First)

- **Status:** Approved
- **Context:** Simultaneous multi-country launch across 6 jurisdictions with distinct legal, tax, currency, and fulfillment requirements poses severe execution risks.
- **Decision:** Adopt a phased rollout:
  - **Stage 1:** Pakistan domestic launch (PKR, domestic payment rails, Lahore warehouse, local courier coverage).
  - **Stage 2:** UK and/or UAE pilot launch.
  - **Stage 3:** US and Germany expansion.
  - **Stage 4:** Saudi Arabia expansion with Arabic RTL.
  - **Stage 5:** Full multi-market optimization.
- **Consequences:**
  - _Positive:_ Allows perfecting inventory, payment reconciliation, and customer support operations in the domestic market before committing international capital.
  - _Negative:_ International revenue realization is sequenced after domestic operational maturity.

---

### ADR-012: Single-Vendor Operating Model (No Marketplace)

- **Status:** Approved
- **Context:** Clarifying business boundaries prevents architectural bloat.
- **Decision:** Veyora is strictly a single-vendor retail platform. No marketplace capabilities (seller onboarding, merchant split-payments, vendor commission accounting) will be architected or implemented.
- **Consequences:**
  - _Positive:_ Radically simplifies order routing, inventory ownership, tax liability, and payment settlement flows.
  - _Negative:_ Platform cannot scale catalog variety via third-party seller listings.

---

### ADR-013: Brand Name "Veyora" & Unhardcoded Configurations

- **Status:** Approved
- **Context:** Brand text, logos, customer service contact details, and market configurations must not be hardcoded in application logic.
- **Decision:** Store all brand metadata, contact info, and legal policies in dynamic database configuration tables and localized content bundles.
- **Consequences:**
  - _Positive:_ Any future brand adjustments or regional policy revisions take effect without code redeployments.
  - _Negative:_ Requires an administrative configuration management module and caching layer.

---

### ADR-014: Mandatory Inclusion of Six Pakistani Phase 1 Payment Rails

- **Status:** Approved
- **Context:** The owner has mandated that all six primary Pakistani payment methods are non-negotiable Phase 1 requirements.
- **Decision:** Implement dedicated adapters for:
  1. **Safepay:** Credit/debit card acquiring and tokenization.
  2. **JazzCash:** MWallet, direct debit, and OTC vouchers.
  3. **Easypaisa:** Mobile Account direct debit, OTC tokenization, and cards.
  4. **NayaPay:** NayaPay Arc merchant gateway and Raast payments.
  5. **Bank Transfer:** Manual IBFT slip upload and administrative verification.
  6. **Cash on Delivery (COD):** Integrated with mandatory SMS OTP verification.
- **Consequences:**
  - _Positive:_ Maximum payment accessibility for Pakistani shoppers across all demographic segments.
  - _Negative:_ Increased testing and reconciliation surface area across 6 independent payment workflows.

---

### ADR-015: Central Warehouse in Lahore (`LHR-WH-01`)

- **Status:** Approved
- **Context:** Phase 1 requires a concrete fulfillment base in Pakistan.
- **Decision:** Establish the primary fulfillment center in **Lahore, Pakistan** with code `LHR-WH-01`. Maintain multi-warehouse schema readiness in all inventory tables to support future fulfillment centers in Karachi or Islamabad.
- **Consequences:**
  - _Positive:_ Consolidated stock management, simplified wave picking, centralized returns inspection.
  - _Negative:_ Deliveries to Karachi/Sindh depend entirely on commercial courier transit times (2-3 business days).

---

### ADR-016: Post-Phase 1 International Customs via DAP Incoterms

- **Status:** Approved
- **Context:** International cross-border fashion shipments require clear assignment of customs and tax liabilities. Veyora does not yet have overseas legal entities.
- **Decision:** International shipments will initially be dispatched under **DAP (Delivered at Place)** incoterms. Customers are the importer of record and are responsible for destination customs duties and import taxes. The checkout experience will explicitly display this policy. The system will maintain architectural readiness for future **DDP (Delivered Duty Paid)** automation.
- **Consequences:**
  - _Positive:_ Eliminates the requirement to register for foreign VAT/GST schemes before validating international demand.
  - _Negative:_ Customers in destination markets may face carrier customs handling fees upon parcel arrival.

---

### ADR-017: Prisma ORM 7 with Rust-Free Client & Driver Adapters

- **Status:** Approved
- **Context:** Phase 1 corrections evaluated the ORM version against the November 2026 release landscape. Prisma 7 (`7.10.1`) is the current stable line; Prisma 8 exists only as a release candidate (`8.0.0-rc.*`) and was explicitly excluded by the owner. Prisma 7 introduces the Rust-free client, mandatory driver adapters, the required generator `output` path, and `prisma.config.ts` as the CLI configuration surface.
- **Decision:** Standardize on **Prisma ORM 7.10.x**. Use the new `prisma-client` generator with output at `packages/database/src/generated/prisma` (gitignored, regenerated via `postinstall`). PostgreSQL connectivity uses the `@prisma/adapter-pg` driver adapter. CLI connection strings (including the direct, non-pooler URL for migrations) live in `packages/database/prisma.config.ts` and are loaded from the monorepo root `.env` via `dotenv`. Migrations are version-controlled under `packages/database/prisma/migrations` and are the **only** production migration path (`migrate deploy`); `db push` is prohibited outside throwaway experiments. Prisma 8 RCs are not adopted until they reach stable.
- **Consequences:**
  - _Positive:_ Rust-free client reduces deployment footprint; driver adapters align with Node.js connection pooling; version-controlled migrations give an auditable, repeatable schema history.
  - _Negative:_ `migrate dev` no longer auto-runs client generation or seeding; environment loading for the CLI must be explicit in `prisma.config.ts`.

---

### ADR-018: Brands as a First-Class Catalog Entity

- **Status:** Approved
- **Context:** The Phase 0 DDL modeled `brand` as a free-text `VARCHAR` column on `products`. The Phase 2 scope explicitly lists **Brands** as a core entity, and Veyora's roadmap includes multi-brand merchandising and brand-aware filtering on the storefront.
- **Decision:** Introduce a `brands` table (`id`, `name`, unique `slug`, `logo_url`, `is_active`) and link `products.brand_id` with `ON DELETE RESTRICT`. A default `Veyora` brand is seeded so existing single-vendor operations (ADR-012) are unaffected. The free-text `products.brand` column is replaced by the foreign key.
- **Consequences:**
  - _Positive:_ Brand CRUD, slug-based storefront routes (`/brand/[slug]`), and future multi-brand filtering require no schema migration.
  - _Negative:_ Product creation requires a brand reference; migration discipline needed when moving legacy free-text brand values.

---

### ADR-019: Product Media & Flexible Product Attributes

- **Status:** Approved
- **Context:** Fashion catalogs require product photography (Cloudflare R2 / S3-compatible storage per the SRS) and flexible, fashion-specific attributes (material, weave, stretch, care icons) that do not fit fixed columns.
- **Decision:** Add `product_images` (URL to object storage, `variant_id` optional for color-accurate shots, `sort_order`, `is_primary`) and `product_attributes` (key-value pairs with `UNIQUE (product_id, name)` for idempotent upserts). Both cascade on product deletion. Structured, query-critical properties (size label, color, weight) remain typed columns on `product_variants` per Phase 0.
- **Consequences:**
  - _Positive:_ New attributes or media variants require no DDL; media stays decoupled from database storage.
  - _Negative:_ Attribute key governance is an application concern; no referential constraint on URL validity.

---

### ADR-020: RBAC Role Keys in Phase 2, Permission Matrix in Phase 3

- **Status:** Approved
- **Context:** Phase 2 builds the persistence foundation; the full IAM module (guards, Argon2id, MFA) lands in Phase 3. The Phase 0 DDL defines roles as stable string keys (`SUPER_ADMIN`, `CUSTOMER`, ...).
- **Decision:** Implement `roles` (string primary key) and `user_roles` (composite key, cascade delete) now, seeded with every role defined in `@veyora/types`. A granular `permissions`/`role_permissions` matrix is deferred to Phase 3, where guards consume it. Application code authorizes against role keys until then.
- **Consequences:**
  - _Positive:_ No rework of user-role joins when the permission matrix arrives; seed data stable from day one.
  - _Negative:_ Coarse-grained authorization until Phase 3; staff roles must be assigned carefully.

---

### ADR-021: Money Storage Reaffirmed as BIGINT Minor-Unit Integers

- **Status:** Approved (supersedes any alternative reading of the Phase 2 instruction "Decimal types for money")
- **Context:** Phase 0 (`DATABASE.md` §1.2) mandates 64-bit minor-unit integers (paisa/cents). The Phase 2 authorization mentioned "Decimal types for money", creating ambiguity. Owner decision confirmed 2026-11-17: keep minor-unit integers.
- **Decision:** All monetary amounts remain `BIGINT` minor-unit integers (`*_minor_units` columns). **Floating-point types are prohibited for money.** Conversion to major-unit display values happens exclusively at the presentation/contract layer using each currency's `minor_unit_factor` from the seeded `currencies` table.
- **Consequences:**
  - _Positive:_ Exact arithmetic for totals, refunds, and reconciliations across all supported currencies; no rounding drift.
  - _Negative:_ Every API consumer must convert minor units for display; minor-unit discipline is enforced by code review and contract schemas.

---

### ADR-022: Status Columns as VARCHAR with Application-Level Enums

- **Status:** Approved
- **Context:** The Phase 0 DDL models lifecycle states (`status`, `payment_status`, `movement_type`, ...) as `VARCHAR` with documented value sets rather than PostgreSQL native `ENUM` types.
- **Decision:** Preserve `VARCHAR` status columns; the canonical value sets live as TypeScript enums in `@veyora/types` and are validated at the application boundary (Zod contracts). `CHECK` constraints are added at the database level only where financial/stock invariants demand them (non-negative balances, reserved ≤ on-hand).
- **Consequences:**
  - _Positive:_ Adding a status value requires no DDL migration (important for evolving Pakistani payment rails); consistent with the approved Phase 0 DDL.
  - _Negative:_ Invalid values are blocked by application validation, not by the database, except for the enforced invariants.

---

### ADR-023: RBAC Permission Matrix Resolution (resolves ADR-020)

- **Status:** Approved
- **Context:** ADR-020 deferred the granular permission matrix to Phase 3, where guards consume it. SECURITY.md §3 defines granular staff access rules (e.g. Finance Manager has zero catalog access; Support Agent cannot issue refunds).
- **Decision:** Implement `permissions` (stable string keys, `resource:action` format, e.g. `catalog:write`, `orders:read-own`) and `role_permissions` (composite key) tables. Permission catalogs and the nine-role assignment matrix are seeded idempotently; the nine seeded roles are preserved unchanged. Authorization checks three orthogonal layers, kept strictly separated: **authentication** (valid JWT), **role membership** (`@RequireRoles`), **permissions** (`@RequirePermissions` evaluated against the DB). Customers hold only self-scoped permissions (`*:read-own`, `*:manage-own`); a valid login never grants administrative access. Staff users without MFA enabled are additionally blocked from staff endpoints (403, per NFR-SEC-04).
- **Consequences:**
  - _Positive:_ Least-privilege enforcement is data-driven; adding staff roles later requires only seed data changes.
  - _Negative:_ Permission checks require a DB lookup per guarded request (indexed join); mitigated later with caching.

---

### ADR-024: Session Model — Rotating Refresh Tokens & Reuse Detection

- **Status:** Approved
- **Context:** SECURITY.md §4 mandates a 256-bit opaque refresh token stored hashed, delivered as an `HttpOnly`, `Secure`, `SameSite=Strict` cookie with a 7-day TTL, rotated on every usage.
- **Decision:** Introduce `user_sessions` as the single source for devices, sessions, and refresh tokens: one row per issued refresh token, storing **only the SHA-256 hash** of the token. Rotation chains share a `family_id` (the id of the family root). Rotation runs inside a single database transaction: the presented token is validated, the old row is revoked (`revoked_at`, reason `ROTATED`, `replaced_by_id` → successor) and a new row is inserted. **Reuse detection:** presenting a token whose row is already revoked marks the entire family revoked (reason `REUSE_DETECTED`), raises an audit event, and forces re-authentication. Refresh is single-use and safe under concurrency: the consume step is a conditional update (`WHERE revoked_at IS NULL`); a losing concurrent request treats the token as used and the family is rotated through the winner's chain. The first-party web client must serialize refresh attempts: in-tab single-flight and cross-tab Web Locks where the browser supports it. A rotation is only reported as successful if the successor is still active (`touchIfActive`); otherwise the API returns `401` and clears the refresh, CSRF and session-hint cookies. `REFRESH_TOKEN_REUSE_DETECTED` is recorded only when the family revocation actually revoked at least one active session, so replaying an already-dead cookie does not create duplicate audit rows.
- **Consequences:**
  - _Positive:_ Stolen-token replay is detected and containable per device family; logout-all, per-device revocation, and password-change revocation are natural. Normal multi-tab use is protected by client serialization without weakening server-side strictness.
  - _Negative:_ A client that bypasses serialization and issues concurrent refreshes can still invalidate one chain (resolved by re-login); the strict server behavior is intentional. Tokens must never be logged.

---

### ADR-025: MFA Secrets Encrypted at Rest (AES-256-GCM)

- **Status:** Approved
- **Context:** Phase 0 retained `users.mfa_secret` as `VARCHAR(255)`; the Phase 2 review flagged plaintext storage. The Phase 3 authorization requires documented application-level encryption and key management.
- **Decision:** TOTP secrets (otplib) are encrypted at rest with **AES-256-GCM** using a 256-bit key supplied via `MFA_ENCRYPTION_KEY` (base64, 32 bytes) from the environment; never committed. Ciphertext layout: `v1:<iv-b64>:<authTag-b64>:<ciphertext-b64>`. The `users.mfa_secret` column therefore never contains a plaintext secret, and `mfa_enabled` distinguishes pending enrollment (`secret` set, flag false) from active MFA. Key management: rotate by re-encrypting on read (dual-key support `MFA_ENCRYPTION_KEY` / `MFA_ENCRYPTION_KEY_PREVIOUS`); secrets never logged. API.md-specified endpoints `/auth/mfa/setup` and `/auth/mfa/verify` activate MFA; login issues a short-lived MFA challenge token when `mfa_enabled`.
- **Consequences:**
  - _Positive:_ Database dump exposure does not expose TOTP seeds; enrollment state machine is explicit.
  - _Negative:_ Key loss disables MFA for affected users (documented break-glass: revoke secrets and force re-enrollment).

---

### ADR-026: Provider-Independent Email Delivery with Dev Sink Guard

- **Status:** Approved
- **Context:** Phase 3 must send verification and password-reset emails; no real provider credentials exist in this environment, and fake delivery must never silently become production behavior.
- **Decision:** A `MailerService` depends on a narrow `EmailPort` interface (`sendVerificationEmail`, `sendPasswordResetEmail`). Adapters: **dev-sink** (default; renders the email as structured JSON to the log stream with an explicit `DEV SINK` marker and writes the message to a local file — tokens are visible in local dev only) and **SMTP** (nodemailer, selected by `EMAIL_PROVIDER=smtp` + `SMTP_*` env). Guard: **production boot fails if `EMAIL_PROVIDER=dev-sink`**. Outbox-based delivery (FR-018) replaces direct sends in Phase 7+.
- **Consequences:**
  - _Positive:_ Clear, auditable dev behavior; provider integration is a configuration change, not a code change.
  - _Negative:_ SMTP deliverability/reputation remains an operational concern for later phases.

---

### ADR-027: Append-Only Ledger Enforcement via Database Triggers (FR-021)

- **Status:** Approved
- **Context:** Phase 0 §1.4 requires immutable `audit_events` and `stock_movements`; TRACEABILITY FR-021 (Phase 3) requires verification that "the DB user cannot update/delete" audit rows. Phase 2 review classified missing DB-level protection as High.
- **Decision:** Database `BEFORE UPDATE OR DELETE` triggers on `audit_events` and `stock_movements` raise an exception, making the ledgers append-only for **every** database role, independent of grants. Least-privilege role separation (dedicated runtime DB user without DELETE privileges) remains a deployment hardening item for Phase 10.
- **Consequences:**
  - _Positive:_ Tamper-evidence is testable in integration tests and holds even under superuser application connections.
  - _Negative:_ Legitimate administrative corrections require a documented exception path (future archiving job runs under an explicit `session_replication_role` guard in Phase 10).

---

### ADR-028: Degraded Readiness Uses the Standard Error Envelope

- **Status:** Approved (resolves Phase 2 review finding)
- **Context:** `/api/v1/health/ready` returned HTTP 503 with a `success: true` envelope — inconsistent with the `ApiErrorResponse` convention.
- **Decision:** Degraded readiness returns the standard error envelope (`success: false`, `error: "Service Unavailable"`, component statuses in the message, correlation id preserved). A regression test locks this behavior.
- **Consequences:** Probe semantics unchanged for orchestrators (HTTP status drives routing); clients get one consistent error shape.

---

### ADR-029: No Seeded Bootstrap Admin; Staff Provisioning in Phase 4

- **Status:** Approved
- **Context:** Phase 3 registration creates CUSTOMER accounts only. The approved Phase 2 seed is intentionally user-less, and staff provisioning (FR-019) spans Phases 3–9 with no defined flow yet. Phase 3 tests require staff accounts.
- **Decision:** The seed remains user-less. Staff accounts for development and testing are created programmatically (tests / local SQL by developers). A production-grade staff provisioning and invitation flow is a Phase 4 deliverable. No bootstrap-admin-from-env shortcut is added in Phase 3 to avoid introducing unreviewed credential paths.
- **Consequences:**
  - _Positive:_ No hidden credential path in the seed; Phase 2 approved behavior preserved.
  - _Negative:_ Until Phase 4, staff accounts cannot be created through the API; local development of admin UIs requires manual SQL.

---

### ADR-030: First Staff Administrator Bootstrap via One-Time CLI

- **Status:** Proposed — Awaiting Owner Approval
- **Context:** ADR-029 keeps the seed user-less and assigns production staff provisioning to Phase 4. Staff administration endpoints require `users:manage`, which only `SUPER_ADMIN` holds. A fresh database therefore has no principal who can create the first staff invitation. Manual SQL is not an acceptable production bootstrap, and seeding credentials or reading an administrator password from environment variables would reintroduce the hidden credential path ADR-029 rejects.
- **Decision:** Add a reviewed, explicit one-time bootstrap command (for example `pnpm --filter @veyora/api staff:bootstrap`) that:
  - refuses to run if any active `SUPER_ADMIN` already exists;
  - requires interactive confirmation and never reads a password from an environment variable or command-line flag;
  - creates exactly one email-verified `SUPER_ADMIN` with an Argon2id password hash, `isActive = true`, and no pre-enabled MFA;
  - writes a `STAFF_BOOTSTRAP_ADMIN_CREATED` audit event with actor type `SYSTEM`;
  - never prints a password, token, or secret.

The bootstrapped account is subject to the existing mandatory-MFA gate on first login. All subsequent staff accounts are created only through the invitation flow.

- **Alternatives Considered:**
  1. Seeded administrator or administrator-from-environment: rejected; conflicts with ADR-029.
  2. First registered user becomes `SUPER_ADMIN`: rejected; privilege-escalation risk.
  3. Permanent manual SQL bootstrap: rejected; error-prone and not production-grade.
  4. CLI-generated one-time invitation instead of direct account creation: viable, but adds a second token-acceptance path and is deferred unless the direct CLI is rejected during review.
- **Consequences:**
  - _Positive:_ Fresh deployments can be bootstrapped without seeded credentials; the bootstrap is explicit, one-time, and auditable.
  - _Negative:_ Operators need shell access to the API runtime for initial provisioning; this must be documented in `DEPLOYMENT.md`.
