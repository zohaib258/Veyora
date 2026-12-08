'use client';

import { Permission } from '@veyora/types';
import { usePermissions } from '@/lib/permissions';

import { isMockMode } from '@/lib/mock-mode';

import { useParams } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import {
  PriceListForm,
  type PriceListFormValues,
} from '@/components/admin/pricing/price-list-form';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  ErrorBanner,
  Field,
  InfoBanner,
  LinkButton,
  IconButton,
  LoadingState,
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
} from '@/components/admin/ui';
import { getErrorMessage } from '@/lib/errors';
import { formatDate, formatDateTime } from '@/lib/format';
import { getProducts } from '@/lib/services/catalogue.service';
import {
  deletePriceItem,
  formatMoney,
  getPriceItems,
  getPriceList,
  toDecimalString,
  toMinorUnits,
  updatePriceList,
  upsertPriceItems,
  type PaginatedResponse,
  type PriceList,
  type PriceListItem,
} from '@/lib/services/pricing.service';
import { useAsyncData } from '@/lib/use-async-data';

const PAGE_SIZE = 10;
type TabId = 'prices' | 'settings';

interface PriceListDetailData {
  list: PriceList;
  items: PaginatedResponse<PriceListItem>;
}

export default function PriceListDetailPage() {
  const canWrite = usePermissions().can(Permission.CATALOG_WRITE);
  const params = useParams();
  const id = Array.isArray(params.id) ? params.id[0] : (params.id ?? '');

  const [tab, setTab] = useState<TabId>('prices');
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [success, setSuccess] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const { data, loading, error, reload } = useAsyncData<PriceListDetailData>(async () => {
    const [list, items] = await Promise.all([
      getPriceList(id),
      getPriceItems(id, { page, limit: PAGE_SIZE, search: search || undefined }),
    ]);
    return { list, items };
  }, [id, page, search]);

  const onMessage = (message: string) => {
    setSuccess(message);
    setActionError(null);
    reload();
  };

  const list = data?.list;
  const [confirmDeactivate, setConfirmDeactivate] = useState(false);
  const [deactivating, setDeactivating] = useState(false);
  const deactivate = async () => {
    if (!list || deactivating) return;
    setDeactivating(true);
    setSuccess(null);
    setActionError(null);
    try {
      await updatePriceList(list.id, { isActive: false });
      setConfirmDeactivate(false);
      onMessage('Price list deactivated. Its prices remain available for editing.');
    } catch (error) {
      setConfirmDeactivate(false);
      setActionError(getErrorMessage(error));
    } finally {
      setDeactivating(false);
    }
  };

  return (
    <div>
      <PageHeader
        eyebrow="Pricing / Price list"
        title={list ? list.name : 'Price list'}
        description={
          list
            ? `${list.marketCode} · ${list.currency.code} · ${formatDate(list.validFrom)} → ${
                list.validTo ? formatDate(list.validTo) : 'Open-ended'
              }`
            : 'Loading price list…'
        }
        actions={
          <>
            {list && (
              <>
                <Badge tone={list.isActive ? 'success' : 'neutral'}>
                  {list.isActive ? 'Active' : 'Inactive'}
                </Badge>
                <Badge tone={list.isCurrentlyValid ? 'info' : 'warning'}>
                  {list.isCurrentlyValid ? 'Valid now' : 'Outside window'}
                </Badge>
              </>
            )}
            {canWrite && list?.isActive && (
              <Button variant="danger" onClick={() => setConfirmDeactivate(true)}>
                Deactivate price list
              </Button>
            )}
            <LinkButton href="/admin/pricing" variant="secondary">
              Back to price lists
            </LinkButton>
          </>
        }
      />

      <ConfirmDialog
        open={confirmDeactivate}
        title="Deactivate price list?"
        message="This stops storefront price resolution for this list. You can reactivate it in Settings."
        confirmLabel="Deactivate"
        busy={deactivating}
        onCancel={() => setConfirmDeactivate(false)}
        onConfirm={() => void deactivate()}
      />
      {error && (
        <ErrorBanner>
          {error} <Button onClick={reload}>Retry</Button>
        </ErrorBanner>
      )}
      {actionError && <ErrorBanner>{actionError}</ErrorBanner>}
      {success && <SuccessBanner>{success}</SuccessBanner>}

      {loading && !data ? (
        <LoadingState label="Loading price list…" />
      ) : data && list ? (
        <>
          <Tabs<TabId>
            tabs={[
              { id: 'prices', label: `Prices (${list.itemCount})` },
              ...(canWrite ? [{ id: 'settings' as const, label: 'Settings' }] : []),
            ]}
            active={tab}
            onChange={setTab}
          />

          {canWrite && tab === 'settings' && (
            <PriceListForm
              key={list.updatedAt}
              initial={list}
              submitLabel="Save settings"
              cancelHref="/admin/pricing"
              onSubmit={async (values: PriceListFormValues) => {
                await updatePriceList(list.id, {
                  name: values.name,
                  isActive: values.isActive,
                  validFrom: values.validFrom,
                  validTo: values.validTo,
                });
                setSuccess('Price list settings saved.');
                setActionError(null);
                reload();
              }}
            />
          )}

          {tab === 'prices' && (
            <>
              {!list.isCurrentlyValid && (
                <InfoBanner>
                  This list is not currently valid. The storefront will not resolve prices from it
                  until it is active and inside its validity window.
                </InfoBanner>
              )}
              <PriceItemsPanel
                canWrite={canWrite}
                list={list}
                items={data.items}
                searchInput={searchInput}
                onSearchInput={setSearchInput}
                onSearch={(value) => {
                  setPage(1);
                  setSearch(value);
                }}
                onPageChange={setPage}
                onMessage={onMessage}
                onError={setActionError}
              />
            </>
          )}
        </>
      ) : null}
    </div>
  );
}

