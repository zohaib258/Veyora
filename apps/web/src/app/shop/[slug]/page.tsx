import { LiveProduct, type Search } from '@/components/storefront/live-catalogue';
import { isMockMode } from '@/lib/mock-mode';
import { ProductPage } from '@/components/storefront/catalogue';

export default async function ShopProduct({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Search>;
}) {
  if (!isMockMode()) return <LiveProduct slug={(await params).slug} search={await searchParams} />;
  return <ProductPage slug={(await params).slug} />;
}
