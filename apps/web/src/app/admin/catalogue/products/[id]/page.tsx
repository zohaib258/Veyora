'use client';

import { loadAdminSettings } from '@/lib/admin-settings';

import { useParams } from 'next/navigation';
import { ProductMeasurements } from '@/components/admin/catalogue/product-measurements';
import { useState, type FormEvent } from 'react';
import { ProductForm } from '@/components/admin/catalogue/product-form';
import { MediaImage } from '@/components/admin/media-image';
import {
  Badge,
  Button,
  Card,
  CheckboxField,
  ConfirmDialog,
  ErrorBanner,
  Field,
  InfoBanner,
  LinkButton,
  IconButton,
  LoadingState,
  Modal,
  PageHeader,
  Pagination,
  SectionTitle,
  Select,
  SuccessBanner,
  Table,
  TableEmpty,
  Tabs,
  Td,
  TextInput,
  Th,
  colors,
  type BadgeTone,
} from '@/components/admin/ui';
import { getErrorMessage } from '@/lib/errors';
import { formatDateTime } from '@/lib/format';
import {
  addImage,
  uploadCatalogueImage,
  archiveProduct,
  restoreProduct,
  createVariant,
  deactivateVariant,
  getAdminCategories,
  getBrands,
  getProduct,
  getSizeCharts,
  removeImage,
  reorderImages,
  replaceAttributes,
  updateImage,
  updateProduct,
  updateVariant,
  validateSku,
  type Brand,
  type Category,
  type Product,
  type ProductAttribute,
  type ProductImage,
  type ProductStatus,
  type ProductVariant,
  type SizeChart,
  type SkuValidation,
} from '@/lib/services/catalogue.service';
import { isMockMode } from '@/lib/mock-mode';
import { usePermissions } from '@/lib/permissions';
import { Permission } from '@veyora/types';
import { useAsyncData } from '@/lib/use-async-data';

type TabId = 'details' | 'variants' | 'media' | 'attributes' | 'measurements';

interface ProductDetailData {
  product: Product;
  categories: Category[];
  brands: Brand[];
  sizeCharts: SizeChart[];
}

const STATUS_TONES: Record<ProductStatus, BadgeTone> = {
  ACTIVE: 'success',
  DRAFT: 'warning',
  ARCHIVED: 'neutral',
};

