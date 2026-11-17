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

Every protected endpoint in the NestJS API is guarded by `@Roles(Role.XYZ)` and validated by `RolesGuard`:

```typescript
// packages/contracts/src/iam/roles.enum.ts

export enum Role {
  SUPER_ADMIN = 'SUPER_ADMIN',
  STORE_ADMIN = 'STORE_ADMIN',
  CATALOG_MANAGER = 'CATALOG_MANAGER',
  INVENTORY_MANAGER = 'INVENTORY_MANAGER',
  ORDER_MANAGER = 'ORDER_MANAGER',
  FINANCE_MANAGER = 'FINANCE_MANAGER',
  SUPPORT_AGENT = 'SUPPORT_AGENT',
  DELIVERY_MANAGER = 'DELIVERY_MANAGER',
  CUSTOMER = 'CUSTOMER',
  GUEST = 'GUEST',
}
```

### Granular Staff Access Rules

- **Super Admin:** Global system rights; only role authorized to assign roles or alter market enablement.
- **Finance Manager:** Full access to payment transaction ledger, manual bank transfer verification, and refund approvals. Zero permission to modify catalog or delete customer records.
- **Order Manager:** Can transition orders through the fulfillment lifecycle (`CONFIRMED` -> `PACKED` -> `SHIPPED`), view shipping labels, and initiate RMA. No access to financial bank slip approvals.
- **Catalog Manager:** CRUD access to products, variants, size charts, and media assets. No access to customer PII or order histories.
- **Support Agent:** Read-only access to customer profiles and orders; can submit RMA requests on customer behalf, but cannot directly issue financial refunds.

---

## 4. Cryptographic Standards & Secret Management

1. **Password Hashing:** Argon2id (memory cost: 19,456 KB, iterations: 2, parallelism: 1).
2. **Session Tokens:**
   - **Access Token:** Short-lived JWT (15-minute TTL) signed with HMAC-SHA256 (`HS256`) or RSA (`RS256`).
   - **Refresh Token:** High-entropy random token (256-bit) stored as an `HttpOnly`, `Secure`, `SameSite=Strict` cookie with a 7-day TTL, rotated on every usage.
3. **Environment Secrets:**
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
