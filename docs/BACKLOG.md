# Veyora Engineering Backlog

**Document Version:** 1.0 (Phase 4 Stage 1)
**Last Updated:** 2026-11-19
**Owner:** Repository Owner

This backlog records approved deferrals and mandatory release blockers. Items in this file do not block Phase 4 development unless explicitly stated, but no item marked **Production Blocker** may remain open when Veyora is declared production-ready or deployed for real customers.

**Status key:** `Open` · `In Progress` · `Blocked` · `Done`

---

## 1. Mandatory Production Blockers

### SEC-001 — CSRF Enforcement and Login-CSRF Prevention

- **Status:** Implemented for IAM routes and verified in the API integration suite. Historical findings follow.
- **Origin:** Phase 3 closure review at commit `404a0e8`.
- **Evidence:**
  - `apps/api/src/iam/auth-cookies.ts:36-42` sets `veyora_csrf` to the static value `'1'`.
  - `apps/api/src/iam/iam.constants.ts:22` defines `CSRF_HEADER_NAME`, but no API or web code reads or sends it.
  - `apps/api/src/iam/controllers/auth.controller.ts` processes `/auth/refresh` and `/auth/logout` without a CSRF or Origin check.
  - `apps/web/src/lib/api.ts` sends `credentials: 'include'` but no CSRF header.
  - The CSRF cookie is scoped to `Path=/api/v1/auth`, so storefront JavaScript cannot read it.
  - No server-side `Origin`/`Referer` validation exists; CORS is the only origin control.
  - Nest's default `urlencoded` body parser remains enabled, so cross-site form posts can reach public auth endpoints.
- **Required work:**
  1. Replace the static CSRF value with a cryptographically random token (at least 256 bits), rotated with the refresh token.
  2. Make the token readable by the first-party client under the approved deployment topology, or return it through an equivalent same-origin bootstrap mechanism.
  3. Add server-side `Origin`/`Referer` allow-list validation for unsafe methods and reject simple form encodings on JSON auth endpoints.
  4. Validate CSRF and Origin **before** calling `SessionService.rotate`.
  5. Update the web client to send the CSRF header on refresh/logout and refresh its copy after rotation.
  6. Add tests for missing/mismatched CSRF, missing/mismatched Origin, form-encoded login rejection, and CSRF failure without token consumption, family revocation, or duplicate reuse audits.
- **Constraints:** Do not weaken refresh-token rotation or reuse detection. A CSRF failure must not consume the refresh token, revoke the session family, write a reuse-detection audit event, or clear the refresh cookie.
- **Blocks:** Production readiness/deployment only; Phase 4 development may proceed.
- **Reference:** `docs/SECURITY.md` §4.5, `docs/API.md` §3.1 Security Notes.

### SEC-002 — Production CORS Fail-Closed Validation

- **Status:** Production allow-list validation implemented. HTTP boot coverage pending.
- **Origin:** Phase 3 closure review at commit `404a0e8`.
- **Evidence:** `apps/api/src/app.setup.ts:64-73` falls back to `origin: true` when `CORS_ORIGINS` is empty while `credentials: true` is enabled. `apps/api/src/config/env.validation.ts:54-55` describes this as development-only but does not enforce it.
- **Required work:**
  1. Fail application startup in production when `CORS_ORIGINS` is missing or empty.
  2. Keep an explicit, documented development/test fallback only outside production.
  3. Add environment-validation and boot tests for the production failure path.
  4. Update `docs/API.md` and `docs/SECURITY.md` to match the enforced behavior.
- **Blocks:** Production readiness/deployment only; Phase 4 development may proceed.

---

## 2. Deferred Phase 3 Functional Items

### BL-001 — Populate `lastLoginAt`

- **Status:** Open
- **Priority:** Important
- **Evidence:** `packages/database/prisma/schema.prisma:43` defines `lastLoginAt`; no application code writes or exposes it.
- **Required work:**
  1. Update the successful authentication path in `AuthService.issueTokensForUser()` (`apps/api/src/iam/services/auth.service.ts:503-521`) so both password-only login and post-MFA login set the timestamp.
  2. Do **not** set it after the password step for MFA-enabled users, on failed login, lockout, refresh, or logout.
  3. Prefer an atomic session-create plus timestamp update, or document the chosen failure behavior.
  4. Add regression tests for successful login, MFA password step, MFA success, failed password, refresh, and logout.
- **Notes:** This is an operational/security signal, not a Phase 4 dependency.

### BL-002 — Phase 3 Documentation Reconciliation

- **Status:** Open
- **Priority:** Minor
- **Evidence:**
  - `apps/api/src/iam/auth-cookies.ts` still describes the CSRF cookie as enabling a double-submit check, while enforcement is absent and tracked under `SEC-001`.
  - `docs/IMPLEMENTATION_PLAN.md` now distinguishes the Phase 3 closure counts (30/30 unit, 34/34 integration) from the current full-suite run (44/44 unit, 42/42 integration, including Phase 4 Stage 2 schema tests).
  - `docs/SECURITY.md` and `docs/API.md` now describe CSRF enforcement as pending rather than active.
- **Required work:** Align the `auth-cookies.ts` header comment when `SEC-001` is implemented. Keep historical exit-gate counts distinct from current full-suite counts in future updates.
- **Notes:** Count/status/CSRF documentation reconciliation was completed during Phase 4 Stage 3; the source comment remains until CSRF enforcement lands.

### BL-003 — Decide the Unverified-Account Login Policy

- **Status:** Open — Decision Required
- **Priority:** Minor
- **Evidence:** Registration sets `isEmailVerified=false`, but `AuthService.login()` does not block unverified accounts. The SRS does not explicitly state whether verification is a login gate or only an advisory/checkout requirement.
- **Required work:** Record the intended policy in `docs/SECURITY.md` or `docs/API.md`. If verification is a login gate, enforce it server-side and add tests; otherwise document why unverified login is allowed.

---

## 3. Phase 4 Follow-Ups & Open Decisions

- **ADR-030 (Proposed):** The one-time first-`SUPER_ADMIN` bootstrap CLI requires owner approval before Stage 4 implementation. The alternative is a documented operator SQL bootstrap, which is not recommended.
- **Catalogue scale:** Seven of 1,000 complete styles are imported. Remaining counts are 249 men's clothing, 299 women's clothing, 149 kidswear, 99 footwear, 99 accessories, 49 bags and 49 seasonal or lifestyle. The acceptance command fails until these counts and the stock floor are met.
- **Media lifecycle:** Draft galleries support upload, replacement and retirement with durable URLs. Backup and export for managed binaries and hosted storage planning remain open. Retired links and managed blobs are retained to preserve catalogue history.

---

## 4. Release Rule

Veyora must not be declared production-ready, deployed for real customers, or have production DNS/payment credentials activated until:

1. `SEC-001` is implemented and tested.
2. `SEC-002` is implemented and tested.
3. The full project gates pass: unit tests, integration tests, typecheck, lint, format check, and production build.
4. Manual authentication regression covers login, MFA, refresh rotation, reuse detection, logout, multiple tabs, and session revocation.
