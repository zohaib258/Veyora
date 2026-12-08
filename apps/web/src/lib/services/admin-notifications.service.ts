import { Permission, PaymentStatus } from '@veyora/types';
import { loadAdminSettings } from '@/lib/admin-settings';
import { collectPages } from '@/lib/collect-pages';
import { isMockMode } from '@/lib/mock-mode';
import { apiRequest } from '@/lib/api';
import { getProducts } from './catalogue.service';
import { getCommerceOverview } from './dashboard.service';
import { getInvitations } from './staff.service';

export async function getAdminNotifications(permissions: ReadonlySet<string>) {
  if (!isMockMode()) {
    const [stock, staff, orders] = await Promise.all([
      permissions.has(Permission.INVENTORY_READ)
        ? apiRequest<{ unavailableBalances: number }>('/admin/inventory/summary')
        : null,
      permissions.has(Permission.USERS_MANAGE)
        ? getInvitations({ status: 'PENDING', limit: 1 })
        : null,
      permissions.has(Permission.ORDERS_READ)
        ? apiRequest<{ total: number }>('/admin/orders?status=CONFIRMED')
        : null,
    ]);
    return [
      {
        kind: 'stock',
        count: stock?.unavailableBalances,
        label: 'warehouse balances with no available stock',
        href: '/admin#warehouse-balances',
      },
      {
        kind: 'staff',
        count: staff?.total,
        label: 'pending staff invitations',
        href: '/admin/staff/invitations',
      },
      {
        kind: 'orders',
        count: orders?.total,
        label: 'confirmed orders',
        href: '/admin#recent-orders',
      },
    ]
      .filter(({ count }) => Boolean(count))
      .map(({ kind, count, label, href }) => ({
        kind,
        href,
        title: `${count} ${label}`,
      }));
  }
  const { notifications } = loadAdminSettings();

  const [products, invitations, commerce] = await Promise.all([
    notifications.lowStockAlerts &&
    permissions.has(Permission.INVENTORY_READ) &&
    permissions.has(Permission.CATALOG_READ)
      ? collectPages((page) => getProducts({ page, limit: 100, status: 'ACTIVE' }))
      : null,
    notifications.invitationAlerts && permissions.has(Permission.USERS_MANAGE)
      ? getInvitations({ status: 'PENDING', limit: 1 })
      : null,
    (notifications.orderAlerts && permissions.has(Permission.ORDERS_READ)) ||
    (notifications.paymentReviewAlerts && permissions.has(Permission.PAYMENTS_READ))
      ? getCommerceOverview(7)
      : null,
  ]);

  const alerts: { href: string; title: string; kind: string }[] = [];
  const stock =
    products?.flatMap((product) =>
      product.variants.filter(
        (variant) => variant.isActive && variant.stockOnHand <= variant.lowStockThreshold,
      ),
    ).length ?? 0;
  if (stock)
    alerts.push({
      kind: 'stock',
      title: stock + (stock === 1 ? ' low-stock variant' : ' low-stock variants'),
      href: '/admin#inventory-alerts',
    });
  if (invitations?.total)
    alerts.push({
      kind: 'staff',
      title: invitations.total + ' pending staff invitations',
      href: '/admin/staff/invitations',
    });
  if (
    notifications.orderAlerts &&
    permissions.has(Permission.ORDERS_READ) &&
    commerce?.orders.length
  ) {
    alerts.push({
      kind: 'orders',
      title: commerce.orders.length + ' orders in the last 7 days',
      href: '/admin#recent-orders',
    });
  }
  if (
    notifications.paymentReviewAlerts &&
    permissions.has(Permission.PAYMENTS_READ) &&
    permissions.has(Permission.ORDERS_READ)
  ) {
    const pending = commerce?.orders.filter(
      (order) => order.payment === PaymentStatus.PENDING_CUSTOMER,
    ).length;
    if (pending)
      alerts.push({
        kind: 'payments',
        title: pending + ' orders awaiting payment',
        href: '/admin#recent-orders',
      });
  }
  return alerts;
}
