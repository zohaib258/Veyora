# Veyora Architecture Specification (HLD & LLD)

**Document Version:** 1.2 (Architecture Baseline)  
**Status:** Approved by Owner / Ready for Phase 0 Review  
**Pattern:** Modular Monolith (TypeScript Monorepo)  
**Web & Edge Tier:** Next.js (App Router) on Vercel  
**API & Domain Tier:** NestJS REST API with Dependency Injection  
**Data Tier:** Managed PostgreSQL (Prisma ORM) + Managed Redis (BullMQ Queues)

---

## 1. Architectural Principles & System Goals

The architecture of Veyora is guided by six core engineering principles:

1. **Modular Monolith over Microservices:** Eliminates distributed network latency, distributed transactions (2PC), and complex operational overhead while preserving strict domain boundaries and independent module testability.
2. **Stateless Compute:** All Next.js and NestJS application nodes remain 100% stateless. Shared session state, ephemeral cache, and job queues reside in managed Redis.
3. **Data Integrity First:** Financial numbers are stored in integer minor units (`BIGINT`). Inventory decrements use atomic transactional locking. Event publishing uses the **Transactional Outbox Pattern** to prevent dual-write inconsistencies.
4. **Provider-Neutral Abstractions:** External systems (payment gateways, courier APIs, SMS gateways, media storage) are isolated behind generic domain interfaces (`IPaymentProvider`, `ICourierProvider`, `ISmsService`, `IStorageService`).
5. **Zero Trust Security:** Strict server-side authorization on every endpoint, cryptographic verification of external webhooks, and mandatory administrative MFA.
6. **International Extensibility:** Native multi-currency, multi-market, multi-warehouse, and bidirectional RTL layout support built into the foundational data contracts.

---

## 2. High-Level Architecture (HLD)

### 2.1 System Context Diagram (C4 Level 1)

```mermaid
graph TD
    Shopper["Shopper (Guest / Customer)"] -->|HTTPS / WAF| VercelEdge["Vercel Edge Network (Global CDN / DNS)"]
    AdminStaff["Internal Staff (Operations / Finance / Admins)"] -->|HTTPS / MFA| VercelEdge

    VercelEdge --> NextApp["Next.js Storefront & Admin Portal (apps/web)"]
    NextApp -->|REST / OpenAPI| NestAPI["NestJS Modular Monolith API (apps/api)"]

    subgraph InternalInfrastructure ["Managed Data & Worker Tier"]
        NestAPI --> MainDB[(PostgreSQL 16 Primary)]
        NestAPI --> Redis[(Managed Redis - Cache & Locks)]
        NestAPI --> BullQueue[(BullMQ Background Queues)]
        BullQueue --> Workers["Asynchronous Background Workers"]
        Workers --> MainDB
    end

    subgraph ExternalEcosystem ["External Services & Gateways"]
        Workers --> SafepayGW["Safepay Card Gateway"]
        Workers --> JazzCashGW["JazzCash MWallet API"]
        Workers --> EasypaisaGW["Easypaisa MA Platform"]
        Workers --> NayaPayGW["NayaPay Arc Gateway"]
        Workers --> TCSCouriers["TCS Express Logistics"]
        Workers --> LeopardsCouriers["Leopards Courier API"]
        Workers --> TraxCouriers["Trax Logistics Gateway"]
        Workers --> SMSGateway["Pakistani SMS Gateway (OTP)"]
        Workers --> EmailGateway["SendGrid / SMTPS Engine"]
        NextApp & NestAPI --> ObjectStorage[("S3-Compatible Object Store + CDN")]
    end
```

### 2.2 Container Topology (C4 Level 2)

```mermaid
graph TD
    subgraph ClientLayer ["Client Layer"]
        Browser["Desktop & Mobile Browsers"]
    end

    subgraph VercelPlatform ["Vercel Hosting Platform"]
        EdgeRouting["Vercel Edge Middleware (Geo-Routing / Auth Check)"]
        SSRStorefront["Next.js SSR & React Server Components"]
        APIProxy["Next.js API Route Handlers / Reverse Proxy"]
    end

    subgraph ApplicationServer ["NestJS Application Monolith"]
        APIGateway["NestJS HTTP Pipeline (Global Guards, Pipes, Interceptors)"]

        subgraph DomainModules ["Domain Modules"]
            IAM["Identity & Access (IAM)"]
            Catalog["Catalog & Sizing"]
            Pricing["Pricing & Tax Engine"]
            Cart["Cart & Wishlist"]
            Checkout["Checkout Engine"]
            Orders["Order Management (OMS)"]
            Inventory["Inventory & Warehousing"]
            Payments["Payments Hub"]
            Shipping["Logistics & Fleet"]
            Returns["Returns & Exchanges (RMA)"]
            Promotions["Promotions & Coupons"]
            Notifications["Notifications Dispatcher"]
            Audit["Audit & Observability"]
        end
    end

    subgraph PersistenceLayer ["Persistence & Queue Layer"]
        OutboxTable[("outbox_events Table")]
        PG[(PostgreSQL Database)]
        RedisInstance[(Redis Instance)]
    end

    Browser --> EdgeRouting
    EdgeRouting --> SSRStorefront
    SSRStorefront --> APIProxy
    APIProxy --> APIGateway

    APIGateway --> DomainModules
    DomainModules --> PG
    DomainModules --> OutboxTable
    OutboxTable -.->|Outbox Poller / Relay| RedisInstance
    RedisInstance --> DomainModules
```