function PriceItemsPanel({
  canWrite,
  list,
  items,
  searchInput,
  onSearchInput,
  onSearch,
  onPageChange,
  onMessage,
  onError,
}: {
  canWrite: boolean;
  list: PriceList;
  items: PaginatedResponse<PriceListItem>;
  searchInput: string;
  onSearchInput: (value: string) => void;
  onSearch: (value: string) => void;
  onPageChange: (page: number) => void;
  onMessage: (message: string) => void;
  onError: (message: string) => void;
}) {
  const [variantId, setVariantId] = useState('');
  const [variantLabel, setVariantLabel] = useState('');
  const [productPage, setProductPage] = useState(1);
  const [productQuery, setProductQuery] = useState('');
  const [productSearch, setProductSearch] = useState('');
  const products = useAsyncData(
    () =>
      canWrite
        ? getProducts({ page: productPage, limit: 10, q: productSearch || undefined })
        : Promise.resolve(null),
    [canWrite, productPage, productSearch],
  );
  const searchProducts = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setProductPage(1);
    setProductSearch(productQuery.trim());
  };
  const [amount, setAmount] = useState('');
  const [compareAt, setCompareAt] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmTarget, setConfirmTarget] = useState<PriceListItem | null>(null);

  const resetForm = () => {
    setVariantId('');
    setVariantLabel('');
    setAmount('');
    setCompareAt('');
    setEditingId(null);
    setFormError(null);
  };

  const startEdit = (item: PriceListItem) => {
    setEditingId(item.id);
    setVariantId(item.variant.id);
    setVariantLabel(item.variant.sku);
    setAmount(toDecimalString(item.amountMinorUnits, list.currency.decimalDigits));
    setCompareAt(
      item.compareAtAmountMinorUnits
        ? toDecimalString(item.compareAtAmountMinorUnits, list.currency.decimalDigits)
        : '',
    );
    setFormError(null);
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);
    if (!variantId) {
      setFormError('Select a variant.');
      return;
    }

    let amountMinor: string;
    let compareAtMinor: string | null = null;
    try {
      amountMinor = toMinorUnits(amount, list.currency.decimalDigits);
      if (compareAt.trim()) {
        compareAtMinor = toMinorUnits(compareAt, list.currency.decimalDigits);
      }
    } catch (parseError) {
      setFormError(getErrorMessage(parseError));
      return;
    }

    if (compareAtMinor !== null && BigInt(compareAtMinor) < BigInt(amountMinor)) {
      setFormError('Compare-at amount must be greater than or equal to the price.');
      return;
    }

    setBusy(true);
    try {
      const result = await upsertPriceItems(list.id, [
        {
          variantId,
          amountMinorUnits: amountMinor,
          compareAtAmountMinorUnits: compareAtMinor,
        },
      ]);
      resetForm();
      onMessage(
        `Price saved (${result.created} created, ${result.updated} updated). Item rows refreshed.`,
      );
    } catch (submitError) {
      onError(getErrorMessage(submitError));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!confirmTarget) return;
    setBusy(true);
    try {
      await deletePriceItem(list.id, confirmTarget.id);
      onMessage(`Price for “${confirmTarget.variant.sku}” was removed.`);
      setConfirmTarget(null);
    } catch (removeError) {
      onError(getErrorMessage(removeError));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      {canWrite && (
        <Card style={{ marginBottom: '1rem' }}>
          <SectionTitle
            title={editingId ? 'Update variant price' : 'Add or update variant price'}
            description="Amounts are entered in major units and converted to exact minor-unit strings."
            actions={
              editingId ? (
                <Button size="sm" variant="secondary" onClick={resetForm}>
                  Cancel edit
                </Button>
              ) : undefined
            }
          />
          {!editingId && (
            <>
              <form className="admin-toolbar" onSubmit={searchProducts}>
                <Field label="Find a product" htmlFor="price-product-search">
                  <TextInput
                    id="price-product-search"
                    value={productQuery}
                    onChange={(event) => setProductQuery(event.target.value)}
                    placeholder="Product name or SKU"
                  />
                </Field>
                <Button type="submit" variant="secondary">
                  Search products
                </Button>
              </form>
              {products.error && (
                <ErrorBanner>
                  {products.error}{' '}
                  <Button variant="secondary" size="sm" onClick={products.reload}>
                    Retry
                  </Button>
                </ErrorBanner>
              )}
            </>
          )}
          <form onSubmit={submit}>
            {formError && <ErrorBanner>{formError}</ErrorBanner>}
            <div className="admin-responsive-fields">
              <Field label="Variant" htmlFor="price-variant" required>
                <Select
                  id="price-variant"
                  value={variantId}
                  onChange={(event) => {
                    setVariantId(event.target.value);
                    const option = event.target.selectedOptions[0];
                    setVariantLabel(option?.textContent?.trim() ?? '');
                  }}
                  disabled={Boolean(editingId) || products.loading}
                >
                  <option value="">
                    {products.loading
                      ? 'Loading products…'
                      : products.data?.data.length === 0
                        ? 'No matching products'
                        : 'Select a variant'}
                  </option>
                  {variantId &&
                    (editingId ||
                      !products.data?.data.some((product) =>
                        product.variants.some((variant) => variant.id === variantId),
                      )) && <option value={variantId}>{variantLabel}</option>}
                  {!editingId &&
                    !products.loading &&
                    products.data?.data.map((product) => (
                      <optgroup key={product.id} label={product.titleTranslations.en}>
                        {product.variants.map((variant) => (
                          <option key={variant.id} value={variant.id}>
                            {variant.sku} · {variant.sizeLabel} / {variant.colorName}
                            {variant.isActive ? '' : ' (inactive)'}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                </Select>
              </Field>
              <Field
                label={`Price (${list.currency.code})`}
                htmlFor="price-amount"
                hint={`${list.currency.decimalDigits} decimal places`}
                required
              >
                <TextInput
                  id="price-amount"
                  inputMode="decimal"
                  value={amount}
                  onChange={(event) => setAmount(event.target.value)}
                  placeholder="1299.00"
                />
              </Field>
              <Field
                label={`Compare-at (${list.currency.code})`}
                htmlFor="price-compare-at"
                hint="Optional; must be ≥ price."
              >
                <TextInput
                  id="price-compare-at"
                  inputMode="decimal"
                  value={compareAt}
                  onChange={(event) => setCompareAt(event.target.value)}
                  placeholder="1599.00"
                />
              </Field>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <Button type="submit" disabled={busy}>
                {busy ? 'Saving…' : editingId ? 'Update price' : 'Upsert price'}
              </Button>
            </div>
          </form>
          {!editingId && products.data && (
            <Pagination
              page={products.data.page}
              totalPages={products.data.totalPages}
              total={products.data.total}
              pageSize={products.data.limit}
              onPageChange={setProductPage}
              disabled={products.loading}
            />
          )}
        </Card>
      )}

      <Card padding="1rem">
        <form
          onSubmit={(event) => {
            event.preventDefault();
            onSearch(searchInput.trim());
          }}
          style={{ display: 'flex', gap: '0.5rem', alignItems: 'flex-end', marginBottom: '0.5rem' }}
        >
          <div style={{ flex: '1 1 240px', maxWidth: '340px' }}>
            <Field label="Search by SKU" htmlFor="price-item-search">
              <TextInput
                id="price-item-search"
                value={searchInput}
                onChange={(event) => onSearchInput(event.target.value)}
                placeholder="OXF-NAVY-S"
              />
            </Field>
          </div>
          <Button type="submit" variant="secondary" style={{ marginBottom: '0.9rem' }}>
            Search
          </Button>
        </form>

        <Table label="Product and variant prices" minWidth={820}>
          <thead>
            <tr>
              <Th>Variant</Th>
              <Th>Price</Th>
              <Th>Compare-at</Th>
              <Th>Updated</Th>
              <Th style={{ textAlign: 'right' }}>Actions</Th>
            </tr>
          </thead>
          <tbody>
            {items.data.length === 0 ? (
              <TableEmpty colSpan={5} message="No prices in this list yet." />
            ) : (
              items.data.map((item) => (
                <tr key={item.id}>
                  <Td>
                    <div style={{ fontWeight: 600, color: colors.ink }}>
                      <code>{item.variant.sku}</code>
                    </div>
                    <div style={{ fontSize: '0.78rem', color: colors.soft }}>
                      {item.variant.sizeLabel} / {item.variant.colorName}
                      {item.variant.isActive ? '' : ' · inactive'}
                    </div>
                  </Td>
                  <Td style={{ fontWeight: 600 }}>
                    {formatMoney(item.amountMinorUnits, list.currency)}
                  </Td>
                  <Td>
                    {item.compareAtAmountMinorUnits ? (
                      <span style={{ color: colors.soft, textDecoration: 'line-through' }}>
                        {formatMoney(item.compareAtAmountMinorUnits, list.currency)}
                      </span>
                    ) : (
                      '—'
                    )}
                  </Td>
                  <Td>{formatDateTime(item.updatedAt)}</Td>
                  <Td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                    {canWrite && (
                      <IconButton icon="edit" label="Edit price" onClick={() => startEdit(item)} />
                    )}
                    {canWrite && isMockMode() && (
                      <Button
                        size="sm"
                        variant="ghost"
                        style={{ color: '#c53030' }}
                        onClick={() => setConfirmTarget(item)}
                      >
                        Remove
                      </Button>
                    )}
                  </Td>
                </tr>
              ))
            )}
          </tbody>
        </Table>

        <Pagination
          page={items.page}
          totalPages={items.totalPages}
          total={items.total}
          pageSize={items.limit}
          onPageChange={onPageChange}
          disabled={busy}
        />
      </Card>

      <ConfirmDialog
        open={confirmTarget !== null}
        title="Remove price"
        message={
          confirmTarget
            ? `Remove the price for “${confirmTarget.variant.sku}”? The variant remains in the catalogue.`
            : ''
        }
        confirmLabel="Remove"
        busy={busy}
        onConfirm={() => void remove()}
        onCancel={() => setConfirmTarget(null)}
      />
    </div>
  );
}
