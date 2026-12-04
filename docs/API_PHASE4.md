# Veyora Phase 4 API Contracts (Stage 3)

**Document Version:** 1.0 (Phase 4 Stage 3 Contract Baseline)  
**Status:** Draft for owner contract review. No controllers, services, frontend pages, or database changes are included in Stage 3.  
**Scope:** Fashion Catalogue (FR-003/004/005), Multi-Market Pricing (FR-006), and Staff Administration (FR-019).  
**Canonical conventions:** [`docs/API.md`](./API.md) §1–2 and §5.

---

## 1. Contract Rules

### 1.1 Authentication and authorization

- Every endpoint is private by default. Only the routes marked **Public** below opt out with `@RequirePublic()`.
- Authenticated requests use the existing `Authorization: Bearer <access-token>` flow. Customer authentication, refresh cookies, session revocation, login-CSRF tracking, and MFA challenge behavior are unchanged.
- Authorization is evaluated by the existing global `PermissionsGuard` against the database-backed `permissions`/`role_permissions` matrix (ADR-023). Phase 4 does **not** add a parallel role check, permission table, or invitation authorization system.
- Phase 4 does **not** use `@RequireRoles` for feature authorization. Role membership is used only for the existing staff/MFA gate and for the staff-role allowlist described in §4.1.
- Every non-exempt staff permission is subject to the existing mandatory TOTP MFA gate. A staff user without active MFA receives `403` before any catalogue, pricing, or staff-administration request is authorized. Public invitation acceptance is token-gated and rate-limited instead of authenticated.
- `/api/v1/auth/me` remains protected by `profile:read-own` and is extended **additively** with `permissions: string[]`; every existing field remains unchanged. The permission list is the caller's effective database grants, not a statement that the current request passed the MFA gate.

### 1.2 Permissions reused by Phase 4

| Workstream               | Read permission  | Mutation permission | Destructive/archive permission |
| :----------------------- | :--------------- | :------------------ | :----------------------------- |
| Catalogue admin          | `catalog:read`   | `catalog:write`     | `catalog:delete`               |
| Pricing admin            | `catalog:read`   | `catalog:write`     | Not applicable                 |
| Staff administration     | `users:manage`   | `users:manage`      | `users:manage`                 |
| Public catalogue/pricing | None (`@Public`) | None                | None                           |
| Invitation acceptance    | None (`@Public`) | None                | None                           |

`catalog:read`, `catalog:write`, `catalog:delete`, and `users:manage` already exist in `@veyora/types` and the seeded role matrix. No new permission keys are introduced in Stage 3.

### 1.3 Money and currency contract

All monetary values are exact `BIGINT` minor units:

- Request and response fields end in `MinorUnits` and are JSON **strings**, never JSON numbers.
- The canonical request format is a base-10 integer string matching `^(0|[1-9][0-9]{0,18})$`.
- The maximum accepted value is `9223372036854775807` (signed 64-bit maximum). Values are parsed with `BigInt`, never floating point.
- `compareAtAmountMinorUnits`, when present, must be `>= amountMinorUnits`.
- Prices must be non-negative. A zero amount is valid for an explicit free item; clients must not infer a fallback price.
- Every price response includes the currency's `code`, `decimalDigits`, and `minorUnitFactor`. `minorUnitFactor` must equal `10 ** decimalDigits`; a mismatch is a server-side contract error, not a client-supplied override.
- API responses never include floats, decimal strings with a fraction, or pre-rounded display amounts. Presentation formatting belongs to the client.

### 1.4 Dates, identifiers, and pagination

- Dates and timestamps are ISO 8601 strings with an explicit UTC offset or `Z`, for example `2026-11-19T12:00:00.000Z`. Naive local timestamps are rejected.
- Resource identifiers in paths and bodies are UUIDs (RFC 4122) unless the field explicitly identifies a role or reference code.
- Pagination is page-based: `page` defaults to `1`, `limit` defaults to `20`, and `limit` is capped at `100`. List responses populate the existing `meta.pagination` envelope.
- `sortBy` is an endpoint-specific allowlist. An unknown value returns `400`. `sortOrder` is `asc` or `desc` and defaults to the endpoint’s documented value.
- Category trees are returned in full and are not paginated. Product, brand, size-chart, price-list, price-item, staff, and invitation lists are paginated.

### 1.5 Shared DTO primitives

#### `LocalizedText`

```json
{
  "en": "Classic Cotton Oxford Shirt",
  "ur": "کلاسک کاٹن آکسفورڈ شرٹ"
}
```

- `en` is required; `ur` is optional.
- Only `en` and `ur` keys are accepted.
- Values are trimmed strings. Empty strings are rejected.
- Per-field maximum lengths are specified in the owning DTO.

#### `SeoMetadata`

```json
{
  "title": "Classic Cotton Oxford Shirt | Veyora",
  "description": "A breathable cotton Oxford shirt for everyday wear.",
  "keywords": ["oxford", "cotton", "shirt"],
  "canonicalUrl": "https://veyora.com/products/classic-cotton-oxford-shirt"
}
```

- `title`: 1–70 characters.
- `description`: 1–160 characters.
- `keywords`: up to 20 unique strings, each 1–50 characters.
- `canonicalUrl`: absolute `http` or `https` URL, maximum 500 characters.
- Unknown keys are rejected.

#### `DimensionsMatrix`

```json
{
  "columns": [
    { "key": "chest", "label": { "en": "Chest", "ur": "سینہ" }, "unit": "CM" },
    { "key": "waist", "label": { "en": "Waist", "ur": "کمر" }, "unit": "CM" },
    { "key": "length", "label": { "en": "Length", "ur": "لمبائی" }, "unit": "CM" }
  ],
  "rows": [
    { "size": "S", "values": { "chest": 96, "waist": 78, "length": 70 } },
    { "size": "M", "values": { "chest": 102, "waist": 84, "length": 72 } }
  ],
  "notes": { "en": "Measurements are garment measurements.", "ur": "پیمائشیں لباس کی ہیں۔" }
}
```

- `columns`: 1–20 entries; `key` matches `^[a-z][a-z0-9_]*$`; keys are unique.
- `rows`: 1–200 entries; `size` is 1–30 characters; every row contains exactly the declared column keys.
- Measurement values are finite numbers from `0` to `10000` with at most two decimal places. Measurements are not money and may use JSON numbers.
- `notes` is optional localized text.

#### `CurrencyInfo`

| Field             | Type    | Notes                                      |
| :---------------- | :------ | :----------------------------------------- |
| `code`            | string  | ISO 4217, 3 uppercase letters.             |
| `name`            | string  | Currency display name.                     |
| `symbol`          | string  | Currency symbol.                           |
| `decimalDigits`   | integer | 0–3.                                       |
| `minorUnitFactor` | integer | Must equal `10 ** decimalDigits`.          |
| `isActive`        | boolean | Present only on admin reference responses. |

#### Page query

| Field       | Type    | Required | Validation / default                        |
| :---------- | :------ | :------- | :------------------------------------------ |
| `page`      | integer | No       | `>= 1`; default `1`.                        |
| `limit`     | integer | No       | `1–100`; default `20`.                      |
| `sortBy`    | string  | No       | Endpoint-specific allowlist.                |
| `sortOrder` | string  | No       | `asc` or `desc`; endpoint-specific default. |

### 1.6 Standard error model

Phase 4 keeps the existing `ApiErrorResponse` envelope. `error` is the HTTP reason phrase produced by the current global filter (`Bad Request`, `Unauthorized`, `Forbidden`, `Not Found`, `Conflict`, `Too Many Requests`, `Internal Server Error`). `details` is optional and uses `{ field?, issue }`.

```json
{
  "success": false,
  "statusCode": 409,
  "error": "Conflict",
  "message": "An active staff invitation already exists for this email.",
  "details": [
    {
      "field": "email",
      "issue": "Revoke the pending invitation before creating a new one."
    }
  ],
  "meta": {
    "timestamp": "2026-11-19T12:00:00.000Z",
    "correlationId": "req_c9a1b8e2-04fa-4d92-938b-1175c2e0b503"
  }
}
```

| Status | Use in Phase 4                                                                              |
| :----- | :------------------------------------------------------------------------------------------ |
| `400`  | DTO validation, invalid state transition, category cycle, invalid price rule.               |
| `401`  | Missing, invalid, expired, or revoked access token/session.                                 |
| `403`  | Missing permission, staff MFA not enrolled, self-suspend, or self-role change.              |
| `404`  | Resource, market, public product, variant, price list, or admin-route invitation not found. |
| `409`  | Unique conflict, duplicate pending invitation, accepted invitation, last admin.             |
| `429`  | Rate limit exceeded.                                                                        |
| `500`  | Unexpected server failure; internals are never exposed.                                     |

### 1.7 Pagination response shape

```json
{
  "success": true,
  "statusCode": 200,
  "message": "Products retrieved.",
  "data": [],
  "meta": {
    "timestamp": "2026-11-19T12:00:00.000Z",
    "correlationId": "req_c9a1b8e2-04fa-4d92-938b-1175c2e0b503",
    "pagination": {
      "page": 1,
      "limit": 20,
      "totalItems": 0,
      "totalPages": 0,
      "hasNextPage": false,
      "hasPreviousPage": false
    }
  }
}
```

