# Connected API status

| Area | Implemented routes | Open work |
| --- | --- | --- |
| Storefront | `GET /api/v1/storefront/markets`, `/products` and `/products/:slug` | Facet counts, suggestions, richer search and regional acceptance |
| Admin catalogue | `/api/v1/admin/catalog/categories`, `/brands`, `/size-charts`, `/products` and `/uploads`. Draft routes support variants, gallery ordering and retirement, attributes and measurements. | Category and brand maintenance and media backup/export |
| Admin pricing | `/api/v1/pricing/admin/price-lists` and `/:id/items/bulk-upsert` | History browsing, larger catalogue SKU selection and per-item retirement |
| Inventory | `/api/v1/admin/inventory`, `/summary` and `/:id/adjustments` | Warehouse administration, reconciliation UI and fulfillment integration |
| Accounts and shopping | `/api/v1/customer/profile`, `/addresses`, `/wishlist`, and account and guest `/bag` and `/orders` routes | Guest bag handover, address retirement, returns and notification preferences |
| Reporting | `/api/v1/admin/orders`, `/orders/:id` and `/reports/sales` | Fulfillment operations, analytics and exports |
| Staff | `/api/v1/admin/staff`, `/roles`, `/invitations` and public `POST /api/v1/staff/invitations/accept` | Manual first-operator setup and delivery testing with a configured provider |

Connected checkout and cancellation cover local unpaid development orders. Provider payment verification, courier fulfillment and refunds remain open.
