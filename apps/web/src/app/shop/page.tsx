import { LiveCollection, type Search } from '@/components/storefront/live-catalogue';
import { isMockMode } from '@/lib/mock-mode';
import { Collection } from '@/components/storefront/catalogue';

export default async function ShopPage({ searchParams }: { searchParams: Promise<Search> }) {
  if (!isMockMode()) return <LiveCollection search={await searchParams} />;
  const value = (await searchParams).category;
  const category = typeof value === 'string' ? value : '';
  return <Collection initialCategory={category} key={category} />;
}