### 1.8 Audit, idempotency, and rate limiting

- All administrative catalogue and pricing mutations write an audit event. Staff provisioning, role, status, and session mutations write their audit row **inside the same database transaction** as the mutation. The existing best-effort `AuditService.record` path is not sufficient for those transactional staff operations; Stage 4 must insert through the transaction client.
- Audit actions are listed per workstream below. Before/after state is recorded where applicable. Raw invitation tokens, passwords, password hashes, MFA secrets, and refresh tokens are never audited.
- Phase 4 does not add a new `Idempotency-Key` requirement. The header remains mandatory only for financial/order mutations. Invitation creation is protected by the partial pending-email unique index, and bulk price upserts/deletes are naturally idempotent by `variantId`.
- New rate-limit scopes:
  - `staff-invitation-accept`: 5 requests per 15 minutes per IP.
  - `staff-invitation-resend`: 10 requests per hour per IP.
  - `public-pricing`: 120 requests per minute per IP.

### 1.9 Backward compatibility

- Customer registration, login, refresh, logout, MFA, verification, password reset, and session endpoints are not modified.
- `/auth/me` adds `permissions` only; existing fields and their types remain unchanged.
- Existing error envelopes, success envelopes, and pagination metadata remain unchanged.
- No existing route is renamed, removed, or re-versioned.

---

## 2. Fashion Catalogue Contracts

### 2.1 Public catalogue endpoints

| Method | Path                              | Permission | Purpose                                                     |
| :----- | :-------------------------------- | :--------- | :---------------------------------------------------------- |
| `GET`  | `/api/v1/catalog/categories`      | Public     | Active category tree with localized names.                  |
| `GET`  | `/api/v1/catalog/products`        | Public     | Paginated active product summaries.                         |
| `GET`  | `/api/v1/catalog/products/:slug`  | Public     | Product detail, active variants, images, and size guidance. |
| `GET`  | `/api/v1/catalog/size-charts/:id` | Public     | Size chart and dimensions matrix.                           |

Public visibility rules for products:

- `products.status = 'ACTIVE'` and `products.archived_at IS NULL`.
- The owning category and brand are active.
- Only active variants are returned by public product detail; inactive variants remain in admin views.
- A public product list/detail never returns customer data, cost data, or inventory quantities.
- If `X-Market-Code` is supplied, public catalogue responses may include the optional `priceSummary` described in §3.2. If no active list or price exists, `priceSummary` is `null`; catalogue reads do not fail because pricing is unavailable. If `X-Market-Code` is omitted, the existing global default (`PK`) applies only to that optional summary, not to catalogue visibility.

#### `GET /catalog/categories`

Query:

| Field      | Type   | Required | Validation / default              |
| :--------- | :----- | :------- | :-------------------------------- |
| `audience` | string | No       | `MEN`, `WOMEN`, `KIDS`, `UNISEX`. |

Response data is an array of active category nodes:

```json
[
  {
    "id": "4a5f0f06-6f3e-4a4e-bc83-1ec6d1b8f6b3",
    "parentId": null,
    "slug": "men",
    "nameTranslations": { "en": "Men", "ur": "مرد" },
    "descriptionTranslations": null,
    "audience": "MEN",
    "displayOrder": 0,
    "isActive": true,
    "children": []
  }
]
```

The tree is assembled server-side from `parent_id` and ordered by `displayOrder`, then `slug`. Inactive categories and their descendants are omitted from public responses. A child whose parent is inactive is not reachable publicly.

#### `GET /catalog/products`

Query:

| Field       | Type    | Required | Validation / default                         |
| :---------- | :------ | :------- | :------------------------------------------- |
| `category`  | string  | No       | Category slug, lowercase kebab-case.         |
| `brand`     | string  | No       | Brand slug, lowercase kebab-case.            |
| `audience`  | string  | No       | `MEN`, `WOMEN`, `KIDS`, `UNISEX`.            |
| `page`      | integer | No       | `>= 1`; default `1`.                         |
| `limit`     | integer | No       | `1–100`; default `20`.                       |
| `sortBy`    | string  | No       | `createdAt` or `title`; default `createdAt`. |
| `sortOrder` | string  | No       | `asc` or `desc`; default `desc`.             |

Full-text search and faceted filtering remain Phase 5 work. Phase 4 filtering is limited to category, brand, audience, and publication status.

`ProductSummary`:

| Field               | Type            | Notes                                               |
| :------------------ | :-------------- | :-------------------------------------------------- |
| `id`                | UUID            | Product identifier.                                 |
| `slug`              | string          | Public URL slug.                                    |
| `titleTranslations` | `LocalizedText` | Localized product title.                            |
| `brand`             | object          | `{ id, slug, name }`.                               |
| `category`          | object          | `{ id, slug, nameTranslations }`.                   |
| `audience`          | string          | Audience enum.                                      |
| `primaryImageUrl`   | string or null  | Primary product-level image URL.                    |
| `priceSummary`      | object or null  | Optional `PriceSummary` when market context is set. |

#### `GET /catalog/products/:slug`

`ProductDetail` extends `ProductSummary` with:

| Field                     | Type                  | Notes                                                                      |
| :------------------------ | :-------------------- | :------------------------------------------------------------------------- |
| `descriptionTranslations` | `LocalizedText`       | Localized description.                                                     |
| `sizeChartId`             | UUID or null          | Explicit chart assigned to the product.                                    |
| `effectiveSizeChart`      | object or null        | `SizeChart` plus `{ inherited: boolean, sourceCategoryId: UUID or null }`. |
| `season`                  | string or null        | Free-form season label.                                                    |
| `collection`              | string or null        | Collection label.                                                          |
| `fabricComposition`       | string or null        | Fabric composition text.                                                   |
| `fitType`                 | string or null        | Fit label such as `Slim`, `Regular`, `Oversized`.                          |
| `careInstructions`        | string or null        | Care guidance.                                                             |
| `seoMetadata`             | `SeoMetadata` or null | Search/social metadata.                                                    |
| `images`                  | array                 | Product and variant images ordered by `sortOrder`.                         |
| `attributes`              | array                 | `{ id, name, value, sortOrder }`.                                          |
| `variants`                | array                 | Public active variants only.                                               |
| `status`                  | string                | Public responses are always `ACTIVE`.                                      |

`PublicVariant`:

```json
{
  "id": "b0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11",
  "sku": "VY-CLASSIC-OXFORD-S-NAVY",
  "sizeLabel": "S",
  "colorName": "Navy",
  "colorHex": "#000080",
  "weightGrams": 500,
  "isActive": true
}
```

Size-chart inheritance:

1. If `products.size_chart_id` is set, use that chart.
2. Otherwise walk from the product's category to its root and use the nearest category with a chart.
3. At most one chart may be attached to a category (application rule; enforced on size-chart create/update). This keeps inheritance deterministic. A second chart for the same category returns `409`.
4. If no chart is found, `effectiveSizeChart` is `null`.
5. A product-specific chart may be attached directly with `size_chart_id` and `categoryId = null`.

#### `GET /catalog/size-charts/:id`

`SizeChart`:

| Field              | Type               | Notes                                     |
| :----------------- | :----------------- | :---------------------------------------- |
| `id`               | UUID               | Chart identifier.                         |
| `name`             | string             | 1–100 characters.                         |
| `audience`         | string             | Audience enum.                            |
| `categoryId`       | UUID or null       | Null for a global/product-specific chart. |
| `unit`             | string             | `CM` or `INCH`.                           |
| `dimensionsMatrix` | `DimensionsMatrix` | Measurement matrix.                       |
| `createdAt`        | ISO timestamp      | Creation time.                            |
| `updatedAt`        | ISO timestamp      | Last update.                              |

### 2.2 Admin category endpoints

| Method   | Path                                   | Permission       | Purpose                                                |
| :------- | :------------------------------------- | :--------------- | :----------------------------------------------------- |
| `GET`    | `/api/v1/catalog/admin/categories`     | `catalog:read`   | Full category tree, including inactive nodes.          |
| `POST`   | `/api/v1/catalog/admin/categories`     | `catalog:write`  | Create a category.                                     |
| `GET`    | `/api/v1/catalog/admin/categories/:id` | `catalog:read`   | Category detail with parent/child counts.              |
| `PATCH`  | `/api/v1/catalog/admin/categories/:id` | `catalog:write`  | Update category fields or move it in the tree.         |
| `DELETE` | `/api/v1/catalog/admin/categories/:id` | `catalog:delete` | Deactivate a leaf category with no product references. |

`CategoryCreateDto`:

| Field                     | Type            | Required | Validation / default                                                                        |
| :------------------------ | :-------------- | :------- | :------------------------------------------------------------------------------------------ |
| `parentId`                | UUID or null    | No       | Must exist; cannot equal the category being edited.                                         |
| `slug`                    | string          | No       | Generated from `nameTranslations.en` if omitted; 1–150 chars; lowercase kebab-case; unique. |
| `nameTranslations`        | `LocalizedText` | Yes      | `en` 1–150; `ur` 1–150 when present.                                                        |
| `descriptionTranslations` | `LocalizedText` | No       | `en` 1–5000; `ur` 1–5000 when present.                                                      |
| `audience`                | string          | Yes      | `MEN`, `WOMEN`, `KIDS`, `UNISEX`.                                                           |
| `displayOrder`            | integer         | No       | `0–10000`; default `0`.                                                                     |
| `isActive`                | boolean         | No       | Default `true`.                                                                             |

