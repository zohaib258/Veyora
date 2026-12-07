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

### Vercel setup for the current application

Use separate Vercel projects linked to this repository with roots `apps/web` (Next.js) and `apps/api` (NestJS). Keep production and preview databases, Redis, mail credentials, and signing secrets separate.

The checked-in `vercel.json` files select the framework presets and build each app with its workspace dependencies. Choose Node.js 24, enable source files outside the Root Directory, and set `ENABLE_EXPERIMENTAL_COREPACK=1` in both projects so Vercel uses the pnpm version pinned by the workspace. Leave install-command overrides off. Keep provider credentials in Vercel's environment settings, scoped to the intended deployment environment. [Vercel package manager settings](https://vercel.com/docs/package-managers)

| Project  | Runtime settings                                                                                                                                                                                                                                                                                        |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Web      | `VEYORA_API_ORIGIN` is the HTTPS API origin, without a path. Set `NEXT_PUBLIC_API_URL=/api/v1`. Next.js forwards browser API requests through the storefront origin so session and CSRF cookies remain accessible there. Server-rendered catalogue requests use the API directly.                       |
| API      | Set managed `DATABASE_URL`, `DIRECT_URL` for migrations, `REDIS_URL`, `JWT_ACCESS_SECRET`, and `MFA_ENCRYPTION_KEY`. Use the exact HTTPS storefront origin for `WEB_BASE_URL` and include each approved storefront origin explicitly in `CORS_ORIGINS`.                                                 |
| API mail | Set `EMAIL_PROVIDER=smtp`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD`, and `MAIL_FROM`. Use the relay's authenticated submission port and verify the sender domain with the provider. Use port 587 with STARTTLS or port 465 with implicit TLS as specified by the provider. |

For a new hosted database, verify the direct target and apply existing migrations and reference data through the reviewed release procedure. Use `GET /api/v1/health/ready` to check the deployed API's PostgreSQL and Redis connections and IAM reference data before signing up.

### Transactional email launch checks

1. Verify a dedicated sending domain or subdomain at your selected provider and add its required DNS records. Use an address on that verified domain in `MAIL_FROM`. For Resend, set `SMTP_HOST=smtp.resend.com`, `SMTP_PORT=465`, `SMTP_SECURE=true`, and `SMTP_USER=resend`. Store a sending key as `SMTP_PASSWORD`. [Resend SMTP settings](https://resend.com/docs/send-with-smtp)
2. For a connection-only check, set the same SMTP settings in a dedicated PowerShell session and run `pnpm.cmd --filter @veyora/api... run build` followed by `pnpm.cmd --filter @veyora/api run smtp:check`. The check authenticates without sending a message. Failures report a sanitized SMTP error code and, when present, a numeric relay response. Run the full inbox checks from the hosted storefront because this command does not verify delivery or link routing.
3. In Preview, register a customer account using a test inbox. Confirm the verification message arrives and opens the Preview storefront. Verify the account, sign in, exercise session refresh and test password reset. If Preview is protected, give the test recipient authorized access to the Preview site.
4. Provision the first hosted Super Admin. Have that administrator sign in with MFA and invite a test manager or admin. Confirm the invitation arrives, accept the one-time link, enroll MFA and check the assigned permissions. Repeat the inbox checks with test addresses against Production before enabling customer traffic.

### First hosted Super Admin

Register the operator account on the hosted storefront, confirm its email and enroll MFA. Then run the operator command from the repository root, in a dedicated PowerShell session. Use the direct managed PostgreSQL URL for the same environment and enter it only at the masked prompt. The target is the database hostname, port and database name without credentials.

```powershell
$env:VEYORA_HOSTED_DB_TARGET = Read-Host 'Hosted database target in host:port/database format'
$hostedDb = Read-Host 'Hosted direct PostgreSQL URL' -AsSecureString
$env:VEYORA_HOSTED_DIRECT_URL = ([pscredential]::new('veyora-hosted-db', $hostedDb)).GetNetworkCredential().Password
Remove-Variable hostedDb
try {
    node apps/api/scripts/bootstrap-hosted-admin.mjs --email (Read-Host 'Verified operator email')
} finally {
    Remove-Item Env:VEYORA_HOSTED_DIRECT_URL, Env:VEYORA_HOSTED_DB_TARGET
}
```

The command compares the exact target before connecting and verifies the PostgreSQL TLS certificate. It uses the existing one-time role lock and audit gate, revokes the operator's sessions, and requires them to sign in again with MFA. The development browser setup stays restricted to the local database.

### Gmail for a development inbox test

1. Use a Gmail test sender with Google 2-Step Verification and create a dedicated App Password. Keep it in local environment settings or a secret store. Never copy it into a commit, a ticket, or a chat message.
2. Keep the root `.env` on the dev sink. In the PowerShell session dedicated to this test, set `EMAIL_PROVIDER=smtp`, `SMTP_HOST=smtp.gmail.com`, `SMTP_PORT=587`, `SMTP_SECURE=false`, and `SMTP_USER` to the test Gmail address. Enter the App Password as `SMTP_PASSWORD` without displaying it, and use the same Gmail address in `MAIL_FROM`. The API requires STARTTLS on this port.
3. Start the API from that session with `pnpm.cmd --filter @veyora/api run dev:connected` after stopping the development API already using its port. Register a separate test account with an inbox you can access, confirm the verification message arrived, and open its link. Relay acceptance alone does not verify inbox delivery. Close the test session afterwards and return to the normal local startup. Use a verified transactional sender for live traffic.

[Google App Password documentation](https://support.google.com/accounts/answer/185833)

### Pay at pickup

The API can accept Pakistan pickup orders when both `CHECKOUT_PICKUP_ADDRESS` and `CHECKOUT_PICKUP_WAREHOUSE_CODE` are configured. Use the real customer-facing collection address and an active warehouse that can hand over the items. Checkout reserves only that warehouse's stock. The customer pays at the location. Staff use **Complete pickup** to confirm payment and handover, which records the sale and decrements stock in one transaction.

Leave both variables unset until staff can handle pickup orders. Preview acceptance should include an order, cancellation, payment and handover, and inventory reconciliation. Online payment verification, courier fulfillment, and refunds remain separate launch gates.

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
