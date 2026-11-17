# Veyora Deployment, Infrastructure & DevOps Specification

**Document Version:** 1.2 (Deployment Baseline)  
**Web & Storefront Hosting:** Vercel (Edge CDN + Serverless / Node.js Runtime)  
**Backend API & Workers:** Vercel / Companion Container Worker (BullMQ Queues)  
**Database:** Managed PostgreSQL 16+ (e.g. Neon, Supabase, or AWS RDS) with Connection Pooling (PgBouncer)  
**Queue & Caching:** Managed Redis (Upstash Redis / Redis Cloud)  
**CI/CD Engine:** GitHub Actions

---

## 1. Production Deployment Topology

```mermaid
graph TD
    Client["Global Shoppers & Admin Staff"] --> DNS["Cloudflare / DNS & DDoS Protection"]
    DNS --> VercelEdge["Vercel Global Edge Network (CDN / Edge Middleware)"]

    subgraph VercelTier ["Vercel Compute Layer"]
        VercelEdge --> NextWeb["Next.js Web App (apps/web) - SSR & ISR"]
        NextWeb --> NestAPISvc["NestJS REST API (apps/api)"]
    end

    subgraph ManagedDataTier ["Managed Cloud Infrastructure"]
        NestAPISvc --> PgBouncer["PgBouncer Connection Pooler"]
        PgBouncer --> PostgresPrimary[("Managed PostgreSQL 16 (Primary DB)")]
        PostgresPrimary -.->|Streaming Replication| PostgresReplica[("Read Replica (Reporting / Analytics)")]

        NestAPISvc --> RedisQueue[("Managed Redis 7 (Cache & BullMQ)")]
        RedisQueue --> WorkerService["Dedicated Worker Process (BullMQ Queue Consumers)"]
        WorkerService --> PostgresPrimary
    end

    subgraph ExternalEcosystem ["External Cloud Providers"]
        NextWeb & WorkerService --> ObjectStorage[("Cloudflare R2 / S3 Object Store")]
        WorkerService --> ExtGateways["Payment Gateways (Safepay, JazzCash, etc.)"]
        WorkerService --> ExtCouriers["Courier APIs (TCS, Leopards, Trax)"]
    end
```

---

## 2. Environments & Branching Strategy

| Environment           | Branch            | Vercel Deployment Target                    | Database Instance                 | Payment Mode                   |
| :-------------------- | :---------------- | :------------------------------------------ | :-------------------------------- | :----------------------------- |
| **Development**       | `feat/*`, `fix/*` | Localhost (`http://localhost:3000`)         | Local Docker PostgreSQL / Redis   | Sandbox Credentials Only       |
| **Staging / Preview** | `develop` / PRs   | Vercel Preview Deployments (`*.vercel.app`) | Managed Staging DB (Isolated)     | Sandbox Credentials Only       |
| **Production**        | `main`            | Production Domain (`veyora.com`)            | Managed High-Availability Primary | Real Merchant Accounts (Gated) |

---

## 3. Database Connection Pooling & PgBouncer Strategy

Because Vercel serverless functions spin up and scale down rapidly, direct database connections can exhaust PostgreSQL connection limits (`max_connections`).

- **Connection Pooling:** All database connections from serverless functions route through **PgBouncer** in transaction pooling mode (`pool_mode = transaction`).
- **Prisma Configuration:** The Prisma connection URL specifies the pooler endpoint for queries and direct connection for migrations:
  ```env
  # Transaction-pooled connection for runtime queries
  DATABASE_URL="postgresql://user:password@pooler.neon.tech/veyora?pgbouncer=true&connection_limit=10"

  # Direct connection for schema migrations (Prisma CLI)
  DIRECT_URL="postgresql://user:password@db.neon.tech/veyora"
  ```

---

## 4. Background Workers & BullMQ Execution on Serverless

BullMQ requires an active event loop for continuous queue listening. To operate reliably alongside Vercel:

1. **Lightweight Dedicated Worker:** A lightweight companion container (e.g. running on Railway, Render, or Fly.io) runs `pnpm start:workers` connecting to the managed Redis instance. It processes heavy background tasks (email dispatch, SMS OTP delivery, tracking sync, payment status polling).
2. **Serverless Cron Trigger Backup:** Scheduled cron jobs (via Vercel Cron or GitHub Actions) ping `/api/v1/cron/outbox-sweep` every 60 seconds to process pending outbox events as a resilient fallback.

---

## 5. Automated CI/CD Pipeline (GitHub Actions)

```mermaid
graph LR
    Push["Git Push / Pull Request to develop/main"] --> Lint["1. pnpm lint (ESLint + Prettier)"]
    Lint --> TypeCheck["2. pnpm typecheck (Strict TypeScript)"]
    TypeCheck --> UnitTests["3. pnpm test:unit (Jest / Vitest)"]
    UnitTests --> Build["4. pnpm build (Monorepo Build Validation)"]
    Build --> MigrationCheck["5. prisma migrate diff (Schema Drift Validation)"]
    MigrationCheck --> DeployPreview["6. Vercel Preview Deployment"]
```

### GitHub Actions Workflow Specification (`.github/workflows/ci.yml`)

```yaml
name: Veyora CI Pipeline

on:
  push:
    branches: [main, develop]
  pull_request:
    branches: [main, develop]

jobs:
  validate:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v3
        with:
          version: 9
      - uses: actions/setup-node@v4
        with:
          node-version: 20
          cache: 'pnpm'

      - name: Install Dependencies
        run: pnpm install --frozen-lockfile

      - name: Code Formatting & Linting
        run: pnpm lint

      - name: Type Checking
        run: pnpm typecheck

      - name: Execute Unit & Integration Tests
        run: pnpm test

      - name: Build Monorepo Workspaces
        run: pnpm build
```

---

## 6. Backup, Disaster Recovery & Rollback Strategy

### 6.1 Database Backups & Point-In-Time-Recovery (PITR)

- **Automated Daily Snapshots:** Retained for 30 rolling days.
- **Continuous WAL Archiving (PITR):** Enables restoration to any exact second within the last 7 days.
- **Target Objectives:**
  - **Recovery Point Objective (RPO):** < 5 minutes (maximum acceptable data loss window in disaster).
  - **Recovery Time Objective (RTO):** < 60 minutes (maximum acceptable restoration downtime).
- **Backup Verification:** Bi-monthly automated restore drills to an isolated staging database.

### 6.2 Deployment Rollback Strategy

- **Web Tier Rollback (Instant):** If a production bug is identified, Vercel allows instant 1-click rollback to the previous deployment artifact via the Vercel Dashboard or CLI (`vercel rollback`), reverting traffic in under 5 seconds.
- **Database Migration Rollback:** Every Prisma migration must include a verified backward-compatible rollback script (`down.sql`). Database migrations must follow the **Expand and Contract pattern** to ensure zero-downtime rollouts.