`CategoryUpdateDto` has the same fields, all optional, plus the same cycle and parent checks. Setting `parentId` to `null` moves the category to the root. A category cannot be its own parent or a descendant of itself; a violation returns `400`.

`DELETE` is a deactivation, not a hard delete. It returns `200` with `{ "id", "isActive": false }` and fails with `409` when the category has children or products. This preserves product references and category history.

Tree and detail queries include inactive nodes for administrators. Public queries exclude them.

### 2.3 Admin brand endpoints

| Method   | Path                               | Permission       | Purpose                                   |
| :------- | :--------------------------------- | :--------------- | :---------------------------------------- |
| `GET`    | `/api/v1/catalog/admin/brands`     | `catalog:read`   | Paginated brand list.                     |
| `POST`   | `/api/v1/catalog/admin/brands`     | `catalog:write`  | Create a brand.                           |
| `GET`    | `/api/v1/catalog/admin/brands/:id` | `catalog:read`   | Brand detail.                             |
| `PATCH`  | `/api/v1/catalog/admin/brands/:id` | `catalog:write`  | Update a brand.                           |
| `DELETE` | `/api/v1/catalog/admin/brands/:id` | `catalog:delete` | Deactivate a brand; never hard-delete it. |

`BrandCreateDto`:

| Field         | Type           | Required | Validation / default                                                         |
| :------------ | :------------- | :------- | :--------------------------------------------------------------------------- |
| `name`        | string         | Yes      | 1–100 characters.                                                            |
| `slug`        | string         | No       | Generated from `name` if omitted; 1–150 chars; lowercase kebab-case; unique. |
| `description` | string or null | No       | 1–2000 characters.                                                           |
| `logoUrl`     | string or null | No       | Absolute `http`/`https` URL, maximum 500 characters.                         |
| `isActive`    | boolean        | No       | Default `true`.                                                              |

`BrandUpdateDto` makes every field optional. `DELETE` sets `isActive = false`, returns the updated `Brand`, and is idempotent. Inactive brands remain available to admin product responses but their products are excluded from public catalogue reads.

Brand list query:

| Field       | Type    | Required | Validation / default                       |
| :---------- | :------ | :------- | :----------------------------------------- |
| `isActive`  | boolean | No       | Filter by activation state.                |
| `q`         | string  | No       | 1–100 characters; matches name/slug.       |
| `page`      | integer | No       | `>= 1`; default `1`.                       |
| `limit`     | integer | No       | `1–100`; default `20`.                     |
| `sortBy`    | string  | No       | `name`, `createdAt`, or `updatedAt`.       |
| `sortOrder` | string  | No       | `asc` or `desc`; default `asc` for `name`. |

### 2.4 Admin size-chart endpoints

| Method   | Path                                    | Permission       | Purpose                       |
| :------- | :-------------------------------------- | :--------------- | :---------------------------- |
| `GET`    | `/api/v1/catalog/admin/size-charts`     | `catalog:read`   | Paginated size-chart list.    |
| `POST`   | `/api/v1/catalog/admin/size-charts`     | `catalog:write`  | Create a chart.               |
| `GET`    | `/api/v1/catalog/admin/size-charts/:id` | `catalog:read`   | Chart detail.                 |
| `PATCH`  | `/api/v1/catalog/admin/size-charts/:id` | `catalog:write`  | Update a chart.               |
| `DELETE` | `/api/v1/catalog/admin/size-charts/:id` | `catalog:delete` | Delete an unreferenced chart. |

`SizeChartCreateDto`:

| Field              | Type               | Required | Validation / default              |
| :----------------- | :----------------- | :------- | :-------------------------------- |
| `name`             | string             | Yes      | 1–100 characters.                 |
| `audience`         | string             | Yes      | `MEN`, `WOMEN`, `KIDS`, `UNISEX`. |
| `categoryId`       | UUID or null       | No       | Must exist when provided.         |
| `unit`             | string             | No       | `CM` or `INCH`; default `CM`.     |
| `dimensionsMatrix` | `DimensionsMatrix` | Yes      | Validated per §1.5.               |

At most one size chart may reference a given category. A second create/update returns `409`. `DELETE` returns `409` when any product references the chart; otherwise it is a hard delete because no product history depends on the chart. Updating a chart in use is allowed and takes effect immediately.

Size-chart list query: `audience`, `categoryId`, `unit`, `page`, `limit`, `sortBy` (`name`, `createdAt`, `updatedAt`), `sortOrder`.

### 2.5 Admin product endpoints

| Method  | Path                                         | Permission       | Purpose                                            |
| :------ | :------------------------------------------- | :--------------- | :------------------------------------------------- |
| `GET`   | `/api/v1/catalog/admin/products`             | `catalog:read`   | Paginated product list, including drafts/archived. |
| `POST`  | `/api/v1/catalog/admin/products`             | `catalog:write`  | Create a product in `DRAFT`.                       |
| `GET`   | `/api/v1/catalog/admin/products/:id`         | `catalog:read`   | Full product detail.                               |
| `PATCH` | `/api/v1/catalog/admin/products/:id`         | `catalog:write`  | Update fields or activate/deactivate.              |
| `POST`  | `/api/v1/catalog/admin/products/:id/archive` | `catalog:delete` | Archive a product; never hard-delete it.           |

`ProductCreateDto`:

| Field                     | Type            | Required | Validation / default                                                                         |
| :------------------------ | :-------------- | :------- | :------------------------------------------------------------------------------------------- |
| `categoryId`              | UUID            | Yes      | Must reference an existing category.                                                         |
| `brandId`                 | UUID            | Yes      | Must reference an existing brand.                                                            |
| `sizeChartId`             | UUID or null    | No       | Must exist; see the size-chart scope rule below.                                             |
| `slug`                    | string          | No       | Generated from `titleTranslations.en` if omitted; 1–200 chars; lowercase kebab-case; unique. |
| `titleTranslations`       | `LocalizedText` | Yes      | `en` 1–200; `ur` 1–200 when present.                                                         |
| `descriptionTranslations` | `LocalizedText` | Yes      | `en` 1–20000; `ur` 1–20000 when present.                                                     |
| `audience`                | string          | Yes      | `MEN`, `WOMEN`, `KIDS`, `UNISEX`.                                                            |
| `season`                  | string or null  | No       | 1–50 characters.                                                                             |
| `collection`              | string or null  | No       | 1–100 characters.                                                                            |
| `fabricComposition`       | string or null  | No       | 1–200 characters.                                                                            |
| `fitType`                 | string or null  | No       | 1–50 characters; free-form label.                                                            |
| `careInstructions`        | string or null  | No       | 1–5000 characters.                                                                           |
| `status`                  | string          | No       | Must be `DRAFT` on create; default `DRAFT`.                                                  |
| `seoMetadata`             | `SeoMetadata`   | No       | Validated per §1.5.                                                                          |

`ProductUpdateDto` makes every field optional. `status` may be `DRAFT` or `ACTIVE`; `ARCHIVED` is only reachable through the archive endpoint. Activating a product requires:

- at least one active variant;
- an active category and active brand;
- `archivedAt = null`.

A product cannot be unarchived through this API. Archive is idempotent: archiving an already archived product returns `200` and leaves `archivedAt` unchanged.

Size-chart scope: an explicit `sizeChartId` must either be global (`categoryId = null`) or belong to the product's category or one of its ancestors. A mismatch returns `400`.

Product list query:

| Field             | Type    | Required | Validation / default                              |
| :---------------- | :------ | :------- | :------------------------------------------------ |
| `category`        | string  | No       | Category slug.                                    |
| `brand`           | string  | No       | Brand slug.                                       |
| `audience`        | string  | No       | Audience enum.                                    |
| `status`          | string  | No       | `DRAFT`, `ACTIVE`, or `ARCHIVED`.                 |
| `includeArchived` | boolean | No       | Default `false` unless `status=ARCHIVED`.         |
| `q`               | string  | No       | 1–100 characters; matches slug and English title. |
| `page`            | integer | No       | `>= 1`; default `1`.                              |
| `limit`           | integer | No       | `1–100`; default `20`.                            |
| `sortBy`          | string  | No       | `createdAt`, `updatedAt`, `title`, or `status`.   |
| `sortOrder`       | string  | No       | `asc` or `desc`; default `desc` for timestamps.   |

### 2.6 Variant endpoints and SKU rules

| Method  | Path                                                 | Permission      | Purpose                                   |
| :------ | :--------------------------------------------------- | :-------------- | :---------------------------------------- |
| `POST`  | `/api/v1/catalog/admin/products/:productId/variants` | `catalog:write` | Add a sellable variant.                   |
| `PATCH` | `/api/v1/catalog/admin/variants/:id`                 | `catalog:write` | Update a variant, including activation.   |
| `POST`  | `/api/v1/catalog/admin/variants/:id/deactivate`      | `catalog:write` | Remove a variant from sale.               |
| `POST`  | `/api/v1/catalog/admin/variants/validate-sku`        | `catalog:read`  | Validate/normalize a SKU without writing. |

`VariantCreateDto`:

