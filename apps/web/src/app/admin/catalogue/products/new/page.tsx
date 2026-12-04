'use client';

import { useRouter } from 'next/navigation';
import { ProductForm } from '@/components/admin/catalogue/product-form';
import { ErrorBanner, LoadingState, PageHeader } from '@/components/admin/ui';
import {
  createProduct,
  getAdminCategories,
  getBrands,
  getSizeCharts,
  type Brand,
  type Category,
  type Product,
  type SizeChart,
} from '@/lib/services/catalogue.service';
import { useAsyncData } from '@/lib/use-async-data';

interface NewProductData {
  categories: Category[];
  brands: Brand[];
  sizeCharts: SizeChart[];
}

export default function NewProductPage() {
  const router = useRouter();
  const { data, loading, error } = useAsyncData<NewProductData>(async () => {
    const [categories, brands, sizeCharts] = await Promise.all([
      getAdminCategories(),
      getBrands({ limit: 100 }),
      getSizeCharts({ limit: 100 }),
    ]);
    return { categories, brands: brands.data, sizeCharts: sizeCharts.data };
  }, []);

  const onSubmit = async (body: Partial<Product>) => {
    const product = await createProduct(body);
    router.push(`/admin/catalogue/products/${product.id}`);
  };

  return (
    <div>
      <PageHeader
        eyebrow="Catalogue / Products"
        title="New product"
        description="Create a draft product, then add variants, media, and attributes on the product detail page."
      />
      {error && <ErrorBanner>{error}</ErrorBanner>}
      {loading && !data ? (
        <LoadingState label="Loading catalogue references…" />
      ) : (
        <ProductForm
          categories={data?.categories ?? []}
          brands={data?.brands ?? []}
          sizeCharts={data?.sizeCharts ?? []}
          submitLabel="Create draft product"
          cancelHref="/admin/catalogue/products"
          onSubmit={onSubmit}
        />
      )}
    </div>
  );
}
