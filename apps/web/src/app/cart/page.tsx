import { CartPage } from '@/components/storefront/cart';
import { LiveBag } from '@/components/storefront/live-bag';
import { isMockMode } from '@/lib/mock-mode';
import { MarketCode } from '@veyora/types';
export default async function BagPage({
  searchParams,
}: {
  searchParams: Promise<{ market?: string }>;
}) {
  if (isMockMode()) return <CartPage />;
  const requested = (await searchParams).market;
  return (
    <LiveBag
      market={Object.values(MarketCode).find((code) => code === requested) ?? MarketCode.PK}
    />
  );
}
