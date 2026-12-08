'use client';

import { isMockMode } from '@/lib/mock-mode';

import { useRouter } from 'next/navigation';
import { CategoryForm } from '@/components/admin/catalogue/category-form';
import {
  ErrorBanner,
  InfoBanner,
  LinkButton,
  LoadingState,
  PageHeader,
} from '@/components/admin/ui';
import {
  createCategory,
  getAdminCategories,
  type Category,
} from '@/lib/services/catalogue.service';
import { useAsyncData } from '@/lib/use-async-data';

export default function NewCategoryPage() {
  const router = useRouter();
  const { data, loading, error } = useAsyncData<Category[]>(() => getAdminCategories(), []);

  const onSubmit = async (body: Partial<Category>) => {
    await createCategory(body);
    router.push('/admin/catalogue/categories');
  };

  return (
    <div>
      <PageHeader
        eyebrow="Catalogue / Categories"
        title="New category"
        description="Create a category or subcategory. The slug is generated from the English name when left blank."
      />
      {!isMockMode() && (
        <InfoBanner>Category creation is available in development preview.</InfoBanner>
      )}
      {isMockMode() && error && <ErrorBanner>{error}</ErrorBanner>}
      {!isMockMode() ? (
        <LinkButton variant="secondary" href="/admin/catalogue/categories">
          Back to categories
        </LinkButton>
      ) : loading && !data ? (
        <LoadingState label="Loading parent categories…" />
      ) : (
        <CategoryForm
          categories={data ?? []}
          submitLabel="Create category"
          cancelHref="/admin/catalogue/categories"
          onSubmit={onSubmit}
        />
      )}
    </div>
  );
}
