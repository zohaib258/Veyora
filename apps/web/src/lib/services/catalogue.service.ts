/**
 * Catalogue Service Layer (Stage 4 — mock-backed)
 *
 * Page components import from here, never directly from `@/lib/mock-api`.
 * Stage 5 replaces each function body with the real `apiRequest()` call while
 * keeping the exported signatures unchanged.
 *
 * Contract baseline: docs/API_PHASE4.md §2.
 */

import { API_BASE_URL, apiRequest } from '@/lib/api';
import { isMockMode } from '@/lib/mock-mode';

export function catalogueAssetUrl(src: string): string | undefined {
  const prefix = '/api/v1/storefront/media/';
  if (src !== src.trim() || src.includes(String.fromCharCode(92)) || /\s/.test(src))
    return undefined;
  if (src.startsWith(prefix)) {
    const digest = src.slice(prefix.length);
    return API_BASE_URL && /^[a-f0-9]{64}$/.test(digest)
      ? API_BASE_URL + '/storefront/media/' + digest
      : undefined;
  }
  if (/^\/images\/[a-z0-9_-]+(?:\/[a-z0-9_-]+)*\.(?:jpe?g|png|webp|avif)$/i.test(src)) return src;
  if (!isMockMode() || !URL.canParse(src)) return undefined;
  const remote = new URL(src);
  return remote.protocol === 'https:' && !remote.username && !remote.password
    ? remote.href
    : undefined;
}
export function uploadCatalogueImage(imageBytes: Blob): Promise<{ url: string }> {
  return apiRequest('/admin/catalog/uploads', { method: 'POST', imageBytes });
}
export function saveProductMeasurements(
  id: string,
  body: { columns: string[]; rows: { size: string; values: number[] }[]; notes: string },
): Promise<SizeChart> {
  return apiRequest('/admin/catalog/products/' + encodeURIComponent(id) + '/measurements', {
    method: 'PUT',
    body,
  });
}

const catalog = '/admin/catalog';
function paged<T>(path: string, params?: object) {
  const q = new URLSearchParams();
  for (const [key, value] of Object.entries(params ?? {}))
    if (value !== undefined && value !== '') q.set(key, String(value));
  return apiRequest<PaginatedResponse<T>>(catalog + path + '?' + q);
}

import {
  mockGetCategories,
  mockGetAdminCategories,
  mockGetCategory,
  mockCreateCategory,
  mockUpdateCategory,
  mockDeactivateCategory,
  mockGetProducts,
  mockGetProduct,
  mockCreateProduct,
  mockUpdateProduct,
  mockArchiveProduct,
  mockGetBrands,
  mockGetBrand,
  mockCreateBrand,
  mockUpdateBrand,
  mockDeactivateBrand,
  mockGetSizeCharts,
  mockGetSizeChart,
  mockCreateSizeChart,
  mockUpdateSizeChart,
  mockDeleteSizeChart,
  mockGetProductImages,
  mockAddImage,
  mockUpdateImage,
  mockRemoveImage,
  mockReorderImages,
  mockCreateVariant,
  mockUpdateVariant,
  mockDeactivateVariant,
  mockValidateSku,
  mockReplaceAttributes,
  type Audience,
  type Category,
  type Product,
  type ProductVariant,
  type ProductStatus,
  type Brand,
  type SizeChart,
  type SizeChartUnit,
  type DimensionsMatrix,
  type ProductImage,
  type ProductAttribute,
  type PaginatedResponse,
  type PageParams,
  type LocalizedText,
  type SeoMetadata,
} from '@/lib/mock-api';

// Re-export types so pages only need to import from the service.
export type {
  Audience,
  Category,
  Product,
  ProductVariant,
  ProductStatus,
  Brand,
  SizeChart,
  SizeChartUnit,
  DimensionsMatrix,
  ProductImage,
  ProductAttribute,
  PaginatedResponse,
  PageParams,
  LocalizedText,
  SeoMetadata,
};

export { AUDIENCES } from '@/lib/mock-api';