export default function ProductDetailPage() {
  const { can } = usePermissions();
  const params = useParams();
  const id = Array.isArray(params.id) ? params.id[0] : (params.id ?? '');

  const { data, loading, error, reload } = useAsyncData<ProductDetailData>(async () => {
    const [product, categories, brands, sizeCharts] = await Promise.all([
      getProduct(id),
      getAdminCategories(),
      getBrands({ limit: 100 }),
      getSizeCharts({ limit: 100 }),
    ]);
    return { product, categories, brands: brands.data, sizeCharts: sizeCharts.data };
  }, [id]);

  const [tab, setTab] = useState<TabId>('details');
  const [success, setSuccess] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [confirmArchive, setConfirmArchive] = useState(false);
  const [confirmRestore, setConfirmRestore] = useState(false);
  const [busy, setBusy] = useState(false);

  const onMessage = (message: string) => {
    setSuccess(message);
    setActionError(null);
    reload();
  };

  const archive = async () => {
    setBusy(true);
    setActionError(null);
    setSuccess(null);
    try {
      await archiveProduct(id);
      setSuccess('Product archived.');
      setConfirmArchive(false);
      reload();
    } catch (archiveError) {
      setActionError(getErrorMessage(archiveError));
    } finally {
      setBusy(false);
    }
  };

  const product = data?.product;
  const restore = async () => {
    setBusy(true);
    setActionError(null);
    try {
      await restoreProduct(id);
      setConfirmRestore(false);
      onMessage('Product restored to draft. Review it before publishing.');
    } catch (error) {
      setConfirmRestore(false);
      setActionError(getErrorMessage(error));
    } finally {
      setBusy(false);
    }
  };
  const canEditAssets =
    can(Permission.CATALOG_WRITE) &&
    (isMockMode() ? product?.status !== 'ARCHIVED' : product?.status === 'DRAFT');

  return (
    <div>
      <PageHeader
        eyebrow="Catalogue / Products"
        title={product ? product.titleTranslations.en : 'Product detail'}
        description={
          product
            ? `Created ${formatDateTime(product.createdAt)} · Updated ${formatDateTime(product.updatedAt)}`
            : 'Loading product…'
        }
        actions={
          <>
            {product && (
              <Badge tone={STATUS_TONES[product.status]}>
                {product.status.charAt(0) + product.status.slice(1).toLowerCase()}
              </Badge>
            )}
            <LinkButton href="/admin/catalogue/products" variant="secondary">
              Back to products
            </LinkButton>
            {product && can(Permission.CATALOG_DELETE) && product.status !== 'ARCHIVED' && (
              <Button variant="danger" onClick={() => setConfirmArchive(true)}>
                Archive
              </Button>
            )}
            {product?.status === 'ARCHIVED' && can(Permission.CATALOG_WRITE) && (
              <Button onClick={() => setConfirmRestore(true)}>Restore to draft</Button>
            )}
          </>
        }
      />

      {error && <ErrorBanner>{error}</ErrorBanner>}
      {actionError && <ErrorBanner>{actionError}</ErrorBanner>}
      {success && <SuccessBanner>{success}</SuccessBanner>}

      {loading && !data ? (
        <LoadingState label="Loading product…" />
      ) : data && product ? (
        <>
          {product.status === 'ARCHIVED' && (
            <InfoBanner>
              This product is hidden from the storefront. Restoring it to draft lets you edit its
              existing variants, photos and details before publishing.
            </InfoBanner>
          )}

          <Tabs<TabId>
            tabs={[
              { id: 'details', label: 'Details' },
              { id: 'variants', label: `Variants (${product.variants.length})` },
              { id: 'media', label: `Media (${product.images.length})` },
              { id: 'attributes', label: `Attributes (${product.attributes.length})` },
              ...(!isMockMode() ? [{ id: 'measurements' as const, label: 'Measurements' }] : []),
            ]}
            active={tab}
            onChange={setTab}
          />

          {tab === 'details' && (
            <>
              {can(Permission.CATALOG_WRITE) && product.status !== 'ARCHIVED' && (
                <ProductForm
                  key={product.updatedAt}
                  initial={product}
                  categories={data.categories}
                  brands={data.brands}
                  sizeCharts={data.sizeCharts}
                  submitLabel="Save product"
                  cancelHref="/admin/catalogue/products"
                  onSubmit={async (body) => {
                    await updateProduct(product.id, body);
                    setSuccess('Product saved.');
                    setActionError(null);
                    reload();
                  }}
                />
              )}
              <Card style={{ marginTop: '1.25rem' }}>
                <SectionTitle
                  title="Reference"
                  description="Identifiers and archive state are read-only."
                />
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                    gap: '0.75rem',
                    fontSize: '0.82rem',
                    color: colors.muted,
                  }}
                >
                  <div>
                    <div style={{ color: colors.soft, fontSize: '0.72rem' }}>Product ID</div>
                    <code>{product.id}</code>
                  </div>
                  <div>
                    <div style={{ color: colors.soft, fontSize: '0.72rem' }}>Archived at</div>
                    {formatDateTime(product.archivedAt)}
                  </div>
                  <div>
                    <div style={{ color: colors.soft, fontSize: '0.72rem' }}>Slug</div>
                    <code>{product.slug}</code>
                  </div>
                </div>
              </Card>
            </>
          )}

          {tab === 'variants' && (
            <VariantsPanel
              product={product}
              editable={canEditAssets}
              onMessage={onMessage}
              onError={setActionError}
            />
          )}

          {!canEditAssets && tab === 'media' && (
            <ul>
              {product.images.map((item) => (
                <li key={item.id}>
                  <MediaImage src={item.url} alt={item.altText ?? 'Product photograph'} />
                </li>
              ))}
            </ul>
          )}
          {canEditAssets && tab === 'media' && (
            <MediaPanel product={product} onMessage={onMessage} onError={setActionError} />
          )}

          {!canEditAssets && tab === 'attributes' && (
            <dl>
              {product.attributes.map((item) => (
                <div key={item.name}>
                  <dt>{item.name}</dt>
                  <dd>{item.value}</dd>
                </div>
              ))}
            </dl>
          )}
          {tab === 'measurements' && (
            <ProductMeasurements
              key={product.sizeChartId ?? product.id}
              product={product}
              editable={canEditAssets}
              onSaved={() => onMessage('Measurements saved.')}
            />
          )}
          {canEditAssets && tab === 'attributes' && (
            <AttributesPanel
              key={product.updatedAt}
              product={product}
              onMessage={onMessage}
              onError={setActionError}
            />
          )}
        </>
      ) : null}

      <ConfirmDialog
        open={confirmArchive}
        title="Archive product"
        message="Archive this product and hide it from the storefront? You can restore it to draft later."
        confirmLabel="Archive"
        busy={busy}
        onConfirm={() => void archive()}
        onCancel={() => setConfirmArchive(false)}
      />
      <ConfirmDialog
        open={confirmRestore}
        title="Restore product to draft"
        message="Restore this product for editing? Review and publish it when it is ready for customers."
        confirmLabel="Restore to draft"
        busy={busy}
        onConfirm={() => void restore()}
        onCancel={() => setConfirmRestore(false)}
        tone="primary"
      />
    </div>
  );
}

