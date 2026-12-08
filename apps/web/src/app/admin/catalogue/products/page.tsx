'use client';

import { useState } from 'react';
import { MediaImage } from '@/components/admin/media-image';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  ErrorBanner,
  Field,
  LinkButton,
  LoadingState,
  PageHeader,
  Pagination,
  Select,
  SuccessBanner,
  Table,
  TableEmpty,
  Td,
  TextInput,
  Th,
  colors,
  type BadgeTone,
} from '@/components/admin/ui';
import { getErrorMessage } from '@/lib/errors';
import { formatDateTime } from '@/lib/format';
import { usePermissions } from '@/lib/permissions';
import {
  AUDIENCES,
  archiveProduct,
  restoreProduct,
  getAdminCategories,
  getBrands,
  getProducts,
  type Audience,
  type Brand,
  type Category,
  type PaginatedResponse,
  type Product,
  type ProductStatus,
} from '@/lib/services/catalogue.service';
import { useAsyncData } from '@/lib/use-async-data';
import { Permission } from '@veyora/types';

const PAGE_SIZE = 10;

interface ProductsPageData {
  products: PaginatedResponse<Product>;
  categories: Category[];
  brands: Brand[];
}

const STATUS_TONES: Record<ProductStatus, BadgeTone> = {
  ACTIVE: 'success',
  DRAFT: 'warning',
  ARCHIVED: 'neutral',
};