| Field         | Type           | Required | Validation / default                         |
| :------------ | :------------- | :------- | :------------------------------------------- |
| `sku`         | string         | No       | 3–64 characters after normalization; unique. |
| `barcode`     | string or null | No       | 1–64 characters; not unique.                 |
| `sizeLabel`   | string         | Yes      | 1–30 characters.                             |
| `colorName`   | string         | Yes      | 1–50 characters.                             |
| `colorHex`    | string or null | No       | `#RRGGBB`; normalized to uppercase.          |
| `weightGrams` | integer        | No       | `1–100000`; default `500`.                   |
| `isActive`    | boolean        | No       | Default `true`.                              |

`VariantUpdateDto` makes every field optional. `productId` is immutable; a variant cannot move between products.

SKU normalization:

1. Trim, uppercase, replace runs of non-alphanumeric characters with `-`, collapse repeated hyphens, and trim hyphens from both ends.
2. Accept only `^[A-Z0-9]+(?:-[A-Z0-9]+)*$`, length 3–64.
3. If `sku` is supplied, use the normalized value. If it is absent, generate from `VY-<product-slug>-<size-label>-<color-name>`, truncate deterministically to 64 characters, and append `-2`, `-3`, ... until unique.
4. SKU uniqueness is global. A collision returns `409` with the normalized SKU in the message.
5. Deactivation does not change the SKU or delete the variant.

`validate-sku` request:

```json
{
  "sku": "vy classic oxford s navy",
  "excludeVariantId": "b0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11"
}
```

Response:

```json
{
  "input": "vy classic oxford s navy",
  "normalized": "VY-CLASSIC-OXFORD-S-NAVY",
  "available": true,
  "suggestion": null
}
```

`excludeVariantId` is optional and lets an edit validate its current SKU. `suggestion` is a collision-safe alternative when `available` is false; it is advisory only.

Variant responses never include inventory quantities or cost prices. Inactive variants remain visible to administrators but are excluded from public product detail and pricing.

### 2.7 Product image endpoints

| Method   | Path                                                     | Permission       | Purpose                             |
| :------- | :------------------------------------------------------- | :--------------- | :---------------------------------- |
| `POST`   | `/api/v1/catalog/admin/products/:productId/images`       | `catalog:write`  | Add an image URL.                   |
| `PATCH`  | `/api/v1/catalog/admin/product-images/:imageId`          | `catalog:write`  | Update image metadata.              |
| `DELETE` | `/api/v1/catalog/admin/product-images/:imageId`          | `catalog:delete` | Delete an image.                    |
| `PUT`    | `/api/v1/catalog/admin/products/:productId/images/order` | `catalog:write`  | Reorder all images transactionally. |

`ProductImageCreateDto`:

| Field       | Type           | Required | Validation / default                                       |
| :---------- | :------------- | :------- | :--------------------------------------------------------- |
| `variantId` | UUID or null   | No       | Must belong to the product.                                |
| `url`       | string         | Yes      | Absolute `http`/`https` URL, maximum 500 characters.       |
| `altText`   | string or null | No       | 1–255 characters.                                          |
| `sortOrder` | integer        | No       | `0–10000`; default end of the list.                        |
| `isPrimary` | boolean        | No       | Default `false`; only product-level images may be primary. |

Rules:

- `isPrimary = true` requires `variantId = null`.
- At most one product image may be primary. Setting a new primary clears the previous one in the same transaction.
- A variant image must reference a variant belonging to the same product.
- `PATCH` may change `url`, `altText`, `sortOrder`, and `isPrimary`; `variantId` is immutable.
- Deleting the primary image promotes the lowest-`sortOrder` remaining product-level image to primary in the same transaction. If none remain, the product has no primary image.
- Reorder request:

```json
{
  "imageIds": ["b0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11", "c0eebc99-9c0b-4ef8-bb6d-6bb9bd380a22"]
}
```

`imageIds` must contain every image of the product exactly once. Missing, extra, duplicate, or foreign image IDs return `400`. The update is transactional.

### 2.8 Product attribute replacement

| Method | Path                                                   | Permission      | Purpose                                 |
| :----- | :----------------------------------------------------- | :-------------- | :-------------------------------------- |
| `PUT`  | `/api/v1/catalog/admin/products/:productId/attributes` | `catalog:write` | Replace all attributes transactionally. |

Request:

```json
{
  "attributes": [
    { "name": "Material", "value": "100% Cotton", "sortOrder": 0 },
    { "name": "Fit", "value": "Regular", "sortOrder": 1 }
  ]
}
```

Validation:

- `attributes`: 0–50 entries. An empty array clears all attributes.
- `name`: 1–50 characters, trimmed, unique case-insensitively within the request and product.
- `value`: 1–255 characters.
- `sortOrder`: `0–10000`; defaults to the array index.
- Replacement is all-or-nothing: delete existing rows and insert the new set in one transaction.
- Attributes are returned in `sortOrder`, then `name`.

### 2.9 Catalogue audit actions

| Action                         | Resource type     | Trigger                     |
| :----------------------------- | :---------------- | :-------------------------- |
| `CATALOG_CATEGORY_CREATED`     | `CATEGORY`        | Category create.            |
| `CATALOG_CATEGORY_UPDATED`     | `CATEGORY`        | Category update/move.       |
| `CATALOG_CATEGORY_DEACTIVATED` | `CATEGORY`        | Category delete/deactivate. |
| `CATALOG_BRAND_CREATED`        | `BRAND`           | Brand create.               |
| `CATALOG_BRAND_UPDATED`        | `BRAND`           | Brand update.               |
| `CATALOG_BRAND_DEACTIVATED`    | `BRAND`           | Brand delete/deactivate.    |
| `CATALOG_SIZE_CHART_CREATED`   | `SIZE_CHART`      | Size-chart create.          |
| `CATALOG_SIZE_CHART_UPDATED`   | `SIZE_CHART`      | Size-chart update.          |
| `CATALOG_SIZE_CHART_DELETED`   | `SIZE_CHART`      | Size-chart delete.          |
| `CATALOG_PRODUCT_CREATED`      | `PRODUCT`         | Product create.             |
| `CATALOG_PRODUCT_UPDATED`      | `PRODUCT`         | Product update/activation.  |
| `CATALOG_PRODUCT_ARCHIVED`     | `PRODUCT`         | Product archive.            |
| `CATALOG_VARIANT_CREATED`      | `PRODUCT_VARIANT` | Variant create.             |
| `CATALOG_VARIANT_UPDATED`      | `PRODUCT_VARIANT` | Variant update.             |
| `CATALOG_VARIANT_DEACTIVATED`  | `PRODUCT_VARIANT` | Variant deactivate.         |
| `CATALOG_IMAGE_CREATED`        | `PRODUCT_IMAGE`   | Image create.               |
| `CATALOG_IMAGE_UPDATED`        | `PRODUCT_IMAGE`   | Image update.               |
| `CATALOG_IMAGE_DELETED`        | `PRODUCT_IMAGE`   | Image delete.               |
| `CATALOG_IMAGES_REORDERED`     | `PRODUCT`         | Image reorder.              |
| `CATALOG_ATTRIBUTES_REPLACED`  | `PRODUCT`         | Attribute replacement.      |

Catalogue and pricing audit writes may use the existing best-effort audit path. Staff provisioning and status mutations must use the transactional path described in §4.4.

---

## 3. Multi-Market Pricing Contracts

### 3.1 Resolution rules

A public price is resolved only when all of the following are true:

1. The requested market exists and `markets.is_active = true`.
2. A price list exists for the exact `(market_code, currency_code)` pair.
3. The price list has `is_active = true`.
4. `valid_from <= now()` and (`valid_to IS NULL` or `now() < valid_to`). The validity window is half-open `[valid_from, valid_to)`.
5. The currency exists and is active.
6. The product is public (`ACTIVE`, not archived, active category, active brand).
7. The variant is active and belongs to that product.
8. A `price_list_items` row exists for the variant in that list.

There is no FX conversion, no cross-currency fallback, and no fallback to another market or another price list.

- If `X-Currency-Code` is omitted, the market's `default_currency_code` is used.
- If `X-Currency-Code` is present, it must be an existing active currency. It does not have to equal the market default, but the exact `(market, currency)` list must exist; otherwise the response is `404`.
- Pricing paths are authoritative for the market. `X-Market-Code` is ignored on `/pricing/*` paths and is used only for optional catalogue `priceSummary` values.
- Only one price list can exist per `(market_code, currency_code)` under the Stage 2 unique constraint. `valid_from`/`valid_to` therefore describe the lifecycle of the single list for that pair; they cannot stage a second concurrent list. Scheduling or historical coexistence requires a future schema change, not a Phase 4 API workaround.

### 3.2 Public pricing endpoints

| Method | Path                                                      | Permission | Purpose                                          |
| :----- | :-------------------------------------------------------- | :--------- | :----------------------------------------------- |
| `GET`  | `/api/v1/pricing/markets/:marketCode/products/:slug`      | Public     | Resolve all active variant prices for a product. |
| `GET`  | `/api/v1/pricing/markets/:marketCode/variants/:variantId` | Public     | Resolve one variant's active market price.       |

`marketCode` is two uppercase letters and must reference an active market; otherwise the response is `404`. `variantId` is a UUID.

`PriceSummary` (optional in catalogue responses):

