# Veyora Security Architecture & Threat Model

**Document Version:** 1.2 (Security Baseline)  
**Standard:** OWASP Top 10 (2021), PCI-DSS v4.0 (SAQ A Scope), STRIDE Threat Modeling  
**Compliance Targets:** GDPR (UK/EU), PDPL (Saudi Arabia), PECA (Pakistan)  
**Date:** November 2026

---

## 1. Security Architecture Principles

1. **Least Privilege & Deny by Default:** Every API endpoint is private and unauthenticated by default unless explicitly decorated with `@Public()`. Every authenticated user operates with the minimum set of permissions required for their assigned role.
2. **Zero Cardholder Data Environment (PCI-DSS SAQ A):** No raw primary account numbers (PAN), CVVs, or card expiration dates are received, processed, or stored on Veyora servers. Payment transactions are tokenized or handled via hosted provider checkouts.
3. **Defense in Depth:** Security controls are enforced across multiple layers: Edge (WAF, rate limiting), Application (DTO validation, RBAC guards), and Database (parameterized queries, check constraints, append-only audit tables).
4. **Non-Repudiation & Tamper-Evident Auditing:** Financially material and security-sensitive administrative actions produce immutable audit logs tagged with actor ID, IP address, user agent, and correlation ID.

---

## 2. STRIDE Threat Model & Mitigations

```mermaid
graph TD
    Attacker["External Threat Actor / Malicious User"]

    subgraph STRIDEThreats ["Identified Threat Vectors"]
        T1["Spoofing: Fake Payment Webhooks / Phished Staff Logins"]
        T2["Tampering: Manipulating Prices / Altering Cart Currencies"]
        T3["Repudiation: Denying Placement of High-Value COD Orders"]
        T4["Information Disclosure: PII Scraping / Leaked Customer Addresses"]
        T5["Denial of Service: Flash-Sale Race Conditions / API Flooding"]
        T6["Elevation of Privilege: IDOR Access to Other Customer Orders"]
    end

    Attacker --> STRIDEThreats

    subgraph ArchitecturalDefenses ["Veyora Security Defenses"]
        D1["HMAC-SHA256 Webhook Verification & Mandatory Staff TOTP MFA"]
        D2["Server-Side Price Recalculation & Immutable Order Snapshots"]
        D3["Mandatory SMS OTP Verification for COD Orders"]
        D4["Pino Log Redaction, HTTPS/TLS 1.3, Encrypted DB Backups"]
        D5["Row-Level Locks, Redis Sliding-Window Rate Limiting"]
        D6["NestJS Resource Ownership Guards (WHERE user_id = :id)"]
    end

    T1 --> D1
    T2 --> D2
    T3 --> D3
    T4 --> D4
    T5 --> D5
    T6 --> D6
```

### Detailed Threat Analysis

| Threat Category            | Specific Threat Scenario                                                                                          | Impact Severity | Architectural Mitigation & Control                                                                                                                                                                                             |
| :------------------------- | :---------------------------------------------------------------------------------------------------------------- | :-------------: | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Spoofing**               | Attacker sends crafted POST request to `/api/v1/payments/webhooks/safepay` with fake payment success payload.     |  **Critical**   | 1. Verify provider HMAC-SHA256 signature against webhook secret.<br>2. Enforce timestamp freshness check (reject if drift > 300s).<br>3. Deduplicate events via unique database index on `(provider_name, provider_event_id)`. |
| **Spoofing**               | Attacker brute-forces or phishes administrative credentials.                                                      |    **High**     | 1. Mandatory TOTP-based Multi-Factor Authentication (MFA) for all internal staff.<br>2. Account lockout after 5 consecutive failed login attempts within 15 minutes.                                                           |
| **Tampering**              | Customer modifies JSON payload in browser to buy a 25,000 PKR jacket for 250 PKR.                                 |  **Critical**   | Zero client price trust. All line item amounts are recalculated server-side from active market price lists. Confirmed orders freeze prices immutably in DB.                                                                    |
| **Repudiation**            | Customer places multiple high-value COD orders, then denies ordering upon delivery, causing heavy courier losses. |    **High**     | 1. Mandatory SMS OTP phone verification before order creation.<br>2. 25,000 PKR order ceiling on COD.<br>3. Automated blacklist on customer phone numbers with 2 repeat delivery refusals.                                     |
| **Information Disclosure** | Application logs dump complete customer addresses, phone numbers, or authentication tokens.                       |   **Medium**    | Automated log redaction using custom Pino serializers. PII fields (`phone_number`, `email`, `address_line_1`, `password`, `token`) are masked (`***REDACTED***`).                                                              |
| **Denial of Service**      | Bot script executes concurrent checkout requests on the final remaining stock of a limited-edition jacket.        |    **High**     | Atomic SQL conditional updates (`UPDATE ... WHERE (on_hand - reserved) >= :qty`) or row-level locks (`SELECT ... FOR UPDATE`) ensure exact reservation without overselling.                                                    |
| **Elevation of Privilege** | Authenticated customer alters order ID in `/api/v1/orders/:id` to inspect another customer's order history.       |    **High**     | NestJS ownership guards enforce tenancy checks: `WHERE id = :orderId AND customer_id = :currentUser.id`. Admins require explicit role permissions.                                                                             |