export default function ProductsPage() {
  const { can } = usePermissions();
  const canWrite = can(Permission.CATALOG_WRITE);
  const canReadStock = can(Permission.INVENTORY_READ);
  const canDelete = can(Permission.CATALOG_DELETE);
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<'' | ProductStatus>('');
  const [categoryId, setCategoryId] = useState('');
  const [brandId, setBrandId] = useState('');
  const [audience, setAudience] = useState<'' | Audience>('');
  const [success, setSuccess] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [confirmTarget, setConfirmTarget] = useState<Product | null>(null);
  const [busy, setBusy] = useState(false);

  const { data, loading, error, reload } = useAsyncData<ProductsPageData>(async () => {
    const [products, categories, brands] = await Promise.all([
      getProducts({
        page,
        limit: PAGE_SIZE,
        q: search || undefined,
        status: status || undefined,
        categoryId: categoryId || undefined,
        brandId: brandId || undefined,
        audience: audience || undefined,
      }),
      getAdminCategories(),
      getBrands({ limit: 100 }),
    ]);
    return { products, categories, brands: brands.data };
  }, [page, search, status, categoryId, brandId, audience]);

  const restoring = confirmTarget?.status === 'ARCHIVED';
  const changeArchiveStatus = async () => {
    if (!confirmTarget) return;
    setBusy(true);
    setActionError(null);
    setSuccess(null);
    try {
      if (restoring) await restoreProduct(confirmTarget.id);
      else await archiveProduct(confirmTarget.id);
      setSuccess(
        `“${confirmTarget.titleTranslations.en}” was ${restoring ? 'restored to draft' : 'archived'}.`,
      );
      setConfirmTarget(null);
      reload();
    } catch (archiveError) {
      setActionError(getErrorMessage(archiveError));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <PageHeader
        eyebrow="Catalogue"
        title="Products"
        description="Drafts, active products, and archived records. Archiving is idempotent and never hard-deletes."
        actions={
          canWrite ? (
            <LinkButton href="/admin/catalogue/products/new">New product</LinkButton>
          ) : undefined
        }
      />

      {error && <ErrorBanner>{error}</ErrorBanner>}
      {actionError && <ErrorBanner>{actionError}</ErrorBanner>}
      {success && <SuccessBanner>{success}</SuccessBanner>}

      <Card padding="1rem">
        <form
          onSubmit={(event) => {
            event.preventDefault();
            setPage(1);
            setSearch(searchInput.trim());
          }}
          style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', alignItems: 'flex-end' }}
        >
          <div style={{ flex: '1 1 240px', maxWidth: '340px' }}>
            <Field label="Search products" htmlFor="product-search">
              <TextInput
                id="product-search"
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
                placeholder="Title or slug"
              />
            </Field>
          </div>
          <div style={{ width: '170px' }}>
            <Field label="Status" htmlFor="product-status">
              <Select
                id="product-status"
                value={status}
                onChange={(event) => {
                  setPage(1);
                  setStatus(event.target.value as '' | ProductStatus);
                }}
              >
                <option value="">All statuses</option>
                <option value="DRAFT">Draft</option>
                <option value="ACTIVE">Active</option>
                <option value="ARCHIVED">Archived</option>
              </Select>
            </Field>
          </div>
          <div style={{ width: '220px' }}>
            <Field label="Category" htmlFor="product-category-filter">
              <Select
                id="product-category-filter"
                value={categoryId}
                onChange={(event) => {
                  setPage(1);
                  setCategoryId(event.target.value);
                }}
              >
                <option value="">All categories</option>
                {(data?.categories ?? []).map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.nameTranslations.en}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <div style={{ width: '200px' }}>
            <Field label="Brand" htmlFor="product-brand-filter">
              <Select
                id="product-brand-filter"
                value={brandId}
                onChange={(event) => {
                  setPage(1);
                  setBrandId(event.target.value);
                }}
              >
                <option value="">All brands</option>
                {(data?.brands ?? []).map((brand) => (
                  <option key={brand.id} value={brand.id}>
                    {brand.name}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <div style={{ width: '180px' }}>
            <Field label="Audience" htmlFor="product-audience-filter">
              <Select
                id="product-audience-filter"
                value={audience}
                onChange={(event) => {
                  setPage(1);
                  setAudience(event.target.value as '' | Audience);
                }}
              >
                <option value="">All audiences</option>
                {AUDIENCES.map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <Button type="submit" variant="secondary" style={{ marginBottom: '0.9rem' }}>
            Search
          </Button>
        </form>

        {loading && !data ? (
          <LoadingState label="Loading products…" />
        ) : (
          <Table label="Products" minWidth={960}>
            <thead>
              <tr>
                <Th>Product</Th>
                <Th>Category</Th>
                <Th>Brand</Th>
                <Th>Variants</Th>
                <Th>Stock</Th>
                <Th>Status</Th>
                <Th>Updated</Th>
                <Th style={{ textAlign: 'right' }}>Actions</Th>
              </tr>
            </thead>
            <tbody>
              {!data || data.products.data.length === 0 ? (
                <TableEmpty colSpan={8} message="No products match these filters." />
              ) : (
                data.products.data.map((product) => {
                  const primaryImage =
                    product.images.find((image) => image.isPrimary) ?? product.images[0];
                  const activeVariants = product.variants.filter(
                    (variant) => variant.isActive,
                  ).length;
                  return (
                    <tr key={product.id}>
                      <Td>
                        <div style={{ display: 'flex', gap: '0.65rem', alignItems: 'center' }}>
                          <MediaImage
                            src={primaryImage?.url}
                            alt={primaryImage?.altText ?? product.titleTranslations.en}
                            style={{
                              width: '40px',
                              height: '48px',
                              borderRadius: '6px',
                              flexShrink: 0,
                            }}
                          />
                          <div style={{ minWidth: 0 }}>
                            <div style={{ fontWeight: 600, color: colors.ink }}>
                              {product.titleTranslations.en}
                            </div>
                            <div style={{ fontSize: '0.76rem', color: colors.soft }}>
                              <code>{product.slug}</code>
                            </div>
                          </div>
                        </div>
                      </Td>
                      <Td>{product.category?.nameTranslations.en ?? '—'}</Td>
                      <Td>{product.brand?.name ?? '—'}</Td>
                      <Td>
                        {activeVariants} active / {product.variants.length}
                      </Td>
                      <Td>
                        {canReadStock
                          ? (() => {
                              const stock = product.variants.reduce(
                                (sum, variant) => sum + variant.stockOnHand,
                                0,
                              );
                              const low = product.variants.some(
                                (variant) =>
                                  variant.isActive &&
                                  variant.stockOnHand > 0 &&
                                  variant.stockOnHand <= variant.lowStockThreshold,
                              );
                              const out = product.variants.some(
                                (variant) => variant.isActive && variant.stockOnHand === 0,
                              );
                              return (
                                <div
                                  style={{
                                    display: 'flex',
                                    gap: '0.35rem',
                                    alignItems: 'center',
                                    flexWrap: 'wrap',
                                  }}
                                >
                                  <span style={{ fontWeight: 600 }}>{stock}</span>
                                  {out ? (
                                    <Badge tone="danger">Out</Badge>
                                  ) : low ? (
                                    <Badge tone="warning">Low</Badge>
                                  ) : null}
                                </div>
                              );
                            })()
                          : 'Restricted'}
                      </Td>
                      <Td>
                        <Badge tone={STATUS_TONES[product.status]}>
                          {product.status.charAt(0) + product.status.slice(1).toLowerCase()}
                        </Badge>
                      </Td>
                      <Td>{formatDateTime(product.updatedAt)}</Td>
                      <Td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                        <LinkButton
                          href={`/admin/catalogue/products/${product.id}`}
                          icon="open"
                          label="Open product"
                          variant="secondary"
                          size="sm"
                        />
                        {(product.status === 'ARCHIVED' ? canWrite : canDelete) && (
                          <Button
                            size="sm"
                            variant="ghost"
                            style={product.status === 'ARCHIVED' ? undefined : { color: '#c53030' }}
                            onClick={() => {
                              setActionError(null);
                              setConfirmTarget(product);
                            }}
                          >
                            {product.status === 'ARCHIVED' ? 'Restore to draft' : 'Archive'}
                          </Button>
                        )}
                      </Td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </Table>
        )}

        {data && (
          <Pagination
            page={data.products.page}
            totalPages={data.products.totalPages}
            total={data.products.total}
            pageSize={data.products.limit}
            onPageChange={setPage}
            disabled={loading}
          />
        )}
      </Card>

      <ConfirmDialog
        open={confirmTarget !== null}
        title={restoring ? 'Restore product to draft' : 'Archive product'}
        message={
          confirmTarget
            ? restoring
              ? `Restore “${confirmTarget.titleTranslations.en}” for editing? Publish it when it is ready for customers.`
              : `Archive “${confirmTarget.titleTranslations.en}” and hide it from the storefront? You can restore it to draft later.`
            : ''
        }
        confirmLabel={restoring ? 'Restore to draft' : 'Archive'}
        tone={restoring ? 'primary' : 'danger'}
        busy={busy}
        onConfirm={() => void changeArchiveStatus()}
        onCancel={() => setConfirmTarget(null)}
      />
    </div>
  );
}
