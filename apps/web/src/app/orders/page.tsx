import { OrdersPage } from '@/components/storefront/customer-preview';
import { isMockMode } from '@/lib/mock-mode';
import { LiveOrders } from '@/components/storefront/live-orders';

export default function OrderHistory() {
  return isMockMode() ? <OrdersPage /> : <LiveOrders />;
}
