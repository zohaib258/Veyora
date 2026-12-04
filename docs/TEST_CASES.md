# Connected test matrix

`pnpm.cmd test:integration` uses a fresh disposable PostgreSQL database, applies every migration and seeds reference data there. The tests exercise HTTP routes or the real database-backed services. Preview tests run separately with `pnpm.cmd test`.

| ID | Area | Scenario and steps | Expected result | Evidence |
| --- | --- | --- | --- | --- |
| IAM-01 | Sessions | Submit a browser write without a trusted origin or correct CSRF proof. | Rejected before rotating or revoking the session. | `sessions.integration.test.ts` |
| IAM-02 | Bootstrap | Attempt two assignments for an enrolled operator at once. | One assignment and one append-only audit event. | `phase4-schema.integration.test.ts` |
| CAT-01 | Storefront | Query a product through its parent category, then deactivate the parent. | Matching SKU appears first and is hidden after the parent is disabled. | `storefront.integration.test.ts` |
| CAT-02 | Admin | Create a draft, attempt publication before adding media and pricing, then complete the prerequisites and archive the product. | Incomplete drafts cannot publish. A complete product becomes visible with its SKU gallery. Duplicate size and colour options are rejected, and the changes are audited. | `storefront.integration.test.ts` |
| PRICE-01 | Pricing | Create a GBP list, reject duplicate SKUs, write a price and comparison above JavaScript's safe integer range, then deactivate the list. | The response preserves both minor-unit strings exactly. | `storefront.integration.test.ts` |
| MEDIA-01 | Catalogue media | Submit invalid and oversized bytes, upload a JPEG twice, fetch its normalized WebP, and replace a linked variant image. | Invalid files are rejected, repeat uploads share a URL, and the retired attachment leaves the storefront gallery. | `storefront.integration.test.ts` |
| SPEC-01 | Product specifications | Save and edit a closure attribute, then add a product-specific measurement table. | The new attribute value persists and centimetre values appear in the versioned chart. | `storefront.integration.test.ts` |
| INV-01 | Stock | Retry the same adjustment concurrently and attempt to reduce stock below reservations. | One movement and one audit event. The invalid adjustment is rejected. | `storefront.integration.test.ts` |
| BAG-01 | Isolation | Save an address and wishlist item. Use another account and a guest cookie. | Address and wishlist access is owner-scoped. Guest and account bags remain separate. | `storefront.integration.test.ts` |
| ORD-01 | Checkout | Reject a stale quote, retry a valid checkout, then cancel twice. | One unpaid order with saved PKR line amounts and stock released once. | `storefront.integration.test.ts` |
| WEB-01 | Manual responsive acceptance | Open shop, product, cart and admin at 360, 390, 768, 1024 and 1440 pixels. Switch product colours and sizes, then use keyboard navigation. | Correct gallery and SKU, readable layout and reachable controls. | Full matrix pending |