---

## 3. Role-Based Access Control (RBAC) Specification

Every API endpoint is **private by default** and requires authentication unless explicitly decorated with `@Public()`. The global guard chain runs in this order:

1. `RateLimitGuard` — Redis-backed fixed-window throttling per `(scope, IP, identity)`; responds `429` with the standard error envelope.
2. `JwtAuthGuard` — verifies the HS256 access JWT and, on every request, confirms the referenced session (`sid` claim) is still active in `user_sessions`. Revoking a session therefore invalidates already-issued access tokens immediately.
3. `PermissionsGuard` — evaluates `@RequireRoles(...)` and `@RequirePermissions(...)`; role membership comes from the signed token, while the permission matrix is resolved from `role_permissions` on every request (ADR-023), so grants/revocations take effect without re-login.

### Permission Catalog

Authorization uses a 26-entry permission catalog enforced in code via the `Permission` enum (`packages/types`), and persisted in the `permissions` / `role_permissions` tables:

| Group                 | Permissions                                                                                             |
| :-------------------- | :------------------------------------------------------------------------------------------------------ |
| Customer self-service | `profile:read-own`, `profile:update-own`, `address:manage-own`, `session:manage-own`, `orders:read-own` |
| Catalog               | `catalog:read`, `catalog:write`, `catalog:delete`                                                       |
| Inventory             | `inventory:read`, `inventory:write`, `inventory:adjust`                                                 |
| Orders                | `orders:read`, `orders:write`                                                                           |
| Payments & finance    | `payments:read`, `payments:verify`, `refunds:approve`                                                   |
| Returns               | `returns:read`, `returns:write`                                                                         |
| Shipping              | `shipping:manage`                                                                                       |
| Customers             | `customers:read`, `customers:write`                                                                     |
| Administration        | `users:manage`, `markets:manage`, `reports:read`, `audit:read`                                          |
| Account security      | `mfa:manage`                                                                                            |

The seed assigns **107 role-permission rows** across **9 roles** (`SUPER_ADMIN`, `STORE_ADMIN`, `CATALOG_MANAGER`, `INVENTORY_MANAGER`, `ORDER_MANAGER`, `FINANCE_MANAGER`, `SUPPORT_AGENT`, `DELIVERY_MANAGER`, `CUSTOMER`). `CUSTOMER` receives only self-scoped permissions plus `mfa:manage`.

Phase 4 reuses this catalog without adding permission keys: catalogue and pricing admin reads use `catalog:read`, mutations use `catalog:write`, catalogue archive/delete operations use `catalog:delete`, and staff administration uses `users:manage`.

### Granular Staff Access Rules