// ── Categories ────────────────────────────────────────────────────────────────

/** Public, active-only category list. */
export function getCategories(): Promise<Category[]> {
  return mockGetCategories();
}

/** Admin tree: every category, including inactive nodes, in display order. */
export function getAdminCategories(): Promise<Category[]> {
  return isMockMode() ? mockGetAdminCategories() : apiRequest(catalog + '/categories');
}

export function getCategory(id: string): Promise<Category> {
  return isMockMode()
    ? mockGetCategory(id)
    : apiRequest(catalog + '/categories/' + encodeURIComponent(id));
}

export function createCategory(body: Partial<Category>): Promise<Category> {
  return mockCreateCategory(body);
}

export function updateCategory(id: string, body: Partial<Category>): Promise<Category> {
  return mockUpdateCategory(id, body);
}

/** `DELETE` is a deactivation; the API returns the updated category. */
export function deactivateCategory(id: string): Promise<Category> {
  return mockDeactivateCategory(id);
}

// ── Products ──────────────────────────────────────────────────────────────────

export interface ProductListParams extends PageParams {
  status?: ProductStatus;
  categoryId?: string;
  brandId?: string;
  audience?: Audience;
  q?: string;
}

export function getProducts(params?: ProductListParams): Promise<PaginatedResponse<Product>> {
  return isMockMode() ? mockGetProducts(params) : paged('/products', params);
}

export function getProduct(id: string): Promise<Product> {
  return isMockMode()
    ? mockGetProduct(id)
    : apiRequest(catalog + '/products/' + encodeURIComponent(id));
}

export function createProduct(body: Partial<Product>): Promise<Product> {
  return isMockMode()
    ? mockCreateProduct(body)
    : apiRequest(catalog + '/products', { method: 'POST', body });
}

export function updateProduct(id: string, body: Partial<Product>): Promise<Product> {
  return isMockMode()
    ? mockUpdateProduct(id, body)
    : apiRequest(catalog + '/products/' + encodeURIComponent(id), { method: 'PATCH', body });
}

export function archiveProduct(id: string): Promise<Product> {
  return isMockMode()
    ? mockArchiveProduct(id)
    : apiRequest(catalog + '/products/' + encodeURIComponent(id), { method: 'DELETE' });
}

export function restoreProduct(id: string): Promise<Product> {
  return isMockMode()
    ? mockUpdateProduct(id, { status: 'DRAFT', archivedAt: null })
    : apiRequest(catalog + '/products/' + encodeURIComponent(id) + '/restore', { method: 'POST' });
}

// ── Variants ──────────────────────────────────────────────────────────────────

export function createVariant(
  productId: string,
  body: Partial<ProductVariant>,
): Promise<ProductVariant> {
  return isMockMode()
    ? mockCreateVariant(productId, body)
    : apiRequest(catalog + '/products/' + encodeURIComponent(productId) + '/variants', {
        method: 'POST',
        body,
      });
}

export function updateVariant(
  productId: string,
  variantId: string,
  body: Partial<ProductVariant>,
): Promise<ProductVariant> {
  return isMockMode()
    ? mockUpdateVariant(productId, variantId, body)
    : apiRequest(
        catalog +
          '/products/' +
          encodeURIComponent(productId) +
          '/variants/' +
          encodeURIComponent(variantId),
        { method: 'PATCH', body },
      );
}

export function deactivateVariant(productId: string, variantId: string): Promise<ProductVariant> {
  return isMockMode()
    ? mockDeactivateVariant(productId, variantId)
    : apiRequest(
        catalog +
          '/products/' +
          encodeURIComponent(productId) +
          '/variants/' +
          encodeURIComponent(variantId) +
          '/deactivate',
        { method: 'POST' },
      );
}

export interface SkuValidation {
  input: string;
  normalized: string;
  available: boolean;
  suggestion: string | null;
}

