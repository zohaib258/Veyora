import { LiveCollection, type Search } from '@/components/storefront/live-catalogue';
import { isMockMode } from '@/lib/mock-mode';
import { Collection } from '@/components/storefront/catalogue';

export default async function ShopPage({ searchParams }: { searchParams: Promise<Search> }) {
  const search = await searchParams;
  if (!isMockMode()) return <LiveCollection search={search} />;
  const category = typeof search.category === 'string' ? search.category : '';
  const query = typeof search.q === 'string' ? search.q.slice(0, 280) : '';
  return (
    <Collection initialCategory={category} initialSearch={query} key={category + ':' + query} />
  );
}