---

## 3. Monorepo Structure & Module Boundaries

The project is organized as a unified TypeScript monorepo:

```
veyora/
├── apps/
│   ├── web/                    # Next.js 14+ (App Router) Storefront & Admin Portal
│   │   ├── src/
│   │   │   ├── app/            # Route groups: (storefront), (admin), (auth)
│   │   │   ├── components/     # UI design system & Tailwind CSS components
│   │   │   ├── hooks/          # Client-side React hooks
│   │   │   └── lib/            # API client SDK & state management
│   │   └── package.json
│   └── api/                    # NestJS Modular Monolith REST API
│       ├── src/
│       │   ├── modules/        # Decoupled domain modules
│       │   │   ├── iam/
│       │   │   ├── catalog/
│       │   │   ├── pricing/
│       │   │   ├── cart/
│       │   │   ├── checkout/
│       │   │   ├── orders/
│       │   │   ├── inventory/
│       │   │   ├── payments/
│       │   │   ├── shipping/
│       │   │   ├── returns/
│       │   │   ├── promotions/
│       │   │   ├── notifications/
│       │   │   └── audit/
│       │   ├── common/         # Global filters, decorators, interceptors
│       │   └── main.ts         # NestJS bootstrap entry point
│       └── package.json
├── packages/
│   ├── contracts/              # Shared API request/response DTOs, Zod schemas
│   ├── types/                  # Shared TypeScript interfaces, enums, domain types
│   ├── database/               # Prisma schema, migrations, and seed scripts
│   └── config/                 # Shared ESLint, Prettier, and TypeScript configs
├── docs/                       # Formal architecture documentation
└── package.json                # Root package.json (pnpm / npm workspaces)
```

### Module Boundary Enforcement Rules

1. **No Circular Dependencies:** Domain modules must never directly depend on each other cyclically. Dependency direction flows downward toward shared domain services.
2. **Encapsulated Repositories:** A module may only query its own domain tables. If the `OrderModule` requires inventory checks, it calls `InventoryService.reserveStock()` via NestJS Dependency Injection, rather than executing raw SQL queries against `inventory_balances`.
3. **Shared Contracts:** All cross-boundary DTOs and API payloads must reside in `packages/contracts` to ensure complete type safety between `apps/web` and `apps/api`.

---

## 4. Low-Level Architecture (LLD) & Request Lifecycle

```mermaid
sequenceDiagram
    autonumber
    actor Customer as Customer Browser
    participant Web as Next.js Web (Vercel)
    participant API as NestJS API Gateway
    participant Guard as Auth & RBAC Guard
    participant CheckoutMod as Checkout Module
    participant InvMod as Inventory Module
    participant DB as PostgreSQL
    participant Outbox as Outbox Relay
    participant Queue as BullMQ (Redis)
    participant Worker as Background Worker

    Customer->>Web: Click "Complete Order"
    Web->>API: POST /api/v1/checkout/orders (Bearer JWT / Session)
    API->>Guard: Validate Session & Permissions
    Guard-->>API: Authorized (CustomerId: 1042)
    API->>CheckoutMod: processCheckout(dto)

    rect rgb(240, 248, 255)
        Note over CheckoutMod,DB: Database Transaction Begins
        CheckoutMod->>InvMod: reserveStock(items, warehouseId)
        InvMod->>DB: UPDATE inventory_balances SET reserved = reserved + qty WHERE ...
        DB-->>InvMod: Row Updated Successfully
        CheckoutMod->>DB: INSERT INTO orders, order_items (Commercial Snapshots)
        CheckoutMod->>DB: INSERT INTO outbox_events (OrderCreatedEvent)
        Note over CheckoutMod,DB: Database Transaction Committed
    end

    API-->>Web: 201 Created (Order Summary & Payment Instructions)
    Web-->>Customer: Display Order Confirmation / Payment Redirect

    par Asynchronous Processing via Outbox
        Outbox->>DB: Poll PENDING outbox_events
        Outbox->>Queue: Push job "order.created"
        Outbox->>DB: Mark outbox_events as PUBLISHED
        Queue->>Worker: Consume "order.created" job
        Worker->>Worker: Dispatch Transactional Email / SMS OTP
    end
```

---

## 5. Domain Communication & Transactional Outbox Pattern

To maintain strong consistency without distributed transaction managers, Veyora enforces the **Transactional Outbox Pattern**:

```mermaid
graph TD
    subgraph NestJSTransaction ["Atomic SQL Transaction (PostgreSQL)"]
        Action1["1. Create / Update Business Entity (e.g. Orders / Payments)"]
        Action2["2. Insert Event into outbox_events Table"]
        Action1 --- Action2
    end

    subgraph OutboxProcessor ["Outbox Background Relay (NestJS Cron / Poller)"]
        Poller["Poller reads PENDING events (SELECT FOR UPDATE SKIP LOCKED)"]
        Poller --> RedisQueue["Push Job to BullMQ Queue (Redis)"]
        RedisQueue --> MarkPublished["Update outbox_events SET status = 'PUBLISHED'"]
    end

    subgraph BullMQWorkers ["Asynchronous Job Consumers"]
        RedisQueue --> Job1["Payment Webhook Worker"]
        RedisQueue --> Job2["Courier Dispatch Worker"]
        RedisQueue --> Job3["Email / SMS Notification Worker"]
    end
```

### Outbox Schema Contract

- `id`: UUID (Primary Key)
- `aggregate_type`: VARCHAR(50) (e.g., `'ORDER'`, `'PAYMENT'`, `'SHIPMENT'`)
- `aggregate_id`: VARCHAR(100) (Entity ID)
- `event_type`: VARCHAR(100) (e.g., `'order.placed'`, `'payment.captured'`)
- `payload`: JSONB (Complete event payload)
- `status`: VARCHAR(20) (`'PENDING'`, `'PUBLISHED'`, `'FAILED'`)
- `retry_count`: INT (Default: 0)
- `created_at`: TIMESTAMP WITH TIME ZONE
- `processed_at`: TIMESTAMP WITH TIME ZONE (Nullable)

---

## 6. Failure Boundaries & Resilience Architecture

| Failure Scenario                                        | Boundary / Component Impacted | Mitigation & Resilience Strategy                                                                                                                                |
| :------------------------------------------------------ | :---------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Payment Gateway Outage (e.g. Safepay/JazzCash down)** | Payment Adapter Module        | Circuit breaker trips after 3 consecutive connection timeouts. Checkout gracefully offers alternative payment methods (e.g. Bank Transfer or COD).              |
| **High Concurrent Flash-Sale Checkout**                 | Inventory & Checkout Modules  | Atomic SQL row-level locking rejects requests attempting to reserve depleted stock. Zero deadlocks due to deterministic primary key sorting before acquisition. |
| **Courier API Downtime (e.g. TCS/Trax API offline)**    | Shipping Module               | Orders remain in `PACKED` state. Courier dispatch jobs retry with exponential backoff (BullMQ backoff strategy: 5 retries over 2 hours).                        |
| **SMS Gateway Failure (COD OTP delayed)**               | Notification Module           | Secondary SMS route fallback; resend OTP button enabled with 60-second cooldown timer.                                                                          |
| **Database Network Blip**                               | API Data Layer                | Prisma client connection pooling with automated retry on transient connection errors (max 3 retries, 500ms jitter).                                             |
| **Redis Cache Eviction**                                | Application Read Layer        | Cache-aside pattern. If Redis is unavailable, API falls back to read-committed PostgreSQL queries without crashing.                                             |

---

## 7. Technology Stack Specifications

| Layer                      | Selected Technology                        | Version / Specification    | Rationale & Trade-offs                                                                                         |
| :------------------------- | :----------------------------------------- | :------------------------- | :------------------------------------------------------------------------------------------------------------- |
| **Frontend Framework**     | **Next.js**                                | 14.2+ (App Router)         | Server-Side Rendering (SSR), React Server Components, native Vercel optimization, built-in image optimization. |
| **Frontend Styling**       | **Tailwind CSS**                           | 3.4+ with RTL Plugin       | Utility-first CSS, zero runtime overhead, built-in bidirectional styling (`rtl:` / `ltr:`).                    |
| **Backend Framework**      | **NestJS**                                 | 10.3+                      | Enterprise TypeScript architecture, dependency injection, modular structure, OpenAPI generation.               |
| **Programming Language**   | **TypeScript**                             | 5.4+ (Strict Mode)         | End-to-end type safety between frontend, backend, and database schema.                                         |
| **Database**               | **PostgreSQL**                             | 16+                        | ACID compliance, JSONB document support, robust row-level locking, rich indexing.                              |
| **ORM / Migration Engine** | **Prisma**                                 | 5.14+                      | Type-safe query builder, declarative schema definitions, automated reversible migrations.                      |
| **Cache & Job Queues**     | **Redis + BullMQ**                         | Redis 7+ / BullMQ 5+       | High-throughput distributed in-memory cache, rate limiting, and reliable queue processing.                     |
| **Hosting & CDN**          | **Vercel**                                 | Serverless / Edge Platform | Global low-latency CDN, automatic preview deployments, zero server management overhead.                        |
| **Object Storage**         | **S3-Compatible (Cloudflare R2 / AWS S3)** | Cloudflare R2              | Zero egress fees for high-resolution fashion product imagery and customer bank slips.                          |
| **Package Manager**        | **pnpm**                                   | 9.0+                       | Fast, disk-efficient workspace management for monorepo development.                                            |
