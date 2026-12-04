# Frontend integration handoff

## Admin frontend

The admin console uses the existing catalogue, pricing, and staff service modules. In development, these operate on mock records. Dashboard commerce figures and order rows are seeded separately. Paid revenue is grouped by currency and summed in integer minor units. The date window applies to orders, revenue, customer counts, and recent activity. Product and stock totals are current snapshots.

Settings are browser-local development preferences. The store identity and market are preview values. Notification preferences control the admin alert menu. The default stock threshold initializes new variants and existing thresholds remain attached to their variants.

Production integration needs the existing contracts in [Phase 4 API](API_PHASE4.md) for categories, products, variants, images, attributes, brands, size charts, market price lists, staff, and invitations. Price-list deactivation uses the existing `isActive` update and preserves history. The size-chart contract associates charts with categories and audiences.

Phase A source files:

- Reporting and alerts: `app/admin/page.tsx`, `lib/services/dashboard.service.ts`, `lib/services/admin-notifications.service.ts`.
- Settings and layout: `app/admin/settings/page.tsx`, `lib/admin-settings.ts`, `components/admin/admin-shell.tsx`, `app/globals.css`.
- Catalogue: category and brand lists, product detail, category form, shared image handling, and the reusable size chart preview used by both frontends.
- Pricing and staff: price-list detail and form, pricing service, mock API, and invitation creation and acceptance screens.

Paths above are relative to `apps/web/src`.

The following capabilities need backend work before production use.

| Capability                       | Required backend behavior                                                                                                                                                                                 |
| -------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Session permissions              | Return effective permission codes on `GET /api/v1/auth/me`. Apply RBAC and staff MFA on each protected operation.                                                                                         |
| Dashboard reporting              | Provide date-scoped orders, permission-filtered customer counts, and paid totals per currency as minor-unit strings. Return bounded recent records and distinguish an empty period from a failed request. |
| Activity and inventory           | Provide authorized recent operation events and inventory snapshots with per-variant stock and reorder thresholds.                                                                                         |
| Store settings and notifications | Persist authorized changes to store identity, announcements, market defaults, and operational alert preferences. Publish a permission-scoped alert feed.                                                  |
| Staff invitation delivery        | Issue and rotate invitation tokens on the backend, send by email, and enforce the established acceptance and MFA flows.                                                                                   |
| Catalogue media                  | Supply hosted media URLs and any upload workflow agreed separately. Bundled image paths exist for local previews.                                                                                         |

## Storefront

Local development uses the same catalogue, variant and pricing services as admin. Advertised prices resolve only from the active list for the selected market and currency. Germany's inactive seed list exercises the unavailable-price state. Storefront product visibility requires an active product, active brand and active category chain. The mock size guide follows product and category inheritance.

The bag and wishlist are retained in browser session storage. Bags are scoped by market and checkout checks live mock availability and the exact quoted prices before writing a receipt. The preview uses a displayed verification code for guest and COD submissions. It creates one unpaid receipt per request ID and stores no payment credentials. Shopping profiles and addresses are example data scoped to a customer session or to the current tab's guest preview. Login, password recovery, email verification, session management and MFA use the existing auth API.

| Capability           | Contract or integration work                                                                                                                                                                         |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Browsing and pricing | Connect public catalogue, product-by-slug, size-chart inheritance and market product/variant pricing defined in [Phase 4 API](API_PHASE4.md). Return availability for each purchasable variant.      |
| Cart and checkout    | Connect the current-cart and item operations, guest merge, stock reservation and idempotent order submission from [API](API.md) §§3.5–3.6. Return shipping, tax, discounts and authoritative totals. |
| OTP and payments     | Provide server-issued guest and COD verification, payment initiation, and authoritative status from gateway events.                                                                                  |
| Customer data        | Provide owner-scoped shopping profile and address CRUD, persistent wishlist, order history, and order details. Enforce server-side ownership and authenticated or verified guest access.             |
| Store policies       | Provide approved market-specific shipping, returns and privacy content and configured contact channels.                                                                                              |

## Running and verifying

Start the web app with `pnpm.cmd --filter web dev`. Open `/admin` and select **Enter development admin preview**. Open `/shop` for a guest storefront workflow. Select PK to use the seeded PKR prices. Use sample details and the displayed verification code at checkout. Shopping profile, address, and order previews are available without a running backend. Real account sign-in and account security still require the API.

Run `pnpm.cmd --filter web typecheck`, `pnpm.cmd --filter web build` and `pnpm.cmd exec vitest run apps/web/tests`. Production requires `NEXT_PUBLIC_API_URL` in the web build environment, including the existing `/api/v1` prefix. Missing configuration fails before any request. Configure only the intended production API origin. The development admin preview and business mocks are disabled in production.

Login, refresh and current identity return database role grants. Production origin configuration is validated at startup. IAM writes require an allowed Origin and JSON. Refresh and logout also require a token-bound CSRF header.
