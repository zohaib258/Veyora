'use client';

import { isMockMode } from '@/lib/mock-mode';

import { useParams, useRouter } from 'next/navigation';
import { useState } from 'react';
import { CategoryForm } from '@/components/admin/catalogue/category-form';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  ErrorBanner,
  LinkButton,
  LoadingState,
  PageHeader,
  SectionTitle,
  SuccessBanner,
  colors,
} from '@/components/admin/ui';
import { getErrorMessage } from '@/lib/errors';
import { formatDateTime } from '@/lib/format';
import {
  deactivateCategory,
  getAdminCategories,
  getCategory,
  updateCategory,
  type Category,
} from '@/lib/services/catalogue.service';
import { useAsyncData } from '@/lib/use-async-data';

interface CategoryDetailData {
  categories: Category[];
  category: Category;
}

export default function EditCategoryPage() {
  const router = useRouter();
  const params = useParams();
  const id = Array.isArray(params.id) ? params.id[0] : (params.id ?? '');

  const { data, loading, error, reload } = useAsyncData<CategoryDetailData>(async () => {
    const [categories, category] = await Promise.all([getAdminCategories(), getCategory(id)]);
    return { categories, category };
  }, [id]);

  const [success, setSuccess] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);

  const onSubmit = async (body: Partial<Category>) => {
    await updateCategory(id, body);
    setSuccess('Category saved.');
    setActionError(null);
    reload();
  };

  const onDeactivate = async () => {
    setBusy(true);
    setActionError(null);
    try {
      await deactivateCategory(id);
      setConfirming(false);
      router.push('/admin/catalogue/categories');
    } catch (deactivateError) {
      setActionError(getErrorMessage(deactivateError));
      setConfirming(false);
    } finally {
      setBusy(false);
    }
  };

  const onActivate = async () => {
    setBusy(true);
    setActionError(null);
    try {
      await updateCategory(id, { isActive: true });
      setSuccess('Category activated.');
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
        eyebrow="Catalogue / Categories"
        title={data ? data.category.nameTranslations.en : 'Edit category'}
        description={
          isMockMode()
            ? 'Update localized names, hierarchy, audience, and activation state.'
            : 'View localized names, hierarchy, audience, and status.'
        }
        actions={
          data ? (
            <Badge tone={data.category.isActive ? 'success' : 'neutral'}>
              {data.category.isActive ? 'Active' : 'Inactive'}
            </Badge>
          ) : undefined
        }
      />

      {error && <ErrorBanner>{error}</ErrorBanner>}
      {actionError && <ErrorBanner>{actionError}</ErrorBanner>}
      {success && <SuccessBanner>{success}</SuccessBanner>}
      {loading && !data ? (
        <LoadingState label="Loading category…" />
      ) : data ? (
        <>
          {isMockMode() ? (
            <CategoryForm
              key={data.category.id}
              initial={data.category}
              categories={data.categories}
              submitLabel="Save changes"
              cancelHref="/admin/catalogue/categories"
              onSubmit={onSubmit}
            />
          ) : (
            <Card title="Category details">
              <dl>
                <dt>Slug</dt>
                <dd>{data.category.slug}</dd>
                <dt>Audience</dt>
                <dd>{data.category.audience}</dd>
                <dt>Parent category</dt>
                <dd>
                  {data.categories.find((category) => category.id === data.category.parentId)
                    ?.nameTranslations.en ?? 'Top-level'}
                </dd>
                <dt>Display order</dt>
                <dd>{data.category.displayOrder}</dd>
              </dl>
              <LinkButton variant="secondary" href="/admin/catalogue/categories">
                Back to categories
              </LinkButton>
            </Card>
          )}

          <Card style={{ marginTop: '1.25rem' }}>
            <SectionTitle
              title="Lifecycle"
              description="Deactivation preserves product references and category history."
            />
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem', alignItems: 'center' }}>
              <div style={{ fontSize: '0.82rem', color: colors.soft }}>
                Created {formatDateTime(data.category.createdAt)} · Updated{' '}
                {formatDateTime(data.category.updatedAt)}
              </div>
              {isMockMode() && (
                <div style={{ marginLeft: 'auto', display: 'flex', gap: '0.5rem' }}>
                  {data.category.isActive ? (
                    <Button
                      variant="danger"
                      size="sm"
                      disabled={busy}
                      onClick={() => setConfirming(true)}
                    >
                      Deactivate category
                    </Button>
                  ) : (
                    <Button size="sm" disabled={busy} onClick={() => void onActivate()}>
                      Activate category
                    </Button>
                  )}
                </div>
              )}
            </div>
          </Card>
        </>
      ) : null}

      <ConfirmDialog
        open={confirming}
        title="Deactivate category"
        message="This category can only be deactivated when it has no children and no products. The record and its history are preserved."
        confirmLabel="Deactivate"
        busy={busy}
        onConfirm={() => void onDeactivate()}
        onCancel={() => setConfirming(false)}
      />
    </div>
  );
}