| Field                       | Type           | Notes                                     |
| :-------------------------- | :------------- | :---------------------------------------- |
| `priceListId`               | UUID           | Active list used.                         |
| `marketCode`                | string         | Two uppercase letters.                    |
| `currency`                  | `CurrencyInfo` | Currency and minor-unit metadata.         |
| `lowestAmountMinorUnits`    | string         | Lowest active variant price.              |
| `compareAtAmountMinorUnits` | string or null | Compare-at for the lowest-priced variant. |
| `pricedVariantCount`        | integer        | Active variants with a price.             |

`GET /pricing/markets/:marketCode/products/:slug` response:

```json
{
  "product": {
    "id": "6a5f0f06-6f3e-4a4e-bc83-1ec6d1b8f6b3",
    "slug": "classic-cotton-oxford-shirt",
    "titleTranslations": {
      "en": "Classic Cotton Oxford Shirt",
      "ur": "کلاسک کاٹن آکسفورڈ شرٹ"
    }
  },
  "marketCode": "PK",
  "currency": {
    "code": "PKR",
    "name": "Pakistani Rupee",
    "symbol": "₨",
    "decimalDigits": 2,
    "minorUnitFactor": 100
  },
  "priceList": {
    "id": "5b1d3d1e-6f3e-4a4e-bc83-1ec6d1b8f6b3",
    "name": "Pakistan PKR — Autumn 2026",
    "validFrom": "2026-09-01T00:00:00.000Z",
    "validTo": null
  },
  "isFullyPriced": true,
  "variants": [
    {
      "variantId": "b0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11",
      "sku": "VY-CLASSIC-OXFORD-S-NAVY",
      "sizeLabel": "S",
      "colorName": "Navy",
      "amountMinorUnits": "1299900",
      "compareAtAmountMinorUnits": "1599900"
    },
    {
      "variantId": "c0eebc99-9c0b-4ef8-bb6d-6bb9bd380a22",
      "sku": "VY-CLASSIC-OXFORD-M-NAVY",
      "sizeLabel": "M",
      "colorName": "Navy",
      "amountMinorUnits": "1299900",
      "compareAtAmountMinorUnits": "1599900"
    }
  ]
}
```

`GET /pricing/markets/:marketCode/variants/:variantId` response:

```json
{
  "variantId": "b0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11",
  "sku": "VY-CLASSIC-OXFORD-S-NAVY",
  "productId": "6a5f0f06-6f3e-4a4e-bc83-1ec6d1b8f6b3",
  "productSlug": "classic-cotton-oxford-shirt",
  "marketCode": "PK",
  "currency": {
    "code": "PKR",
    "name": "Pakistani Rupee",
    "symbol": "₨",
    "decimalDigits": 2,
    "minorUnitFactor": 100
  },
  "priceList": {
    "id": "5b1d3d1e-6f3e-4a4e-bc83-1ec6d1b8f6b3",
    "name": "Pakistan PKR — Autumn 2026",
    "validFrom": "2026-09-01T00:00:00.000Z",
    "validTo": null
  },
  "amountMinorUnits": "1299900",
  "compareAtAmountMinorUnits": "1599900"
}
```

If a product has active variants without a price, the product endpoint returns each variant with `amountMinorUnits: null` and `compareAtAmountMinorUnits: null`, plus `isFullyPriced: false`. It does not silently substitute a price from another list or zero. The single-variant endpoint returns `404` when no item exists.

### 3.3 Admin price-list endpoints

| Method  | Path                                                      | Permission      | Purpose                                      |
| :------ | :-------------------------------------------------------- | :-------------- | :------------------------------------------- |
| `GET`   | `/api/v1/pricing/admin/price-lists`                       | `catalog:read`  | Paginated price-list list.                   |
| `POST`  | `/api/v1/pricing/admin/price-lists`                       | `catalog:write` | Create a price list.                         |
| `GET`   | `/api/v1/pricing/admin/price-lists/:id`                   | `catalog:read`  | Price-list detail.                           |
| `PATCH` | `/api/v1/pricing/admin/price-lists/:id`                   | `catalog:write` | Update name, activation, or validity window. |
| `GET`   | `/api/v1/pricing/admin/price-lists/:id/items`             | `catalog:read`  | Paginated item list.                         |
| `POST`  | `/api/v1/pricing/admin/price-lists/:id/items/bulk-upsert` | `catalog:write` | Transactional bulk insert/update.            |
| `POST`  | `/api/v1/pricing/admin/price-lists/:id/items/bulk-delete` | `catalog:write` | Transactional bulk delete.                   |

`PriceListCreateDto`:

| Field          | Type          | Required | Validation / default                                       |
| :------------- | :------------ | :------- | :--------------------------------------------------------- |
| `marketCode`   | string        | Yes      | Two uppercase letters; must exist in `markets`.            |
| `currencyCode` | string        | Yes      | Three uppercase letters; must exist in `currencies`.       |
| `name`         | string        | Yes      | 1–100 characters.                                          |
| `isActive`     | boolean       | No       | Default `true`.                                            |
| `validFrom`    | ISO timestamp | No       | Defaults to now.                                           |
| `validTo`      | ISO timestamp | No       | Null means open-ended; when present must be `> validFrom`. |

`PriceListUpdateDto` makes `name`, `isActive`, `validFrom`, and `validTo` optional. `marketCode` and `currencyCode` are immutable; changing scope requires a new list. `validTo` must be greater than the effective `validFrom` (the existing value when the request omits it). Because the pair is unique, creating a duplicate returns `409`.

`PriceList` response:

| Field              | Type           | Notes                                          |
| :----------------- | :------------- | :--------------------------------------------- |
| `id`               | UUID           | Price-list identifier.                         |
| `marketCode`       | string         | Market code.                                   |
| `currency`         | `CurrencyInfo` | Currency metadata.                             |
| `name`             | string         | Display name.                                  |
| `isActive`         | boolean        | Activation flag.                               |
| `validFrom`        | ISO timestamp  | Inclusive start.                               |
| `validTo`          | ISO or null    | Exclusive end.                                 |
| `createdAt`        | ISO timestamp  | Creation time.                                 |
| `updatedAt`        | ISO timestamp  | Last update.                                   |
| `itemCount`        | integer        | Present on list/detail admin responses.        |
| `isCurrentlyValid` | boolean        | `isActive` and current time inside the window. |

Price-list list query: `marketCode`, `currencyCode`, `isActive`, `validAt` (ISO timestamp), `page`, `limit`, `sortBy` (`createdAt`, `marketCode`, `currencyCode`), `sortOrder`.

### 3.4 Price-item contracts

`PriceListItemUpsertDto`:

| Field                       | Type           | Required | Validation / default                                |
| :-------------------------- | :------------- | :------- | :-------------------------------------------------- |
| `variantId`                 | UUID           | Yes      | Must reference an existing variant.                 |
| `amountMinorUnits`          | string         | Yes      | Non-negative integer string; maximum signed 64-bit. |
| `compareAtAmountMinorUnits` | string or null | No       | Null or `>= amountMinorUnits`; same string format.  |

Bulk upsert request:

```json
{
  "items": [
    {
      "variantId": "b0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11",
      "amountMinorUnits": "1299900",
      "compareAtAmountMinorUnits": "1599900"
    },
    {
      "variantId": "c0eebc99-9c0b-4ef8-bb6d-6bb9bd380a22",
      "amountMinorUnits": "1350000"
    }
  ]
}
```

Validation:

- `items`: 1–500 entries; duplicate `variantId` values within one request return `400`.
- Every variant must exist. A missing variant returns `404` and the whole transaction rolls back.
- Upserts are keyed by `(priceListId, variantId)`, matching the unique constraint.
- The operation is all-or-nothing. The response reports the number of rows created and updated; clients re-fetch the item list when they need the resulting rows:

```json
{
  "created": 1,
  "updated": 1
}
```

Bulk delete request:

```json
{
  "variantIds": ["b0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11"]
}
```

- `variantIds`: 1–500 unique UUIDs.
- Missing item rows are ignored; deletion is idempotent.
- Returns `{ "requested": 1, "deleted": 1 }`.
- The operation runs in one transaction.

Price-item list query: `variantId`, `sku`, `page`, `limit`, `sortBy` (`sku`, `amountMinorUnits`, `updatedAt`), `sortOrder`.

`PriceListItem` response:

| Field                       | Type           | Notes                                          |
| :-------------------------- | :------------- | :--------------------------------------------- |
| `id`                        | UUID           | Item identifier.                               |
| `priceListId`               | UUID           | Parent list.                                   |
| `variant`                   | object         | `{ id, sku, sizeLabel, colorName, isActive }`. |
| `amountMinorUnits`          | string         | Exact minor units.                             |
| `compareAtAmountMinorUnits` | string or null | Exact minor units or null.                     |
| `createdAt`                 | ISO timestamp  | Creation time.                                 |
| `updatedAt`                 | ISO timestamp  | Last update.                                   |

There is no hard-delete endpoint for a price list. Deactivate it with `PATCH` to preserve audit and item history.

### 3.5 Pricing audit actions

| Action                      | Resource type | Trigger            |
| :-------------------------- | :------------ | :----------------- |
| `PRICE_LIST_CREATED`        | `PRICE_LIST`  | Price-list create. |
| `PRICE_LIST_UPDATED`        | `PRICE_LIST`  | Price-list update. |
| `PRICE_ITEMS_BULK_UPSERTED` | `PRICE_LIST`  | Bulk item upsert.  |
| `PRICE_ITEMS_BULK_DELETED`  | `PRICE_LIST`  | Bulk item delete.  |

