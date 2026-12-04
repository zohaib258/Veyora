import { AddressBookPage } from '@/components/storefront/customer-preview';
import { LiveAccount } from '@/components/storefront/live-account';
import { isMockMode } from '@/lib/mock-mode';
export default function AddressesPage() {
  return isMockMode() ? <AddressBookPage /> : <LiveAccount addresses />;
}