export function validateSku(sku: string, excludeVariantId?: string): Promise<SkuValidation> {
  const q = new URLSearchParams({ sku });
  if (excludeVariantId) q.set('excludeVariantId', excludeVariantId);
  return isMockMode()
    ? mockValidateSku(sku, excludeVariantId)
    : apiRequest(catalog + '/variants/sku?' + q);
}

// ── Images ────────────────────────────────────────────────────────────────────

export function getProductImages(productId: string): Promise<ProductImage[]> {
  return mockGetProductImages(productId);
}

export function addImage(
  productId: string,
  body: {
    url: string;
    altText?: string;
    variantId?: string | null;
    isPrimary?: boolean;
    sortOrder?: number;
    replacesId?: string;
  },
): Promise<ProductImage> {
  return isMockMode()
    ? mockAddImage(productId, body)
    : apiRequest(catalog + '/products/' + encodeURIComponent(productId) + '/images', {
        method: 'POST',
        body,
      });
}

export function updateImage(
  productId: string,
  imageId: string,
  body: { altText?: string | null; isPrimary?: boolean; sortOrder?: number },
): Promise<ProductImage> {
  return isMockMode()
    ? mockUpdateImage(productId, imageId, body)
    : apiRequest(
        catalog +
          '/products/' +
          encodeURIComponent(productId) +
          '/images/' +
          encodeURIComponent(imageId),
        { method: 'PATCH', body },
      );
}

export function removeImage(productId: string, imageId: string): Promise<void> {
  return isMockMode()
    ? mockRemoveImage(productId, imageId)
    : apiRequest(
        catalog +
          '/products/' +
          encodeURIComponent(productId) +
          '/images/' +
          encodeURIComponent(imageId),
        { method: 'DELETE' },
      );
}

export function reorderImages(productId: string, imageIds: string[]): Promise<ProductImage[]> {
  return isMockMode()
    ? mockReorderImages(productId, { imageIds })
    : apiRequest(catalog + '/products/' + encodeURIComponent(productId) + '/image-order', {
        method: 'POST',
        body: { imageIds },
      });
}

// ── Attributes ────────────────────────────────────────────────────────────────

export function replaceAttributes(
  productId: string,
  attributes: ProductAttribute[],
): Promise<ProductAttribute[]> {
  return isMockMode()
    ? mockReplaceAttributes(productId, { attributes })
    : apiRequest(catalog + '/products/' + encodeURIComponent(productId) + '/attributes', {
        method: 'PUT',
        body: { attributes },
      });
}

// ── Brands ────────────────────────────────────────────────────────────────────

export function getBrands(
  params?: PageParams & { isActive?: boolean },
): Promise<PaginatedResponse<Brand>> {
  return isMockMode() ? mockGetBrands(params) : paged('/brands', params);
}

export function getBrand(id: string): Promise<Brand> {
  return mockGetBrand(id);
}

export function createBrand(body: Partial<Brand>): Promise<Brand> {
  return mockCreateBrand(body);
}

export function updateBrand(id: string, body: Partial<Brand>): Promise<Brand> {
  return mockUpdateBrand(id, body);
}

export function deactivateBrand(id: string): Promise<Brand> {
  return mockDeactivateBrand(id);
}

// ── Size charts ───────────────────────────────────────────────────────────────

export interface SizeChartListParams extends PageParams {
  audience?: Audience;
  categoryId?: string;
  unit?: SizeChartUnit;
}

export function getSizeCharts(params?: SizeChartListParams): Promise<PaginatedResponse<SizeChart>> {
  return isMockMode() ? mockGetSizeCharts(params) : paged('/size-charts', params);
}

export function getSizeChart(id: string): Promise<SizeChart> {
  return mockGetSizeChart(id);
}

export function createSizeChart(body: Partial<SizeChart>): Promise<SizeChart> {
  return mockCreateSizeChart(body);
}

export function updateSizeChart(id: string, body: Partial<SizeChart>): Promise<SizeChart> {
  return mockUpdateSizeChart(id, body);
}

export function deleteSizeChart(id: string): Promise<void> {
  return mockDeleteSizeChart(id);
}