Audit before/after state includes the affected variant IDs and counts, never entire customer or token payloads.

---

## 4. Staff Administration Contracts

### 4.1 Centralized staff-role allowlist

The only assignable staff roles are:

```ts
const STAFF_ROLE_IDS = [
  'SUPER_ADMIN',
  'STORE_ADMIN',
  'CATALOG_MANAGER',
  'INVENTORY_MANAGER',
  'ORDER_MANAGER',
  'FINANCE_MANAGER',
  'SUPPORT_AGENT',
  'DELIVERY_MANAGER',
] as const;
```

`CUSTOMER` and `GUEST` are excluded. Any future role is excluded until it is deliberately added to this single allowlist. Stage 4 must define the list once in shared code (preferably `@veyora/types` beside the `Role` enum) and use it for:

- invitation creation and role replacement validation;
- `GET /admin/staff/roles` output;
- acceptance-time revalidation of invitation roles;
- the staff-user checks used by activation, suspension, and role replacement.

No controller, service, or DTO may maintain its own copy of this list. `users:manage` is the authorization check; the allowlist is an additional role-classification rule, not a parallel authorization system.

### 4.2 Staff endpoints

All routes in this section require `users:manage` and therefore the existing staff MFA gate. Route matching must place static segments (`roles`, `invitations`) before `:userId`.

| Method  | Path                                          | Permission     | Purpose                                                |
| :------ | :-------------------------------------------- | :------------- | :----------------------------------------------------- |
| `GET`   | `/api/v1/admin/staff/roles`                   | `users:manage` | List assignable staff roles.                           |
| `GET`   | `/api/v1/admin/staff`                         | `users:manage` | Paginated staff list.                                  |
| `GET`   | `/api/v1/admin/staff/:userId`                 | `users:manage` | Staff detail.                                          |
| `PATCH` | `/api/v1/admin/staff/:userId/roles`           | `users:manage` | Replace staff roles atomically.                        |
| `POST`  | `/api/v1/admin/staff/:userId/activate`        | `users:manage` | Activate a suspended staff account.                    |
| `POST`  | `/api/v1/admin/staff/:userId/suspend`         | `users:manage` | Suspend an account and revoke all sessions atomically. |
| `POST`  | `/api/v1/admin/staff/:userId/sessions/revoke` | `users:manage` | Revoke all active sessions.                            |
| `GET`   | `/api/v1/admin/staff/invitations`             | `users:manage` | Paginated invitation list.                             |
| `POST`  | `/api/v1/admin/staff/invitations`             | `users:manage` | Create and send an invitation.                         |
| `GET`   | `/api/v1/admin/staff/invitations/:id`         | `users:manage` | Invitation detail.                                     |
| `POST`  | `/api/v1/admin/staff/invitations/:id/resend`  | `users:manage` | Rotate token and resend a pending invitation.          |
| `POST`  | `/api/v1/admin/staff/invitations/:id/revoke`  | `users:manage` | Revoke a pending or expired invitation.                |

`GET /admin/staff/roles` response:

```json
{
  "roles": [
    {
      "id": "SUPER_ADMIN",
      "name": "Super Administrator",
      "description": "Full platform control, cross-market configuration and staff management."
    }
  ]
}
```

Only allowlisted roles are returned, ordered by the canonical allowlist order.

`StaffUserSummary`:

| Field             | Type                  | Notes                                         |
| :---------------- | :-------------------- | :-------------------------------------------- |
| `id`              | UUID                  | User identifier.                              |
| `email`           | string                | Normalized email.                             |
| `firstName`       | string                | Given name.                                   |
| `lastName`        | string                | Family name.                                  |
| `phoneNumber`     | string or null        | Optional phone number.                        |
| `isActive`        | boolean               | Account activation state.                     |
| `isEmailVerified` | boolean               | Invitation acceptance creates verified users. |
| `mfaEnabled`      | boolean               | Whether staff MFA is active.                  |
| `roles`           | array                 | `StaffRoleSummary[]`, never customer roles.   |
| `lastLoginAt`     | ISO timestamp or null | Most recent successful login.                 |
| `createdAt`       | ISO timestamp         | Creation time.                                |
| `updatedAt`       | ISO timestamp         | Last update.                                  |

`StaffUserDetail` adds `activeSessionCount` and `deletedAt` (always `null` for returned staff). Password hashes, MFA secrets, refresh-token hashes, and invitation token hashes are never returned.

Staff list query:

| Field        | Type    | Required | Validation / default                             |
| :----------- | :------ | :------- | :----------------------------------------------- |
| `roleId`     | string  | No       | Must be a staff allowlist role.                  |
| `isActive`   | boolean | No       | Filter by activation state.                      |
| `mfaEnabled` | boolean | No       | Filter by MFA status.                            |
| `q`          | string  | No       | 1–100 characters; matches email/first/last name. |
| `page`       | integer | No       | `>= 1`; default `1`.                             |
| `limit`      | integer | No       | `1–100`; default `20`.                           |
| `sortBy`     | string  | No       | `createdAt`, `email`, or `lastLoginAt`.          |
| `sortOrder`  | string  | No       | `asc` or `desc`; default `desc` for timestamps.  |

A staff user is any non-deleted user with at least one allowlisted staff role. Customer-only users are not returned and cannot be targeted by these endpoints (`404`).

`UpdateStaffRolesDto`:

```json
{
  "roleIds": ["STORE_ADMIN", "CATALOG_MANAGER"]
}
```

- `roleIds`: 1–8 unique values, all in `STAFF_ROLE_IDS`.
- Replacement is atomic: the existing staff role set is replaced, not appended. An empty set is rejected by DTO validation (`400`).
- The caller cannot change their own roles (`403`).
- The last active, non-deleted `SUPER_ADMIN` cannot lose the role (`409 LAST_SUPER_ADMIN`).
- A target with no remaining staff role is invalid; use suspension instead of stripping all roles.
- A role change takes effect immediately because the guard resolves permissions from the database on every request; no session revocation is required.

Activation and suspension:

- `activate` sets `isActive = true` for an existing, non-deleted staff user. It is idempotent.
- `suspend` sets `isActive = false` and revokes every active session in the **same transaction**. It is idempotent for already-suspended users.
- The caller cannot suspend themselves (`403`).
- The last active `SUPER_ADMIN` cannot be suspended (`409 LAST_SUPER_ADMIN`).
- `sessions/revoke` revokes every active session for the target and returns `{ "revokedCount": n }`. It does not change `isActive`.

### 4.3 Invitation status and lifecycle

Invitation status is derived, not stored as a separate column:

| Status     | Condition                                                            |
| :--------- | :------------------------------------------------------------------- |
| `PENDING`  | `accepted_at IS NULL AND revoked_at IS NULL AND expires_at > now()`  |
| `EXPIRED`  | `accepted_at IS NULL AND revoked_at IS NULL AND expires_at <= now()` |
| `ACCEPTED` | `accepted_at IS NOT NULL`                                            |
| `REVOKED`  | `revoked_at IS NOT NULL`                                             |

Because the database's partial unique index treats expired-but-unrevoked rows as pending, an `EXPIRED` invitation blocks a new invitation for the same email until it is explicitly revoked. The API must expose that state honestly and must allow revoke on expired rows.

Lifecycle rules:

1. **Create** normalizes the email, rejects existing user emails (including soft-deleted accounts), validates the role allowlist, and enforces one pending-or-expired unrevoked invitation per email. It creates the row with a 256-bit opaque token whose SHA-256 hex digest is stored in `token_hash`.
2. **Resend** is allowed only for `PENDING` invitations. It rotates `token_hash`, sets `last_sent_at = now()`, and extends `expires_at` by the requested TTL. The previous token becomes invalid immediately. It does not create a second row. Resend on an `EXPIRED`, `ACCEPTED`, or `REVOKED` invitation returns `409`; expired invitations must be revoked and replaced.
3. **Revoke** is allowed for `PENDING` and `EXPIRED` invitations. It sets `revoked_at = now()` and is idempotent for an already revoked invitation. It returns `409` for an accepted invitation.
4. **Replace** is revoke-then-create, in separate audited calls. The API does not resurrect a revoked row.
5. **Accept** is allowed only for `PENDING`. It is single-use and transactionally consumes the invitation.
6. Raw tokens exist only in the invitation email. They are never returned by an API response, logged, audited, or written to a database column.
7. Invitation email delivery uses `templateId: "staff_invitation"` and includes the raw token in a one-time acceptance URL. If email delivery fails after the row is committed, the API returns `201` with `emailDispatched: false` and records an audit failure; the administrator can use resend.

`InvitationCreateDto`:

| Field            | Type     | Required | Validation / default                              |
| :--------------- | :------- | :------- | :------------------------------------------------ |
| `email`          | string   | Yes      | Valid email, maximum 255; trimmed and lowercased. |
| `roleIds`        | string[] | Yes      | 1–8 unique values from `STAFF_ROLE_IDS`.          |
| `expiresInHours` | integer  | No       | `1–168`; default `72`.                            |

`InvitationResendDto`:

| Field            | Type    | Required | Validation / default                                  |
| :--------------- | :------ | :------- | :---------------------------------------------------- |
| `expiresInHours` | integer | No       | `1–168`; default `72`; measured from the resend time. |

`InvitationRevokeDto`:

| Field    | Type   | Required | Validation / default                                   |
| :------- | :----- | :------- | :----------------------------------------------------- |
| `reason` | string | No       | 1–500 characters; audit-only, not stored in the table. |

`InvitationAcceptDto`:

| Field         | Type           | Required | Validation / default                                           |
| :------------ | :------------- | :------- | :------------------------------------------------------------- |
| `token`       | string         | Yes      | 32–128 URL-safe characters; matched by SHA-256 hash.           |
| `firstName`   | string         | Yes      | 1–100 characters; trimmed.                                     |
| `lastName`    | string         | Yes      | 1–100 characters; trimmed.                                     |
| `password`    | string         | Yes      | Existing password policy: 10–128, uppercase, lowercase, digit. |
| `phoneNumber` | string or null | No       | Maximum 30 characters.                                         |

The invitation email is authoritative. Acceptance never accepts or changes `email` from the request body.

`InvitationSummary`:

| Field             | Type           | Notes                                                   |
| :---------------- | :------------- | :------------------------------------------------------ |
| `id`              | UUID           | Invitation identifier.                                  |
| `email`           | string         | Normalized invitee email.                               |
| `roles`           | array          | `StaffRoleSummary[]` granted on acceptance.             |
| `status`          | string         | Derived `PENDING`, `EXPIRED`, `ACCEPTED`, or `REVOKED`. |
| `invitedBy`       | object         | `{ id, email, firstName, lastName }`.                   |
| `expiresAt`       | ISO timestamp  | Expiry time.                                            |
| `lastSentAt`      | ISO timestamp  | Last email dispatch time.                               |
| `acceptedAt`      | ISO or null    | Acceptance time.                                        |
| `revokedAt`       | ISO or null    | Revocation time.                                        |
| `acceptedBy`      | object or null | `{ id, email, firstName, lastName }`.                   |
| `createdAt`       | ISO timestamp  | Creation time.                                          |
| `updatedAt`       | ISO timestamp  | Last update.                                            |
| `emailDispatched` | boolean        | Present on create/resend responses only.                |

`token_hash`, raw tokens, and password material never appear in this DTO.

Invitation list query:

| Field       | Type    | Required | Validation / default                             |
| :---------- | :------ | :------- | :----------------------------------------------- |
| `status`    | string  | No       | `PENDING`, `EXPIRED`, `ACCEPTED`, `REVOKED`.     |
| `email`     | string  | No       | Exact normalized email, maximum 255.             |
| `roleId`    | string  | No       | Must be a staff allowlist role.                  |
| `page`      | integer | No       | `>= 1`; default `1`.                             |
| `limit`     | integer | No       | `1–100`; default `20`.                           |
| `sortBy`    | string  | No       | `createdAt` or `expiresAt`.                      |
| `sortOrder` | string  | No       | `asc` or `desc`; default `desc` for `createdAt`. |

### 4.4 Atomic invitation acceptance

Acceptance must be implemented as one database transaction. The contract is:

```sql
BEGIN;

-- 0. Resolve the invitation by the SHA-256 hash of the raw token and lock it.
SELECT *
FROM staff_invitations
WHERE token_hash = $tokenHash
FOR UPDATE;

-- 1. Validate all of:
--    accepted_at IS NULL
--    revoked_at IS NULL
--    expires_at > CURRENT_TIMESTAMP
--    token_hash = $tokenHash (the row was resolved by this hash)

-- 2. Reject if users.email already exists. Do not silently promote.

-- 3. Create the user, email-verified and active.
INSERT INTO users (...) VALUES (...);

-- 4. Copy invitation roles into user_roles.
INSERT INTO user_roles (user_id, role_id)
SELECT $newUserId, role_id
FROM staff_invitation_roles
WHERE invitation_id = $invitationId;

-- 5. Consume the invitation. The WHERE clause is the concurrency guard.
UPDATE staff_invitations
SET accepted_at = CURRENT_TIMESTAMP,
    accepted_by_user_id = $newUserId
WHERE id = $invitationId
  AND accepted_at IS NULL
  AND revoked_at IS NULL
  AND expires_at > CURRENT_TIMESTAMP
RETURNING id;

-- 6. Insert STAFF_INVITATION_ACCEPTED through the transaction client.
COMMIT;
```

Concurrency rules:

- The conditional `UPDATE ... RETURNING` must affect exactly one row. Zero rows means the invitation was accepted, revoked, or expired by a competing request; return `409` without revealing the prior state.
- Two concurrent acceptance requests for the same token produce exactly one user and one accepted invitation. The loser receives a generic invalid-invitation error.
- The `users.email` unique constraint and `staff_invitation_roles` foreign keys are backstops, not the primary concurrency control.
- The audit event is inserted inside the transaction, not through the best-effort `AuditService.record` path. A failed audit insert rolls back the acceptance.
- The response is `201` with `{ userId, email, roles, mfaRequired: true, requiresLogin: true }`. No access token, refresh cookie, or session is issued by acceptance; the invitee signs in through the existing `/auth/login` and MFA flow. This preserves the single customer/staff authentication path.
- Acceptance never changes an existing account, never merges roles into an existing user, and never bypasses the customer registration rules.

Expiry, revoke, and replacement:

- Revoke first, then create a replacement. `revoked_at` removes the row from the partial index immediately.
- Revoking an expired row is allowed and is the required recovery path when a new invitation is blocked by the partial index.
- Resend does not create a replacement row; it rotates the token and expiry on the same pending row.
- A revoked or accepted row is terminal and is never reactivated.

### 4.5 Invitation acceptance errors

| HTTP  | Condition                                                     | Contracted message                                   |
| :---- | :------------------------------------------------------------ | :--------------------------------------------------- |
| `400` | Invalid DTO, malformed token, weak password.                  | Standard validation message with field details.      |
| `409` | Invitation is expired, revoked, accepted, or unknown by hash. | Generic `This invitation is invalid or has expired.` |
| `409` | Existing user owns the invitation email.                      | `An account with this email already exists.`         |
| `429` | Acceptance rate limit exceeded.                               | `Too many requests. Please try again later.`         |

Do not distinguish “unknown token,” “expired token,” and “revoked token” in the public response.

### 4.6 Staff audit actions

| Action                      | Resource type      | Trigger                             |
| :-------------------------- | :----------------- | :---------------------------------- |
| `STAFF_INVITATION_CREATED`  | `STAFF_INVITATION` | Invitation create.                  |
| `STAFF_INVITATION_RESENT`   | `STAFF_INVITATION` | Token rotation and resend.          |
| `STAFF_INVITATION_REVOKED`  | `STAFF_INVITATION` | Revocation, including expired rows. |
| `STAFF_INVITATION_ACCEPTED` | `STAFF_INVITATION` | Atomic acceptance.                  |
| `STAFF_ROLES_REPLACED`      | `USER`             | Role replacement.                   |
| `STAFF_ACTIVATED`           | `USER`             | Account activation.                 |
| `STAFF_SUSPENDED`           | `USER`             | Suspension and session revocation.  |
| `STAFF_SESSIONS_REVOKED`    | `USER`             | Explicit session revocation.        |

Staff mutations use the transaction client for both the mutation and its audit row. The before/after state records role IDs, activation flags, and session counts; it never records passwords or raw tokens.

---

## 5. Endpoint Permission Matrix

All rows require authentication unless the permission column says **Public**. Every non-public staff permission is also subject to the mandatory MFA gate.

