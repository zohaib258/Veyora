import { OrdersPage } from '@/components/storefront/customer-preview';
import { isMockMode } from '@/lib/mock-mode';
import { LiveOrders } from '@/components/storefront/live-orders';

export default async function OrderRoute({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return isMockMode() ? <OrdersPage id={id} /> : <LiveOrders id={id} />;
}