// ── Variants ─────────────────────────────────────────────────────────────────

function VariantsPanel({
  product,
  editable,
  onMessage,
  onError,
}: {
  product: Product;
  editable: boolean;
  onMessage: (message: string) => void;
  onError: (message: string) => void;
}) {
  const { can } = usePermissions();
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<ProductVariant | null>(null);
  const [confirmTarget, setConfirmTarget] = useState<ProductVariant | null>(null);
  const [page, setPage] = useState(1);
  const pageSize = 15;
  const totalPages = Math.max(1, Math.ceil(product.variants.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const visibleVariants = product.variants.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize,
  );
  const [busy, setBusy] = useState(false);

  const closeForm = () => {
    setCreating(false);
    setEditing(null);
  };

  const deactivate = async () => {
    if (!confirmTarget) return;
    setBusy(true);
    try {
      await deactivateVariant(product.id, confirmTarget.id);
      onMessage(`Variant “${confirmTarget.sku}” was deactivated.`);
      setConfirmTarget(null);
    } catch (deactivateError) {
      onError(getErrorMessage(deactivateError));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card padding="1rem">
      <SectionTitle
        title="Variants"
        description={
          editable
            ? 'SKUs are globally unique. An active product must keep at least one active variant.'
            : undefined
        }
        actions={editable && <Button onClick={() => setCreating(true)}>Add variant</Button>}
      />
      <Table label="Product variants" minWidth={880}>
        <thead>
          <tr>
            <Th>SKU</Th>
            <Th>Size</Th>
            <Th>Colour</Th>
            <Th>Weight</Th>
            <Th>Stock</Th>
            <Th>Status</Th>
            <Th>Updated</Th>
            {editable && <Th style={{ textAlign: 'right' }}>Actions</Th>}
          </tr>
        </thead>
        <tbody>
          {product.variants.length === 0 ? (
            <TableEmpty
              colSpan={editable ? 8 : 7}
              message={
                editable
                  ? 'No variants yet. Add one before activating the product.'
                  : 'No variants yet.'
              }
            />
          ) : (
            visibleVariants.map((variant) => (
              <tr key={variant.id}>
                <Td>
                  {can(Permission.INVENTORY_READ) && !isMockMode() ? (
                    <LinkButton
                      href={`/admin?sku=${encodeURIComponent(variant.sku)}#warehouse-balances`}
                      label={`Open warehouse stock for ${variant.sku}`}
                      variant="secondary"
                      size="sm"
                    >
                      {variant.sku}
                    </LinkButton>
                  ) : (
                    <code style={{ fontWeight: 600, color: colors.ink }}>{variant.sku}</code>
                  )}
                </Td>
                <Td>{variant.sizeLabel}</Td>
                <Td>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                    <span
                      style={{
                        width: '14px',
                        height: '14px',
                        borderRadius: '50%',
                        border: `1px solid ${colors.borderStrong}`,
                        background: variant.colorHex ?? 'transparent',
                      }}
                    />
                    {variant.colorName}
                  </span>
                </Td>
                <Td>{variant.barcode ?? '—'}</Td>
                <Td>{variant.weightGrams} g</Td>
                <Td>
                  <div
                    style={{
                      display: 'flex',
                      gap: '0.35rem',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                    }}
                  >
                    <span style={{ fontWeight: 600, color: colors.ink }}>
                      {variant.stockOnHand ?? 'Restricted'}
                    </span>
                    {variant.isActive && variant.stockOnHand === 0 ? (
                      <Badge tone="danger">Out of stock</Badge>
                    ) : isMockMode() &&
                      variant.isActive &&
                      variant.stockOnHand <= variant.lowStockThreshold ? (
                      <Badge tone="warning">Low stock</Badge>
                    ) : null}
                  </div>
                  {isMockMode() && (
                    <div style={{ fontSize: '0.72rem', color: colors.soft }}>
                      Threshold {variant.lowStockThreshold}
                    </div>
                  )}
                </Td>
                <Td>
                  <Badge tone={variant.isActive ? 'success' : 'neutral'}>
                    {variant.isActive ? 'Active' : 'Inactive'}
                  </Badge>
                </Td>
                <Td>{formatDateTime(variant.updatedAt)}</Td>
                {editable && (
                  <Td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                    <IconButton
                      icon="edit"
                      label={'Edit variant ' + variant.sku}
                      onClick={() => {
                        setEditing(variant);
                        setCreating(false);
                      }}
                    />
                    {variant.isActive && (
                      <Button
                        size="sm"
                        variant="ghost"
                        style={{ color: '#c53030' }}
                        onClick={() => setConfirmTarget(variant)}
                      >
                        Deactivate
                      </Button>
                    )}
                  </Td>
                )}
              </tr>
            ))
          )}
        </tbody>
      </Table>
      <Pagination
        page={currentPage}
        pageSize={pageSize}
        total={product.variants.length}
        totalPages={totalPages}
        onPageChange={setPage}
      />

      {(creating || editing) && (
        <VariantFormModal
          key={editing?.id ?? 'new'}
          productId={product.id}
          variant={editing}
          onClose={closeForm}
          onSaved={(message) => {
            closeForm();
            onMessage(message);
          }}
        />
      )}

      <ConfirmDialog
        open={confirmTarget !== null}
        title="Deactivate variant"
        message={
          confirmTarget
            ? `Deactivate “${confirmTarget.sku}”? This fails if it is the last active variant of an active product.`
            : ''
        }
        confirmLabel="Deactivate"
        busy={busy}
        onConfirm={() => void deactivate()}
        onCancel={() => setConfirmTarget(null)}
      />
    </Card>
  );
}

function VariantFormModal({
  productId,
  variant,
  onClose,
  onSaved,
}: {
  productId: string;
  variant: ProductVariant | null;
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const [sku, setSku] = useState(variant?.sku ?? '');
  const [barcode, setBarcode] = useState(variant?.barcode ?? '');
  const [sizeLabel, setSizeLabel] = useState(variant?.sizeLabel ?? '');
  const [colorName, setColorName] = useState(variant?.colorName ?? '');
  const [colorHex, setColorHex] = useState(variant?.colorHex ?? '');
  const [weightGrams, setWeightGrams] = useState(String(variant?.weightGrams ?? 500));
  const [stockOnHand, setStockOnHand] = useState(String(variant?.stockOnHand ?? 0));
  const [lowStockThreshold, setLowStockThreshold] = useState(() =>
    String(variant?.lowStockThreshold ?? loadAdminSettings().storefront.lowStockThreshold),
  );
  const [isActive, setIsActive] = useState(variant?.isActive ?? true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [skuCheck, setSkuCheck] = useState<SkuValidation | null>(null);
  const [checkingSku, setCheckingSku] = useState(false);

  const checkSku = async () => {
    if (!sku.trim()) return;
    setCheckingSku(true);
    setError(null);
    try {
      setSkuCheck(await validateSku(sku.trim(), variant?.id));
    } catch (skuError) {
      setError(getErrorMessage(skuError));
    } finally {
      setCheckingSku(false);
    }
  };

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    if (!isMockMode() && !sku.trim()) {
      setError('Enter a SKU.');
      return;
    }
    if (!sizeLabel.trim()) {
      setError('Size label is required.');
      return;
    }
    if (!colorName.trim()) {
      setError('Colour name is required.');
      return;
    }
    if (colorHex.trim() && !/^#[0-9a-f]{6}$/i.test(colorHex.trim())) {
      setError('Colour hex must be a six-digit hex value such as #000080.');
      return;
    }
    const weight = Number(weightGrams);
    if (!Number.isInteger(weight) || weight < 0 || weight > 100000) {
      setError('Weight must be an integer between 0 and 100000 grams.');
      return;
    }
    const stock = Number(stockOnHand);
    const lowStock = Number(lowStockThreshold);
    if (!Number.isInteger(stock) || stock < 0 || stock > 1000000) {
      setError('Stock on hand must be an integer between 0 and 1000000.');
      return;
    }
    if (!Number.isInteger(lowStock) || lowStock < 0 || lowStock > 100000) {
      setError('Low-stock threshold must be an integer between 0 and 100000.');
      return;
    }
    if (skuCheck && !skuCheck.available && sku.trim() === skuCheck.normalized) {
      setError('This SKU is already in use. Choose the suggestion or a different value.');
      return;
    }

    setBusy(true);
    try {
      const body = {
        sku: sku.trim() || undefined,
        barcode: barcode.trim() || null,
        sizeLabel: sizeLabel.trim(),
        colorName: colorName.trim(),
        colorHex: colorHex.trim() ? colorHex.trim().toUpperCase() : null,
        weightGrams: weight,
        ...(isMockMode() ? { stockOnHand: stock, lowStockThreshold: lowStock } : {}),
        isActive,
      };
      if (variant) {
        await updateVariant(productId, variant.id, body);
        onSaved(`Variant “${sku.trim() || variant.sku}” was updated.`);
      } else {
        await createVariant(productId, body);
        onSaved(`Variant “${sku.trim() || sizeLabel.trim()}” was created.`);
      }
    } catch (submitError) {
      setError(getErrorMessage(submitError));
      setBusy(false);
    }
  };

  return (
    <Modal
      open
      title={variant ? 'Edit variant' : 'Add variant'}
      description="SKUs are normalised to uppercase with hyphens and must be unique across the catalogue."
      onClose={busy ? () => undefined : onClose}
      width={620}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" form="variant-form" disabled={busy}>
            {busy ? 'Saving…' : variant ? 'Save variant' : 'Create variant'}
          </Button>
        </>
      }
    >
      <form id="variant-form" onSubmit={onSubmit}>
        {error && <ErrorBanner>{error}</ErrorBanner>}
        <Field
          label="SKU"
          htmlFor="variant-sku"
          hint={
            isMockMode() ? 'Leave blank to generate a SKU.' : 'The SKU is fixed after creation.'
          }
        >
          <div style={{ display: 'flex', gap: '0.4rem' }}>
            <TextInput
              id="variant-sku"
              readOnly={!isMockMode() && Boolean(variant)}
              value={sku}
              onChange={(event) => {
                setSku(event.target.value);
                setSkuCheck(null);
              }}
              maxLength={64}
              placeholder="OXF-NAVY-S"
            />
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void checkSku()}
              disabled={checkingSku || !sku.trim()}
            >
              {checkingSku ? 'Checking…' : 'Check'}
            </Button>
          </div>
        </Field>
        {skuCheck && (
          <div
            style={{
              marginTop: '-0.5rem',
              marginBottom: '0.9rem',
              fontSize: '0.8rem',
              color: skuCheck.available ? colors.success : colors.danger,
            }}
          >
            {skuCheck.available
              ? `Available as “${skuCheck.normalized}”.`
              : `“${skuCheck.normalized}” is unavailable.`}
            {skuCheck.suggestion && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setSku(skuCheck.suggestion ?? '');
                  setSkuCheck(null);
                }}
              >
                Use {skuCheck.suggestion}
              </Button>
            )}
          </div>
        )}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0 1rem' }}>
          <Field label="Size label" htmlFor="variant-size" required>
            <TextInput
              id="variant-size"
              value={sizeLabel}
              onChange={(event) => setSizeLabel(event.target.value)}
              maxLength={30}
              placeholder="S / 32 / 4Y"
            />
          </Field>
          <Field label="Colour name" htmlFor="variant-colour" required>
            <TextInput
              id="variant-colour"
              value={colorName}
              onChange={(event) => setColorName(event.target.value)}
              maxLength={50}
              placeholder="Navy"
            />
          </Field>
          <Field label="Colour hex" htmlFor="variant-hex">
            <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
              <TextInput
                id="variant-hex"
                value={colorHex}
                onChange={(event) => setColorHex(event.target.value)}
                maxLength={7}
                placeholder="#000080"
              />
              <input
                type="color"
                aria-label="Pick colour"
                value={/^#[0-9a-f]{6}$/i.test(colorHex) ? colorHex : '#000000'}
                onChange={(event) => setColorHex(event.target.value.toUpperCase())}
                style={{ width: '38px', height: '36px', border: 'none', background: 'transparent' }}
              />
            </div>
          </Field>
          <Field label="Weight (grams)" htmlFor="variant-weight">
            <TextInput
              id="variant-weight"
              type="number"
              min={0}
              max={100000}
              step={1}
              value={weightGrams}
              onChange={(event) => setWeightGrams(event.target.value)}
            />
          </Field>
          {isMockMode() && (
            <>
              <Field
                label="Stock on hand"
                htmlFor="variant-stock"
                hint="Mock inventory display until Phase 7 inventory ledger is integrated."
              >
                <TextInput
                  id="variant-stock"
                  type="number"
                  min={0}
                  max={1000000}
                  step={1}
                  value={stockOnHand}
                  onChange={(event) => setStockOnHand(event.target.value)}
                />
              </Field>
              <Field label="Low-stock threshold" htmlFor="variant-low-stock">
                <TextInput
                  id="variant-low-stock"
                  type="number"
                  min={0}
                  max={100000}
                  step={1}
                  value={lowStockThreshold}
                  onChange={(event) => setLowStockThreshold(event.target.value)}
                />
              </Field>
            </>
          )}
        </div>
        <Field label="Barcode" htmlFor="variant-barcode">
          <TextInput
            id="variant-barcode"
            value={barcode}
            onChange={(event) => setBarcode(event.target.value)}
            maxLength={64}
          />
        </Field>
        <CheckboxField label="Active" checked={isActive} onChange={setIsActive} />
      </form>
    </Modal>
  );
}

