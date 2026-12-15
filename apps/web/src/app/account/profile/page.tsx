import { ShoppingProfilePage } from '@/components/storefront/customer-preview';
import { LiveAccount } from '@/components/storefront/live-account';
import { AccountCenter } from '@/components/storefront/account-center';
import { isMockMode } from '@/lib/mock-mode';
export default function ProfilePage() {
  return (
    <AccountCenter
      profile={isMockMode() ? <ShoppingProfilePage embedded /> : <LiveAccount embedded />}
    />
  );
}
