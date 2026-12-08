'use client';

import { isMockMode } from '@/lib/mock-mode';

import { useMemo, useState } from 'react';
import { buildCategoryRows } from '@/lib/catalogue-utils';
import { MediaImage } from '@/components/admin/media-image';
import { getErrorMessage } from '@/lib/errors';
import {
  deactivateCategory,
  getAdminCategories,
  updateCategory,
  type Category,
} from '@/lib/services/catalogue.service';
import { useAsyncData } from '@/lib/use-async-data';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  ErrorBanner,
  InfoBanner,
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
} from '@/components/admin/ui';

const PAGE_SIZE = 20;

export default function CategoriesPage() {
  const { data, loading, error, reload } = useAsyncData<Category[]>(() => getAdminCategories(), []);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [level, setLevel] = useState('');
  const [page, setPage] = useState(1);
  const [success, setSuccess] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmTarget, setConfirmTarget] = useState<Category | null>(null);

  const rows = useMemo(() => {
    const all = buildCategoryRows(data ?? []);
    const query = search.trim().toLowerCase();
    return all.filter(
      ({ category }) =>
        (!status || category.isActive === (status === 'active')) &&
        (!level || Boolean(category.parentId) === (level === 'child')) &&
        (!query ||
          category.nameTranslations.en.toLowerCase().includes(query) ||
          (category.nameTranslations.ur ?? '').toLowerCase().includes(query) ||
          category.slug.toLowerCase().includes(query)),
    );
  }, [data, search, status, level]);
  const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const visibleRows = rows.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const deactivate = async () => {
    if (!confirmTarget) return;
    setBusy(true);
    setActionError(null);
    setSuccess(null);
    try {
      await deactivateCategory(confirmTarget.id);
      setSuccess(`“${confirmTarget.nameTranslations.en}” was deactivated.`);
      setConfirmTarget(null);
      reload();
    } catch (deactivateError) {
      setActionError(getErrorMessage(deactivateError));
    } finally {
      setBusy(false);
    }
  };

  const activate = async (category: Category) => {
    setBusy(true);
    setActionError(null);
    setSuccess(null);
    try {
      await updateCategory(category.id, { isActive: true });
      setSuccess(`“${category.nameTranslations.en}” was activated.`);
      reload();
    } catch (activateError) {
      setActionError(getErrorMessage(activateError));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <PageHeader
        eyebrow="Catalogue"
        title="Categories"
        description="The full category tree, including inactive nodes. Deactivation is only allowed for leaf categories with no products."
        actions={
          isMockMode() && (
            <LinkButton href="/admin/catalogue/categories/new">New category</LinkButton>
          )
        }
      />

      {error && (
        <ErrorBanner>
          {error}{' '}
          <Button variant="secondary" size="sm" onClick={reload}>
            Retry
          </Button>
        </ErrorBanner>
      )}
      {!isMockMode() && (
        <InfoBanner>
          Category creation and status changes are available in development preview.
        </InfoBanner>
      )}
      {actionError && <ErrorBanner>{actionError}</ErrorBanner>}
      {success && <SuccessBanner>{success}</SuccessBanner>}

      <Card padding="1rem">
        <div className="admin-toolbar">
          <div style={{ flex: '1 1 260px', maxWidth: '360px' }}>
            <Field label="Search categories" htmlFor="category-search">
              <TextInput
                id="category-search"
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                  setPage(1);
                }}
                placeholder="Name or slug"
              />
            </Field>
          </div>
          <Field label="Status" htmlFor="category-status">
            <Select
              id="category-status"
              value={status}
              onChange={(event) => {
                setStatus(event.target.value);
                setPage(1);
              }}
            >
              <option value="">All statuses</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </Select>
          </Field>
          <Field label="Level" htmlFor="category-level">
            <Select
              id="category-level"
              value={level}
              onChange={(event) => {
                setLevel(event.target.value);
                setPage(1);
              }}
            >
              <option value="">All levels</option>
              <option value="root">Top-level</option>
              <option value="child">Subcategory</option>
            </Select>
          </Field>
          <div style={{ fontSize: '0.8rem', color: colors.soft, paddingBottom: '0.9rem' }}>
            {rows.length} categor{rows.length === 1 ? 'y' : 'ies'}
          </div>
        </div>

        {loading && !data ? (
          <LoadingState label="Loading category tree…" />
        ) : (
          <Table minWidth={820} label="Categories">
            <thead>
              <tr>
                <Th>Category</Th>
                <Th>Slug</Th>
                <Th>Image</Th>
                <Th>Audience</Th>
                <Th>Order</Th>
                <Th>Status</Th>
                <Th style={{ textAlign: 'right' }}>Actions</Th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <TableEmpty
                  colSpan={7}
                  message={
                    error ? 'Categories could not be loaded.' : 'No categories match these filters.'
                  }
                />
              ) : (
                visibleRows.map(({ category, depth }) => (
                  <tr key={category.id}>
                    <Td>
                      <div style={{ paddingLeft: `${depth * 1.1}rem` }}>
                        <div style={{ fontWeight: 600, color: colors.ink }}>
                          {depth > 0 && (
                            <span style={{ color: colors.borderStrong, marginRight: '0.4rem' }}>
                              └
                            </span>
                          )}
                          {category.nameTranslations.en}
                        </div>
                        {category.nameTranslations.ur && (
                          <div style={{ fontSize: '0.78rem', color: colors.soft }} dir="rtl">
                            {category.nameTranslations.ur}
                          </div>
                        )}
                      </div>
                    </Td>
                    <Td>
                      <code style={{ fontSize: '0.78rem', color: colors.muted }}>
                        {category.slug}
                      </code>
                    </Td>
                    <Td>
                      {category.imageUrl ? (
                        <MediaImage
                          src={category.imageUrl}
                          alt={category.nameTranslations.en}
                          style={{ width: '44px', height: '32px', borderRadius: '4px' }}
                        />
                      ) : (
                        <span style={{ color: colors.soft }}>—</span>
                      )}
                    </Td>
                    <Td>{category.audience}</Td>
                    <Td>{category.displayOrder}</Td>
                    <Td>
                      <Badge tone={category.isActive ? 'success' : 'neutral'}>
                        {category.isActive ? 'Active' : 'Inactive'}
                      </Badge>
                    </Td>
                    <Td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                      <LinkButton
                        href={`/admin/catalogue/categories/${category.id}`}
                        variant="secondary"
                        size="sm"
                        icon="open"
                        label={`Open ${category.nameTranslations.en}`}
                        style={{ marginRight: '0.5rem' }}
                      />
                      {isMockMode() &&
                        (category.isActive ? (
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={busy}
                            onClick={() => {
                              setActionError(null);
                              setConfirmTarget(category);
                            }}
                            style={{ color: '#c53030' }}
                          >
                            Deactivate
                          </Button>
                        ) : (
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={busy}
                            onClick={() => void activate(category)}
                          >
                            Activate
                          </Button>
                        ))}
                    </Td>
                  </tr>
                ))
              )}
            </tbody>
          </Table>
        )}
        <Pagination
          page={currentPage}
          totalPages={totalPages}
          total={rows.length}
          pageSize={PAGE_SIZE}
          onPageChange={setPage}
        />
      </Card>

      <ConfirmDialog
        open={confirmTarget !== null}
        title="Deactivate category"
        message={
          confirmTarget
            ? `Deactivate “${confirmTarget.nameTranslations.en}”? This fails if the category has children or products.`
            : ''
        }
        confirmLabel="Deactivate"
        busy={busy}
        onConfirm={() => void deactivate()}
        onCancel={() => setConfirmTarget(null)}
      />
    </div>
  );
}