- **Super Admin:** Global system rights (all 26 permissions); only role authorized to assign roles or alter market enablement.
- **Store Admin:** Broad operational access (catalog write, orders, returns, shipping, customer read, reports) without refund approval, payment verification, user management or market management.
- **Finance Manager:** Access to payment transaction ledger, manual bank transfer verification, and refund approvals. Zero permission to modify catalog or delete customer records.
- **Order Manager:** Can transition orders through the fulfillment lifecycle (`CONFIRMED` -> `PACKED` -> `SHIPPED`), view shipping labels, and initiate RMA. No access to financial bank slip approvals.
- **Catalog Manager:** CRUD access to products, variants, size charts, and media assets. No access to customer PII or order histories.
- **Inventory Manager:** Stock receipts, transfers, cycle-count adjustments and read-only catalog access. No order or payment access.
- **Support Agent:** Read-only access to customer profiles and orders; can submit RMA requests on customer behalf, but cannot directly issue financial refunds.
- **Delivery Manager:** Shipment/courier/fleet operations plus order and return read access.

### Mandatory MFA Gate

Any staff user (any role other than `CUSTOMER`) without active TOTP MFA is denied every **non-exempt** permission, even if the role grants it (NFR-SEC-04). The MFA-exempt set is limited to self-service actions so staff can enroll and manage their own account:

`profile:read-own`, `profile:update-own`, `address:manage-own`, `session:manage-own`, `orders:read-own`, `mfa:manage`.

An MFA exemption never bypasses the permission check itself — the permission must still be granted. Integration tests cover both the denial without MFA and the grant with MFA enabled. Every Phase 4 catalogue, pricing, and staff-administration route uses a non-exempt permission and is therefore subject to this gate.

### Role Provisioning

No bootstrap administrator is seeded (ADR-029). Phase 4 Stage 3 defines invitation-based staff provisioning in [`API_PHASE4.md`](./API_PHASE4.md) §4: a `users:manage` holder creates a hashed, expiring, single-use invitation; acceptance atomically creates an email-verified user and assigns only roles from the centralized eight-role staff allowlist (`SUPER_ADMIN`, `STORE_ADMIN`, `CATALOG_MANAGER`, `INVENTORY_MANAGER`, `ORDER_MANAGER`, `FINANCE_MANAGER`, `SUPPORT_AGENT`, `DELIVERY_MANAGER`). `CUSTOMER` and `GUEST` are never assignable. Acceptance returns no tokens or cookies; the new staff member signs in through the normal login/MFA flow and must enroll TOTP before any non-exempt permission is granted. ADR-030's one-time bootstrap CLI remains proposed and is not implemented.

---

## 4. Cryptographic Standards & Secret Management

