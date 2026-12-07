# Local development status

## Hosted email and staff onboarding

- The API and web app have separate Vercel build configurations. The web build requires the hosted API origin on Vercel. The API validates the sender, storefront origin and SMTP configuration before production startup.
- Customer verification, password reset and staff invitation use the same SMTP adapter. The connection check sends no mail, and adapter failure logs omit provider text and credentials.
- A separate hosted operator command provisions the first Super Admin using the same one-time audit and MFA requirements as local setup. Hosted project settings, sender DNS verification and live inbox acceptance remain pending. See [deployment](DEPLOYMENT.md).

## Department discovery, account layout and branded expansion

- Men, Women and Kids show direct clothing links below their headings. Search and filters open from the icon beside the heading. Lifestyle links to in-stock Winter and Summer products from the existing catalogue across departments.
- My Account uses a compact theme-aware Veyora surface shared with connected profile and address pages. The page remains scrollable by touch, wheel and keyboard with the outer scrollbar hidden. Security dialogs passed a signed-in customer fixture test. Live browser acceptance is outstanding.
- Pakistan pay-at-pickup now uses the configured warehouse for product availability, bag quotes and reservations. Online payments, courier dispatch and refunds remain outstanding.
- Manifests v9 through v11 add the final 28 styles in the 50-style branded expansion. The local catalogue contains 59 products, 366 SKUs, 136 distinct catalogue images, 2,196 market prices and 3,168 physical units. The separate 1,000-product target remains open.

## Customer experience and pickup checkout

- The homepage uses the eight newest public catalogue items and refreshes them while the storefront is open. The Lifestyle landing page links to Winter and Summer product selections. Shop groups garment types in a dropdown and offers a separate Occasion filter.
- My Account uses a foreground card and separate dialogs for sessions, password changes, two-factor authentication and sign-out confirmation. Light, Dark and System are available in the customer header. Saved items and the bag use the real catalogue images.
- Opt-in pay-at-pickup is available for an explicitly configured Pakistan collection address and active warehouse. Staff can record handover and cash payment with an audited stock decrement. Online payments, courier dispatch and refunds remain open.
- Manifests v7 and v8 add 15 visibly branded clothing styles, 90 SKUs, 30 gallery images, 540 fixed prices and 602 units of audited opening stock. Every clothing-type option offered for Men, Women and Kids has published items. The 50-style branded expansion has 28 remaining.
- The development catalogue contains 31 styles, including 30 published, with 214 SKUs, 80 image files, 1,284 fixed prices and 2,109 physical units. The global 1,000-product target remains open.

## Storefront and checkout follow-up

- The customer header uses five departments, with just Winter and Summer under Lifestyle. The carousel pairs each garment image with its own title and product page. Customer navigation stays separate from staff sign-in. Password and setup-key fields have show and hide controls.
- Local checkout can fill the address from a saved shipping address, refresh a stale quote, and retry the same request without creating a second order. Order details show the address snapshot, including the optional second line and postal code.
- Catalogued three more visibly branded styles in manifest v5. This brings the 50-style batch to five imported styles with 45 remaining. Production checkout and hosted SMTP acceptance remain open.

## Staff and storefront release preparation

- Staff have a separate sign-in page, with a verified staff account required by its API. The live invitation acceptance page directs new staff to set up MFA. The dashboard now exposes the backed order cancellation and stock history controls.
- Registration reports verification delivery through the local mail file or authenticated SMTP. Production requires a verified sender configuration. Inbox delivery still needs a test against the configured relay.
- Added the first two products in the 50-style branded batch. Both have six sizes, matching front and back images, and six-market prices. Forty-eight styles in this batch remain.

## Backend workflow follow-up

- The first local Super Admin completed setup. A read-only database check confirmed the role grant, the provisioning audit event and an active MFA session.
- The staff API can cancel unpaid development orders and release their reservations in one audited transaction. Inventory staff can read paginated stock movements by warehouse and SKU. See [connected API status](API_STATUS.md).
- Payment verification, shipment and fulfillment workflows, refunds, and production checkout remain open.

## Public baseline and operator setup on 4 December 2026