// ── Media ────────────────────────────────────────────────────────────────────

function MediaPanel({
  product,
  onMessage,
  onError,
}: {
  product: Product;
  onMessage: (message: string) => void;
  onError: (message: string) => void;
}) {
  const [url, setUrl] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [fileKey, setFileKey] = useState(0);
  const [replacement, setReplacement] = useState<ProductImage | null>(null);
  const [altText, setAltText] = useState('');
  const [variantId, setVariantId] = useState('');
  const [isPrimary, setIsPrimary] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmTarget, setConfirmTarget] = useState<ProductImage | null>(null);

  const images = [...product.images].sort((a, b) => a.sortOrder - b.sortOrder);

  const add = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    if (
      !file &&
      (!url.trim() ||
        (isMockMode() ? !/^https?:\/\//i.test(url.trim()) : !url.trim().startsWith('/images/')))
    ) {
      setError(
        isMockMode()
          ? 'Enter an absolute image URL.'
          : 'Choose an image file or enter a local path under /images/.',
      );
      return;
    }
    if (!isMockMode() && !altText.trim()) {
      setError('Enter a description for the image.');
      return;
    }
    if (file && file.size > 3 * 1024 * 1024) {
      setError('Image limit is 3 MiB.');
      return;
    }
    setBusy(true);
    try {
      const source = file ? (await uploadCatalogueImage(file)).url : url.trim();
      await addImage(product.id, {
        url: source,
        replacesId: replacement?.id,
        altText: altText.trim() || undefined,
        variantId: variantId || null,
        isPrimary: isPrimary && !variantId,
        sortOrder: images.length,
      });
      setUrl('');
      setFile(null);
      setFileKey((key) => key + 1);
      setReplacement(null);
      setAltText('');
      setVariantId('');
      setIsPrimary(false);
      onMessage(replacement ? 'Image replaced.' : 'Image added.');
    } catch (addError) {
      onError(getErrorMessage(addError));
    } finally {
      setBusy(false);
    }
  };

  const makePrimary = async (image: ProductImage) => {
    setBusy(true);
    try {
      await updateImage(product.id, image.id, { isPrimary: true });
      onMessage('Primary image updated.');
    } catch (primaryError) {
      onError(getErrorMessage(primaryError));
    } finally {
      setBusy(false);
    }
  };

  const move = async (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= images.length) return;
    const ids = images.map((image) => image.id);
    [ids[index], ids[target]] = [ids[target], ids[index]];
    setBusy(true);
    try {
      await reorderImages(product.id, ids);
      onMessage('Image order updated.');
    } catch (reorderError) {
      onError(getErrorMessage(reorderError));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!confirmTarget) return;
    setBusy(true);
    try {
      await removeImage(product.id, confirmTarget.id);
      onMessage(isMockMode() ? 'Image removed.' : 'Image retired.');
      setConfirmTarget(null);
    } catch (removeError) {
      onError(getErrorMessage(removeError));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <Card style={{ marginBottom: '1rem' }}>
        <SectionTitle
          title={replacement ? 'Replace image' : 'Add image'}
          description="Only product-level images can be primary. Variant images appear with their variant."
        />
        <form onSubmit={add}>
          {error && <ErrorBanner>{error}</ErrorBanner>}
          {!isMockMode() && (
            <Field label="Upload JPEG, PNG or WebP" htmlFor="image-file" hint="Maximum 3 MiB.">
              <input
                key={fileKey}
                id="image-file"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(event) => setFile(event.target.files?.[0] ?? null)}
              />
            </Field>
          )}
          <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '0 1rem' }}>
            <Field label="Image URL" htmlFor="image-url">
              <TextInput
                id="image-url"
                disabled={Boolean(file)}
                value={url}
                onChange={(event) => setUrl(event.target.value)}
                maxLength={500}
                placeholder="https://…"
              />
            </Field>
            <Field label="Alt text" htmlFor="image-alt">
              <TextInput
                id="image-alt"
                value={altText}
                onChange={(event) => setAltText(event.target.value)}
                maxLength={200}
              />
            </Field>
          </div>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              gap: '0 1rem',
              alignItems: 'start',
            }}
          >
            <Field label="Variant (optional)" htmlFor="image-variant">
              <Select
                id="image-variant"
                disabled={Boolean(replacement)}
                value={variantId}
                onChange={(event) => {
                  setVariantId(event.target.value);
                  if (event.target.value) setIsPrimary(false);
                }}
              >
                <option value="">Product-level</option>
                {product.variants.map((variant) => (
                  <option key={variant.id} value={variant.id}>
                    {variant.sku} · {variant.sizeLabel} / {variant.colorName}
                  </option>
                ))}
              </Select>
            </Field>
            <div style={{ paddingTop: '1.6rem' }}>
              <CheckboxField
                label="Primary image"
                description="Product-level images only."
                checked={isPrimary}
                onChange={setIsPrimary}
                disabled={Boolean(variantId)}
              />
            </div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '0.75rem' }}>
            {replacement && (
              <Button
                type="button"
                variant="ghost"
                disabled={busy}
                onClick={() => {
                  setReplacement(null);
                  setVariantId('');
                  setAltText('');
                }}
              >
                Cancel replacement
              </Button>
            )}
            <Button type="submit" disabled={busy}>
              {busy ? 'Saving…' : replacement ? 'Replace image' : 'Add image'}
            </Button>
          </div>
        </form>
      </Card>

      <Card padding="1rem">
        <SectionTitle
          title="Gallery"
          description={`${images.length} image(s), in display order.`}
        />
        {images.length === 0 ? (
          <p style={{ margin: 0, padding: '1rem 0', fontSize: '0.85rem', color: colors.soft }}>
            No images yet.
          </p>
        ) : (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))',
              gap: '0.75rem',
            }}
          >
            {images.map((image, index) => {
              const variant = product.variants.find((item) => item.id === image.variantId);
              return (
                <div
                  key={image.id}
                  style={{
                    border: `1px solid ${colors.border}`,
                    borderRadius: '8px',
                    overflow: 'hidden',
                  }}
                >
                  <MediaImage
                    src={image.url}
                    alt={image.altText ?? product.titleTranslations.en}
                    style={{ height: '180px' }}
                  />
                  <div style={{ padding: '0.6rem 0.7rem' }}>
                    <div
                      style={{
                        display: 'flex',
                        gap: '0.3rem',
                        flexWrap: 'wrap',
                        marginBottom: '0.35rem',
                      }}
                    >
                      {image.isPrimary && <Badge tone="success">Primary</Badge>}
                      <Badge tone={image.variantId ? 'purple' : 'info'}>
                        {variant ? variant.sku : 'Product'}
                      </Badge>
                    </div>
                    <div
                      style={{
                        fontSize: '0.75rem',
                        color: colors.soft,
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                      title={image.url}
                    >
                      {image.altText || image.url}
                    </div>
                    <div
                      style={{
                        display: 'flex',
                        gap: '0.15rem',
                        marginTop: '0.5rem',
                        flexWrap: 'wrap',
                      }}
                    >
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={index === 0 || busy}
                        onClick={() => void move(index, -1)}
                      >
                        ↑
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={index === images.length - 1 || busy}
                        onClick={() => void move(index, 1)}
                      >
                        ↓
                      </Button>
                      {!image.isPrimary && !image.variantId && (
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={busy}
                          onClick={() => void makePrimary(image)}
                        >
                          Set primary
                        </Button>
                      )}
                      {!isMockMode() && (
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={busy}
                          onClick={() => {
                            setReplacement(image);
                            setVariantId(image.variantId ?? '');
                            setAltText(image.altText ?? '');
                            setUrl('');
                            document.getElementById('image-file')?.focus();
                          }}
                        >
                          Replace
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={busy}
                        onClick={() => setConfirmTarget(image)}
                      >
                        {isMockMode() ? 'Remove' : 'Retire'}
                      </Button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      <ConfirmDialog
        open={confirmTarget !== null}
        title={isMockMode() ? 'Remove image' : 'Retire image'}
        message={
          isMockMode()
            ? 'Remove this image from the product gallery? If it was primary, the next product-level image becomes primary.'
            : 'Retire this image from the active gallery? Existing image links will stay accessible.'
        }
        confirmLabel={isMockMode() ? 'Remove' : 'Retire'}
        busy={busy}
        onConfirm={() => void remove()}
        onCancel={() => setConfirmTarget(null)}
      />
    </div>
  );
}

// ── Attributes ───────────────────────────────────────────────────────────────

interface AttributeDraft {
  id?: string;
  name: string;
  value: string;
}

function AttributesPanel({
  product,
  onMessage,
  onError,
}: {
  product: Product;
  onMessage: (message: string) => void;
  onError: (message: string) => void;
}) {
  const [rows, setRows] = useState<AttributeDraft[]>(
    product.attributes.map((attribute) => ({
      id: attribute.id,
      name: attribute.name,
      value: attribute.value,
    })),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    if (rows.some((row) => !row.name.trim() || !row.value.trim())) {
      setError('Every attribute needs a name and a value.');
      return;
    }
    const names = rows.map((row) => row.name.trim().toLowerCase());
    if (new Set(names).size !== names.length) {
      setError('Attribute names must be unique within a product.');
      return;
    }
    setBusy(true);
    try {
      const attributes: ProductAttribute[] = rows.map((row, index) => ({
        id: row.id,
        name: row.name.trim(),
        value: row.value.trim(),
        sortOrder: index,
      }));
      await replaceAttributes(product.id, attributes);
      onMessage('Attributes saved.');
    } catch (saveError) {
      onError(getErrorMessage(saveError));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <SectionTitle
        title="Attributes"
        description="Enter product-specific facts such as closure, lining, fabric weight or capacity."
        actions={
          <Button
            variant="subtle"
            size="sm"
            onClick={() => setRows((current) => [...current, { name: '', value: '' }])}
          >
            + Add attribute
          </Button>
        }
      />
      <form onSubmit={save}>
        {error && <ErrorBanner>{error}</ErrorBanner>}
        {rows.length === 0 ? (
          <p style={{ fontSize: '0.85rem', color: colors.soft }}>
            No attributes yet. Add fabric, fit, or care highlights.
          </p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
            {rows.map((row, index) => (
              <div key={`attribute-${index}`} style={{ display: 'flex', gap: '0.5rem' }}>
                <TextInput
                  aria-label={`Attribute ${index + 1} name`}
                  value={row.name}
                  onChange={(event) =>
                    setRows((current) =>
                      current.map((item, itemIndex) =>
                        itemIndex === index ? { ...item, name: event.target.value } : item,
                      ),
                    )
                  }
                  placeholder="Material"
                  maxLength={50}
                  style={{ maxWidth: '220px' }}
                />
                <TextInput
                  aria-label={`Attribute ${index + 1} value`}
                  value={row.value}
                  onChange={(event) =>
                    setRows((current) =>
                      current.map((item, itemIndex) =>
                        itemIndex === index ? { ...item, value: event.target.value } : item,
                      ),
                    )
                  }
                  placeholder="100% Cotton"
                  maxLength={255}
                />
                <Button
                  disabled={!isMockMode() && Boolean(row.id)}
                  size="sm"
                  variant="ghost"
                  style={{ color: '#c53030' }}
                  onClick={() =>
                    setRows((current) => current.filter((_, itemIndex) => itemIndex !== index))
                  }
                >
                  Remove
                </Button>
              </div>
            ))}
          </div>
        )}
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '1rem' }}>
          <Button type="submit" disabled={busy}>
            {busy ? 'Saving…' : 'Save attributes'}
          </Button>
        </div>
      </form>
    </Card>
  );
}