1. **Password Hashing:** Argon2id with memory cost 19,456 KB, time cost 2 and parallelism 1 (`@node-rs/argon2` defaults from SECURITY.md). Password policy: 10–128 characters with at least one uppercase letter, one lowercase letter and one digit. Hashes are never logged or returned by any endpoint.
2. **Access Tokens:** HS256 JWT with a 15-minute TTL. Claims: `sub` (user id), `sid` (session id), `roles` and `type: "access"`. Signed with `JWT_ACCESS_SECRET` (minimum 32 characters); verification rejects any other token type.
3. **MFA Challenge Tokens:** HS256 JWT with a 5-minute TTL and `type: "mfa-challenge"`, issued only after a correct password on an MFA-enabled account. They cannot be used as access tokens.
4. **Refresh Tokens:** Opaque 256-bit random values — **never JWTs**. Only the SHA-256 hash is stored (`user_sessions.refresh_token_hash`), so a database leak cannot be replayed. Refresh tokens are rotated on every use inside a transaction; the previous row is marked `ROTATED` and linked via `replaced_by_id`. Presenting an already-rotated token is treated as theft: when at least one session in the family is still active, the entire family is revoked (`REUSE_DETECTED`) and a `REFRESH_TOKEN_REUSE_DETECTED` audit event is written. Replaying an already-dead family is still rejected with `401` but does not create duplicate audit rows. The first-party web client serializes refresh attempts — in-tab single-flight plus cross-tab Web Locks where available — so normal multi-tab use does not trip detection. TTL is 7 days.
5. **Refresh Cookie:** `veyora_refresh` — `HttpOnly`, `Secure` (production), `SameSite=Strict`, `Path=/api/v1/auth`, 7-day `Max-Age`. The readable veyora_csrf_v2 cookie is bound to the rotating refresh token and scoped to /. Refresh and logout require the matching x-csrf-token header. The browser frontend and API must share a hostname for cookie access. A non-secret `veyora_has_session=1` hint cookie (`Path=/`, same lifetime) lets the storefront skip silent refresh on public pages when no session exists; it contains no token material and is not HttpOnly by design. Authentication `401` responses from `/auth/refresh` clear all three cookies; unrelated `5xx` errors leave them intact.
6. **Email Verification, Password Reset & Staff Invitation Tokens:** 256-bit random values delivered by email. Only SHA-256 hashes are stored in `user_tokens`, with a `purpose` (`EMAIL_VERIFICATION` 24 h, `PASSWORD_RESET` 30 min) and single-use consumption. Issuing a new token invalidates prior unconsumed tokens of the same purpose; a successful password reset also revokes every active session atomically. Staff invitation tokens use the same 256-bit/SHA-256 pattern via `staff_invitations.token_hash`, expire after 1–168 hours (default 72), rotate on resend, and are single-use at atomic acceptance.
7. **MFA Secrets:** TOTP secrets are encrypted at rest with AES-256-GCM using `MFA_ENCRYPTION_KEY` (base64, 32 bytes). Stored format is `v1:<iv>:<authTag>:<ciphertext>`. `MFA_ENCRYPTION_KEY_PREVIOUS` allows decrypt-only key rotation. Secrets are decrypted only for enrollment verification and login code checks, never returned in plaintext after enrollment.
8. **Account Lockout:** 5 consecutive failed password attempts within 15 minutes lock the account for 15 minutes. While locked, even the correct password returns `403`; a successful login after the window clears the counters. Login responses are timing-equalized for unknown emails.
9. **Rate Limiting (Redis fixed window):**

   | Scope                     | Limit | Window |
   | :------------------------ | ----: | -----: |
   | `register`                |     5 | 1 hour |
   | `login`                   |    10 |  5 min |
   | `mfa-challenge`           |    10 |  5 min |
   | `refresh`                 |    30 |  1 min |
   | `verify-email`            |    10 |  5 min |
   | `resend-verification`     |     3 | 10 min |
   | `forgot-password`         |     3 | 10 min |
   | `reset-password`          |     5 | 10 min |
   | `staff-invitation-accept` |     5 | 15 min |
   | `staff-invitation-resend` |    10 | 1 hour |
   | `public-pricing`          |   120 |  1 min |

10. **Email Delivery:** Provider-independent `EmailPort` with an SMTP adapter for production and a guarded dev sink (JSONL file) for local development. The dev sink is selected only with `EMAIL_PROVIDER=dev-sink`; application boot **fails** when `NODE_ENV=production` and the dev sink is configured (ADR-026). Email bodies are never written to application logs.
11. **Environment Secrets:**
    - Stored securely in Vercel Environment Variables and secret manager systems (e.g. AWS Secrets Manager or HashiCorp Vault).
    - Secrets are never committed to Git. The repository includes `.env.example` with sanitized placeholders.
    - Automated git hooks run secret-scanning tools (e.g. `gitleaks`) on every commit.

---

## 5. Security Testing & Verification Strategy

| Test Category                   | Target Component             | Tooling / Methodology                                         | Execution Frequency                            |
| :------------------------------ | :--------------------------- | :------------------------------------------------------------ | :--------------------------------------------- |
| **Static Code Analysis (SAST)** | All monorepo TypeScript code | SonarQube / Semgrep rules                                     | Executed on every pull request in CI pipeline. |
| **Software Composition (SCA)**  | NPM dependencies             | `pnpm audit` / Snyk / Dependabot                              | Daily automated scanning.                      |
| **Dynamic Testing (DAST)**      | REST API Endpoints           | OWASP ZAP automated baseline scans                            | Bi-weekly against staging environment.         |
| **Penetration Testing**         | Auth, Checkout, and Payments | Third-party independent pen-testers                           | Prior to Stage 1 production launch.            |
| **Concurrency Load Testing**    | Stock Reservation Engine     | k6 load scripts simulating 500 concurrent checkouts on 1 item | Milestone exit gate for Phase 7.               |

### Credentialed storefront origins

Production requires explicit HTTPS origins in `CORS_ORIGINS`. Local development defaults to http://localhost:3000. The permission guard reads database grants for protected actions.
