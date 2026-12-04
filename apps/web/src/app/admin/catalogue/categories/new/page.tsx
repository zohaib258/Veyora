'use client';

import { useRouter } from 'next/navigation';
import { CategoryForm } from '@/components/admin/catalogue/category-form';
import { ErrorBanner, LoadingState, PageHeader } from '@/components/admin/ui';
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
      {error && <ErrorBanner>{error}</ErrorBanner>}
      {loading && !data ? (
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