| Method   | Path                                                      | Permission         | MFA gate |
| :------- | :-------------------------------------------------------- | :----------------- | :------- |
| `GET`    | `/api/v1/catalog/categories`                              | Public             | No       |
| `GET`    | `/api/v1/catalog/products`                                | Public             | No       |
| `GET`    | `/api/v1/catalog/products/:slug`                          | Public             | No       |
| `GET`    | `/api/v1/catalog/size-charts/:id`                         | Public             | No       |
| `GET`    | `/api/v1/catalog/admin/categories`                        | `catalog:read`     | Yes      |
| `POST`   | `/api/v1/catalog/admin/categories`                        | `catalog:write`    | Yes      |
| `GET`    | `/api/v1/catalog/admin/categories/:id`                    | `catalog:read`     | Yes      |
| `PATCH`  | `/api/v1/catalog/admin/categories/:id`                    | `catalog:write`    | Yes      |
| `DELETE` | `/api/v1/catalog/admin/categories/:id`                    | `catalog:delete`   | Yes      |
| `GET`    | `/api/v1/catalog/admin/brands`                            | `catalog:read`     | Yes      |
| `POST`   | `/api/v1/catalog/admin/brands`                            | `catalog:write`    | Yes      |
| `GET`    | `/api/v1/catalog/admin/brands/:id`                        | `catalog:read`     | Yes      |
| `PATCH`  | `/api/v1/catalog/admin/brands/:id`                        | `catalog:write`    | Yes      |
| `DELETE` | `/api/v1/catalog/admin/brands/:id`                        | `catalog:delete`   | Yes      |
| `GET`    | `/api/v1/catalog/admin/size-charts`                       | `catalog:read`     | Yes      |
| `POST`   | `/api/v1/catalog/admin/size-charts`                       | `catalog:write`    | Yes      |
| `GET`    | `/api/v1/catalog/admin/size-charts/:id`                   | `catalog:read`     | Yes      |
| `PATCH`  | `/api/v1/catalog/admin/size-charts/:id`                   | `catalog:write`    | Yes      |
| `DELETE` | `/api/v1/catalog/admin/size-charts/:id`                   | `catalog:delete`   | Yes      |
| `GET`    | `/api/v1/catalog/admin/products`                          | `catalog:read`     | Yes      |
| `POST`   | `/api/v1/catalog/admin/products`                          | `catalog:write`    | Yes      |
| `GET`    | `/api/v1/catalog/admin/products/:id`                      | `catalog:read`     | Yes      |
| `PATCH`  | `/api/v1/catalog/admin/products/:id`                      | `catalog:write`    | Yes      |
| `POST`   | `/api/v1/catalog/admin/products/:id/archive`              | `catalog:delete`   | Yes      |
| `POST`   | `/api/v1/catalog/admin/products/:productId/variants`      | `catalog:write`    | Yes      |
| `PATCH`  | `/api/v1/catalog/admin/variants/:id`                      | `catalog:write`    | Yes      |
| `POST`   | `/api/v1/catalog/admin/variants/:id/deactivate`           | `catalog:write`    | Yes      |
| `POST`   | `/api/v1/catalog/admin/variants/validate-sku`             | `catalog:read`     | Yes      |
| `POST`   | `/api/v1/catalog/admin/products/:productId/images`        | `catalog:write`    | Yes      |
| `PATCH`  | `/api/v1/catalog/admin/product-images/:imageId`           | `catalog:write`    | Yes      |
| `DELETE` | `/api/v1/catalog/admin/product-images/:imageId`           | `catalog:delete`   | Yes      |
| `PUT`    | `/api/v1/catalog/admin/products/:productId/images/order`  | `catalog:write`    | Yes      |
| `PUT`    | `/api/v1/catalog/admin/products/:productId/attributes`    | `catalog:write`    | Yes      |
| `GET`    | `/api/v1/pricing/markets/:marketCode/products/:slug`      | Public             | No       |
| `GET`    | `/api/v1/pricing/markets/:marketCode/variants/:variantId` | Public             | No       |
| `GET`    | `/api/v1/pricing/admin/price-lists`                       | `catalog:read`     | Yes      |
| `POST`   | `/api/v1/pricing/admin/price-lists`                       | `catalog:write`    | Yes      |
| `GET`    | `/api/v1/pricing/admin/price-lists/:id`                   | `catalog:read`     | Yes      |
| `PATCH`  | `/api/v1/pricing/admin/price-lists/:id`                   | `catalog:write`    | Yes      |
| `GET`    | `/api/v1/pricing/admin/price-lists/:id/items`             | `catalog:read`     | Yes      |
| `POST`   | `/api/v1/pricing/admin/price-lists/:id/items/bulk-upsert` | `catalog:write`    | Yes      |
| `POST`   | `/api/v1/pricing/admin/price-lists/:id/items/bulk-delete` | `catalog:write`    | Yes      |
| `GET`    | `/api/v1/admin/staff/roles`                               | `users:manage`     | Yes      |
| `GET`    | `/api/v1/admin/staff`                                     | `users:manage`     | Yes      |
| `GET`    | `/api/v1/admin/staff/:userId`                             | `users:manage`     | Yes      |
| `PATCH`  | `/api/v1/admin/staff/:userId/roles`                       | `users:manage`     | Yes      |
| `POST`   | `/api/v1/admin/staff/:userId/activate`                    | `users:manage`     | Yes      |
| `POST`   | `/api/v1/admin/staff/:userId/suspend`                     | `users:manage`     | Yes      |
| `POST`   | `/api/v1/admin/staff/:userId/sessions/revoke`             | `users:manage`     | Yes      |
| `GET`    | `/api/v1/admin/staff/invitations`                         | `users:manage`     | Yes      |
| `POST`   | `/api/v1/admin/staff/invitations`                         | `users:manage`     | Yes      |
| `GET`    | `/api/v1/admin/staff/invitations/:id`                     | `users:manage`     | Yes      |
| `POST`   | `/api/v1/admin/staff/invitations/:id/resend`              | `users:manage`     | Yes      |
| `POST`   | `/api/v1/admin/staff/invitations/:id/revoke`              | `users:manage`     | Yes      |
| `POST`   | `/api/v1/auth/staff-invitations/accept`                   | Public             | No       |
| `GET`    | `/api/v1/auth/me`                                         | `profile:read-own` | Exempt   |
| `POST`   | `/api/v1/auth/login`                                      | Public             | No       |
| `POST`   | `/api/v1/auth/mfa/challenge`                              | Public             | No       |

The last three rows are existing authentication endpoints included only to show that Phase 4 does not alter their authorization. `/auth/me` gains the additive `permissions` field.

---

## 6. Error Catalogue

The global filter supplies the HTTP status and reason phrase. Domain services should use these stable situations:

| Situation                                  | HTTP  | Message / details guidance                                                          |
| :----------------------------------------- | :---- | :---------------------------------------------------------------------------------- |
| DTO validation failure                     | `400` | `Request validation failed`; one `details` entry per validation issue.              |
| Category cycle or self-parent              | `400` | `A category cannot be its own parent or a descendant of itself.`                    |
| Invalid size-chart scope                   | `400` | `The selected size chart does not belong to the product's category hierarchy.`      |
| Invalid SKU format                         | `400` | Include the normalized value and the accepted format.                               |
| Invalid price string                       | `400` | `amountMinorUnits must be a non-negative integer string within BIGINT range.`       |
| Compare-at below amount                    | `400` | `compareAtAmountMinorUnits must be greater than or equal to amountMinorUnits.`      |
| Invalid staff role                         | `400` | `roleIds must contain only assignable staff roles.`                                 |
| Empty staff role set                       | `400` | `roleIds must contain at least one assignable staff role.`                          |
| Category has children/products             | `409` | `The category is still in use and cannot be deactivated.`                           |
| Duplicate category/product/brand slug      | `409` | `A resource with the same slug already exists.`                                     |
| Duplicate SKU                              | `409` | `A variant with the same SKU already exists.`                                       |
| Duplicate price-list scope                 | `409` | `A price list already exists for this market and currency.`                         |
| Duplicate price item in bulk request       | `400` | `variantIds must be unique.`                                                        |
| Price list not found/current               | `404` | `No active price list is available for the requested market and currency.`          |
| Public product/variant unavailable         | `404` | `The requested product is not available.`                                           |
| Pending invitation exists                  | `409` | `An active staff invitation already exists for this email.`                         |
| Expired unrevoked invitation blocks create | `409` | `An expired invitation exists for this email; revoke it before creating a new one.` |
| Invitation accepted                        | `409` | `This invitation has already been accepted.`                                        |
| Invitation resend on non-pending row       | `409` | `This invitation is no longer pending.`                                             |
| Invitation expired/revoked/unknown         | `409` | `This invitation is invalid or has expired.`                                        |
| Existing account email                     | `409` | `An account with this email already exists.`                                        |
| Self role change                           | `403` | `Administrators cannot change their own roles.`                                     |
| Self suspension                            | `403` | `Administrators cannot suspend their own account.`                                  |
| Last active super admin                    | `409` | `The last active super administrator cannot be removed or suspended.`               |
| Missing permission                         | `403` | `You do not have permission to perform this operation.`                             |
| Staff MFA not enrolled                     | `403` | `Multi-factor authentication must be enabled before using staff features.`          |
| Rate limit                                 | `429` | `Too many requests. Please try again later.`                                        |

---

## 7. Stage 4 Implementation Notes

1. Implement DTOs with the project’s existing `class-validator`/`class-transformer` convention and the global `ValidationPipe` (`whitelist`, `transform`). Do not introduce a second HTTP validation mechanism.
2. Add one shared `STAFF_ROLE_IDS` constant and reuse it in all invitation, role, and acceptance paths.
3. Keep public catalogue and pricing endpoints free of authentication decorators other than `@RequirePublic()` and the public rate limits.
4. Use `catalog:read`, `catalog:write`, `catalog:delete`, and `users:manage` exactly as mapped. Do not add Phase 4 permission rows to the seed.
5. Resolve prices from the exact market/currency list; never perform FX conversion or fallback.
6. Serialize every monetary value as a string; use `BigInt` in service code and reject numeric JSON values at the DTO boundary.
7. Use a transaction plus a conditional invitation update or row lock for acceptance; insert the acceptance audit row in the same transaction.
8. Continue to use the existing `IamCryptoService` for opaque token generation and SHA-256 hashing; continue to use `MailerService` for delivery and never log raw tokens.
9. Keep CSRF/login-CSRF enforcement and production CORS as open production blockers in `docs/BACKLOG.md`. Stage 4 must not mark them resolved.
10. Do not implement ADR-030 or the bootstrap CLI until the ADR is approved. It remains outside Stage 3 and outside the invitation flow.
11. Do not rename or remove existing customer-auth routes. `/auth/me` is the only existing response shape changed, and only by adding `permissions`.
12. Run unit tests for DTO validation, invitation state transitions, SKU normalization, price-string parsing, and role allowlisting before starting endpoint integration tests.
