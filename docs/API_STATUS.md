# Connected API status

| Area                  | Implemented routes                                                                                                                                                                      | Open work                                                                    |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| Storefront            | `GET /api/v1/storefront/markets`, `/products` and `/products/:slug`                                                                                                                     | Facet counts, suggestions, richer search and regional acceptance             |
| Admin catalogue       | `/api/v1/admin/catalog/categories`, `/brands`, `/size-charts`, `/products` and `/uploads`. Draft routes support variants, gallery ordering and retirement, attributes and measurements. | Category and brand maintenance and media backup/export                       |
| Admin pricing         | `/api/v1/pricing/admin/price-lists` and `/:id/items/bulk-upsert`                                                                                                                        | History browsing, larger catalogue SKU selection and per-item retirement     |
| Inventory             | `/api/v1/admin/inventory`, `/summary`, `/:id/adjustments` and paginated `/:id/movements`                                                                                                | Warehouse administration, reconciliation UI and fulfillment integration      |
| Accounts and shopping | `/api/v1/customer/profile`, `/addresses`, `/wishlist`, and account and guest `/bag` and `/orders` routes                                                                                | Guest bag handover, address retirement, returns and notification preferences |
| Orders and reporting  | `/api/v1/admin/orders`, `/orders/:id`, `POST /orders/:id/cancel` and `/reports/sales`                                                                                                   | Fulfillment operations, analytics and exports                                |
| Staff                 | `/api/v1/admin/staff`, `/roles`, `/invitations` and public `POST /api/v1/staff/invitations/accept`                                                                                      | Invitation delivery testing with a configured provider                       |

Connected checkout and cancellation cover local unpaid development orders. Provider payment verification, courier fulfillment and refunds remain open.

- `GET /api/v1/storefront/checkout-options?market=PK` advertises pay-at-pickup when a real location and an active warehouse are configured. The normal order-create endpoint reserves stock at that warehouse and leaves the order unpaid.
- `POST /api/v1/admin/orders/:id/complete-pickup` requires `orders:write` and staff MFA. It accepts the received amount in minor units and atomically records payment, fulfillment, and stock movement. Successful retries return the completed state.

- `POST /api/v1/auth/staff/login` shares the customer login rate limit and accepts a verified account with an assigned staff role. New invitees can enroll MFA in Account Security. Privileged APIs require MFA on the current session.
- Registration reports whether the verification message reached the local mail file, was accepted by the SMTP relay, or needs a delivery retry. A retry uses `POST /api/v1/auth/resend-verification`.

- `POST /api/v1/admin/orders/:id/cancel` accepts a JSON `reason` of 1–300 characters. It requires `orders:write` and current-session MFA for staff. Eligible unpaid development orders release reservations and record a staff audit event in the same transaction. A retry returns the cancelled status.
- `GET /api/v1/admin/inventory/:id/movements?page=1` requires `inventory:read` and current-session MFA for staff. It returns up to 25 ledger entries for the requested balance's warehouse and SKU, newest first.
- `POST /api/v1/admin/catalog/products/:id/restore` requires `catalog:write` and current-session MFA for staff. It restores an archived product to draft and records an audit event. Publish separately after reviewing the draft.
- The admin notification bell refreshes permission-scoped counts for confirmed orders, pending staff invitations and active warehouse balances with zero available stock while the console is open.
