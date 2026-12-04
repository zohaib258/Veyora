import { ShoppingProfilePage } from '@/components/storefront/customer-preview';
import { LiveAccount } from '@/components/storefront/live-account';
import { isMockMode } from '@/lib/mock-mode';
export default function ProfilePage() {
  return isMockMode() ? <ShoppingProfilePage /> : <LiveAccount />;
}
