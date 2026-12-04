import { Collection } from '@/components/storefront/catalogue';
import { LiveWishlist } from '@/components/storefront/live-bag';
import { isMockMode } from '@/lib/mock-mode';

export default function WishlistPage() {
  return isMockMode() ? <Collection savedOnly /> : <LiveWishlist />;
}