- The reviewed development baseline is on public GitHub at [zohaib258/Veyora](https://github.com/zohaib258/Veyora).
- The local browser setup at `/account/initial-admin` accepts only a configured operator account with verified email, a session authenticated by MFA, and a one-time setup key. Assignment revokes existing sessions and shares the operator CLI’s lock and permanent audit gate. See [local setup](LOCAL_SETUP.md).
- The shared authentication layout now uses the Veyora campaign photograph and responsive account panels. Sign-in includes an MFA restart control and validates local return destinations.
- Browser acceptance of the setup flow, production checkout and shipping, and 991 additional catalogue products remain open.

## Staff and catalogue follow-up on 3 December 2026

- Manifest v3 adds the Ridge Raglan Crewneck and Morning Band Collar Shirt with independently generated front and back views per colour, six sizes and six fixed market prices each. The local database has nine products, 82 SKUs, 36 distinct image files and 492 prices. Physical balances and the append-only stock ledger both total 1,226 units. The 1,000-style target remains 991 styles away.
- The connected staff area uses persistent invitation and management endpoints. Invitations are single-use, rotate on resend and deliver their tokens in a URL fragment. Staff can change assignable roles, suspend accounts and revoke sessions with audited updates. Super Admin remains an operator-only grant.
- The local database has neither an existing Super Admin nor a verified MFA-enrolled account eligible for initial assignment. The operator CLI accepts an email address or account UUID after email verification and MFA setup.
- Connected catalogue images accept known local asset paths and content-addressed media. Storefront action controls have visible boundaries and keyboard focus.
- The follow-up passed 69 unit tests and 50 disposable-database integration tests. The new integration case covers first-admin bootstrap, invitation acceptance, replay rejection and role updates. Connected HTTP checks rendered both crewneck colour galleries and verified that anonymous staff requests return 401. All 36 catalogue JPEGs decoded.
- Figma design matching and a complete browser control audit remain open.

## Baseline on 2 December 2026

The starting checkout was on `main` with 19 modified tracked files and existing untracked storefront, admin, catalogue, migration, service, test and documentation files. No changes were staged.

A read-only count against `localhost:5433/veyora_dev` found four migration records, six countries, six currencies, six markets, nine roles, 26 permissions, 107 role grants, one brand and one warehouse. Users, products, variants and inventory balances each contained zero rows.

The API registers health and IAM modules. The frontend has catalogue, checkout, order, account and admin preview flows. Persistent commerce endpoints, initial administrator provisioning, catalogue import and end-to-end acceptance remain outstanding. See [frontend handoff](FRONTEND_HANDOFF.md) for individual workflows and [security backlog](BACKLOG.md) for release gates.

## Implemented after baseline

- Origin allow-list validation, JSON-only browser IAM writes, token-bound CSRF proof on refresh/logout, database grants in identity responses and current-session MFA checks on privileged routes.
- Fifth additive migration records the time of successful MFA proof on the session. Password-only sessions have no proof. Disabling MFA revokes active sessions.
- Operator-only initial admin assignment for an existing verified, MFA-enrolled account. The append-only audit event closes bootstrap after use.
- Connected shop listing and product detail endpoints, active-market discovery, category subtree filtering, SKU-level stock and pricing, and variant-specific media. Use `NEXT_PUBLIC_VEYORA_PREVIEW=false` during development to select connected shopping.
- Protected warehouse summary, paginated balances and reviewed stock adjustments. Physical balance, movement and audit writes share a transaction.
- Development catalogue manifest v1 contains one original Oxford shirt with twelve SKUs, four distinct studio photographs, seventy-two SKU/market prices and 117 physical units. SQL sums of the movement ledger and balances both returned 117. Repeating the import skipped the product. Only PK is active.
- Connected profile, shipping addresses, wishlist, guest and customer bags, and development order history use PostgreSQL. Development checkout creates an unpaid order with immutable line prices and a reservation. Cancellation releases the reserved quantity. Production checkout is disabled.
- Admin inventory adjustments, order inspection, sales summaries, catalogue search, draft creation, metadata changes and soft archive use protected APIs. Drafts support variant edits and local gallery links. Publication validates category and brand visibility, colour galleries and active-market prices.
- Connected pricing can create and deactivate lists, change validity, and save batches of SKU prices with append-only history. Existing list prices and sale comparisons are stored as exact minor-unit integers.
- The catalogue scale batch added six distinct photographed products. A read-only database inspection confirmed seven products, 58 unique SKUs, 116 active gallery links to 28 files, seven charts, 348 variant prices and 1,045 physical units. Stock movements reconcile to 1,045 units. One account and zero orders were present.
- Draft media now supports authenticated bounded uploads, replacement and retirement. Product attribute edits are audited and changes to product measurements create a new chart version.
- Manual browser acceptance, 993 additional complete products, staff administration, payment and shipping integrations, and refunds remain outstanding.

Run the connected workspace using [Local setup](LOCAL_SETUP.md).

The catalogue and pricing milestone passed 68 unit tests and 49 disposable-database integration tests. A connected HTTP smoke check verified the Ecru and Navy SKU URLs against their own front and back images, and confirmed anonymous admin catalogue access returned 401. A subsequent read-only check on 3 December found seven completed migrations, one product, 12 SKUs, one user account and zero orders.

The scale and media batch passed workspace typechecks, lint, 68 unit tests, 49 disposable-database integration tests and both app builds. All 28 catalogue image files decoded and returned successful HTTP responses. Connected page checks verified the sold-out Olive XXL and available Terracotta S SKU, gallery and PKR price. The repeat import skipped all seven styles, and the strict target gate reports the remaining 993 styles.

Integration tests create disposable databases. A Windows seed launcher failure left one test database, `veyora_test_1796216228954_694762`. The subsequent successful suites used and removed separate databases. The development database was preserved.
