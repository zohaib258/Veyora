'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useMemo, useState } from 'react';
import { Permission } from '@veyora/types';
import { usePermissions } from '@/lib/permissions';
import { LiveInventory } from '@/components/admin/live-inventory';
import { OrderOperations } from '@/components/admin/live-orders';
import { AdminIcon, type AdminIconName } from '@/components/admin/admin-icon';
import { StaffGreeting } from '@/components/admin/staff-greeting';
import { collectPages } from '@/lib/collect-pages';
import { isMockMode } from '@/lib/mock-mode';
import { getCommerceOverview, inDashboardRange } from '@/lib/services/dashboard.service';
import { getAdminCategories, getProducts } from '@/lib/services/catalogue.service';
import { currencyByCode, formatMoney, getPriceLists } from '@/lib/services/pricing.service';
import { getInvitations, getStaff } from '@/lib/services/staff.service';
import { formatDateTime } from '@/lib/format';
import { useAsyncData } from '@/lib/use-async-data';
import {
  Badge,
  Button,
  Card,
  ErrorBanner,
  Field,
  InfoBanner,
  LoadingState,
  Select,
  StatCard,
  Table,
  TableEmpty,
  Td,
  Th,
  colors,
} from '@/components/admin/ui';

interface DashboardData {
  categories: number;
  productsTotal: number;
  activeProducts: number;
  draftProducts: number;
  archivedProducts: number;
  priceLists: number;
  staff: number;
  pendingInvitations: number;
  recentProducts: Array<{ id: string; title: string; status: string; updatedAt: string }>;
  lowStock: Array<{
    id: string;
    productId: string;
    product: string;
    sku: string;
    stock: number;
    threshold: number;
  }>;
  recentActivity: Array<{ id: string; title: string; detail: string; at: string; href: string }>;
}

const WORKSTREAMS = [
  {
    title: 'Fashion catalogue',
    description: 'Categories, brands, size charts, products, variants, media, and attributes.',
    href: '/admin/catalogue',
    cta: 'Open catalogue',
    accent: '#2b6cb0',
  },
  {
    title: 'Multi-market pricing',
    description: 'Market/currency price lists and exact minor-unit variant prices.',
    href: '/admin/pricing',
    cta: 'Open pricing',
    accent: '#2f855a',
  },
  {
    title: 'Staff administration',
    description: 'Staff roles, account status, sessions, and invitation lifecycle.',
    href: '/admin/staff',
    cta: 'Open staff admin',
    accent: '#6b46c1',
  },
];

export default function AdminDashboardPage() {
  return isMockMode() ? <PreviewDashboard /> : <ConnectedDashboard />;
}

function DashboardWelcome() {
  const { can } = usePermissions();
  const shortcuts: { title: string; href: string; permission: Permission; icon: AdminIconName }[] =
    [
      {
        title: 'Add product',
        href: '/admin/catalogue/products/new',
        permission: Permission.CATALOG_WRITE,
        icon: 'add',
      },
      {
        title: 'Products',
        href: '/admin/catalogue/products',
        permission: Permission.CATALOG_READ,
        icon: 'box',
      },
      {
        title: 'Market pricing',
        href: '/admin/pricing',
        permission: Permission.CATALOG_READ,
        icon: 'tag',
      },
      {
        title: 'Team members',
        href: '/admin/staff',
        permission: Permission.USERS_MANAGE,
        icon: 'users',
      },
      {
        title: 'Invite staff',
        href: '/admin/staff/invitations/new',
        permission: Permission.USERS_MANAGE,
        icon: 'mail',
      },
    ];
  const allowedShortcuts = shortcuts.filter(({ permission }) => can(permission));
  return (
    <section className="admin-overview-banner" aria-labelledby="admin-overview-title">
      <StaffGreeting />
      {allowedShortcuts.length > 0 && (
        <nav aria-label="Dashboard shortcuts">
          {allowedShortcuts.map(({ href, title, icon }) => (
            <Link key={href} href={href}>
              <AdminIcon name={icon} />
              <span>{title}</span>
              <AdminIcon name="right" />
            </Link>
          ))}
        </nav>
      )}
    </section>
  );
}

function ConnectedDashboard() {
  const { can } = usePermissions();
  const [revision, setRevision] = useState(0);
  return (
    <div className="admin-dashboard admin-section-stack">
      <DashboardWelcome />
      <OrderOperations
        revision={revision}
        onOrderCancelled={() => setRevision((current) => current + 1)}
      />
      {can(Permission.INVENTORY_READ) && (
        <Suspense fallback={<LoadingState label="Loading inventory…" />}>
          <DashboardInventory revision={revision} />
        </Suspense>
      )}
    </div>
  );
}

function DashboardInventory({ revision }: { revision: number }) {
  const sku = useSearchParams().get('sku')?.slice(0, 64) ?? '';
  return <LiveInventory key={sku} revision={revision} initialSku={sku} />;
}

function PreviewDashboard() {
  const [range, setRange] = useState('30');
  const days = range === 'all' ? Infinity : Number(range);
  const { can } = usePermissions();
  const catalogue = can(Permission.CATALOG_READ);
  const inventory = catalogue && can(Permission.INVENTORY_READ);
  const staffAccess = can(Permission.USERS_MANAGE);
  const orderAccess = can(Permission.ORDERS_READ);
  const customers = can(Permission.CUSTOMERS_READ);
  const revenue = can(Permission.REPORTS_READ);
  const {
    data: commerce,
    loading: commerceLoading,
    error: commerceError,
    reload: reloadCommerce,
  } = useAsyncData(
    () =>
      isMockMode() && (orderAccess || customers || revenue)
        ? getCommerceOverview(days)
        : Promise.resolve(null),
    [days, orderAccess, customers, revenue],
  );
  const { data, loading, error, reload } = useAsyncData<DashboardData | null>(async () => {
    if (!isMockMode()) return null;

    const [categories, products, priceLists, staff, invitations] = await Promise.all([
      catalogue ? getAdminCategories() : [],
      catalogue ? collectPages((page) => getProducts({ page, limit: 100 })) : [],
      catalogue ? collectPages((page) => getPriceLists({ page, limit: 100 })) : [],
      staffAccess ? collectPages((page) => getStaff({ page, limit: 100 })) : [],
      staffAccess ? getInvitations({ status: 'PENDING', limit: 1 }) : null,
    ]);

    const lowStock = (inventory ? products.filter((product) => product.status === 'ACTIVE') : [])
      .flatMap((product) =>
        product.variants
          .filter((variant) => variant.isActive && variant.stockOnHand <= variant.lowStockThreshold)
          .map((variant) => ({
            id: variant.id,
            productId: product.id,
            product: product.titleTranslations.en,
            sku: variant.sku,
            stock: variant.stockOnHand,
            threshold: variant.lowStockThreshold,
          })),
      )
      .sort((a, b) => a.stock - b.stock);

    const recentProducts = [...products]
      .sort((a, b) => +new Date(b.updatedAt) - +new Date(a.updatedAt))
      .map((product) => ({
        id: product.id,
        title: product.titleTranslations.en,
        status: product.status,
        updatedAt: product.updatedAt,
      }));

    const recentActivity = [
      ...products.map((product) => ({
        id: `p-${product.id}`,
        title: `Product updated: ${product.titleTranslations.en}`,
        detail: `${product.status} · ${product.variants.length} variant(s)`,
        at: product.updatedAt,
        href: `/admin/catalogue/products/${product.id}`,
      })),
      ...priceLists.map((list) => ({
        id: `pl-${list.id}`,
        title: `Price list: ${list.name}`,
        detail: `${list.marketCode}/${list.currency.code} · ${list.itemCount} item(s)`,
        at: list.updatedAt,
        href: `/admin/pricing/${list.id}`,
      })),
      ...staff.map((member) => ({
        id: `s-${member.id}`,
        title: `Staff: ${member.firstName} ${member.lastName}`,
        detail: `${member.isActive ? 'Active' : 'Suspended'} · ${member.roles.map((r) => r.id).join(', ')}`,
        at: member.updatedAt,
        href: `/admin/staff/${member.id}`,
      })),
    ].sort((a, b) => +new Date(b.at) - +new Date(a.at));

    return {
      categories: categories.length,
      productsTotal: products.length,
      activeProducts: products.filter((p) => p.status === 'ACTIVE').length,
      draftProducts: products.filter((p) => p.status === 'DRAFT').length,
      archivedProducts: products.filter((p) => p.status === 'ARCHIVED').length,
      priceLists: priceLists.length,
      staff: staff.length,
      pendingInvitations: invitations?.total ?? 0,
      recentProducts,
      lowStock,
      recentActivity,
    };
  }, [catalogue, inventory, staffAccess]);

  const filteredActivity = useMemo(() => {
    if (!data) return [];
    return data.recentActivity.filter((item) => inDashboardRange(item.at, days)).slice(0, 8);
  }, [data, days]);
  const recentProducts =
    data?.recentProducts
      .filter((product) => inDashboardRange(product.updatedAt, days))
      .slice(0, 6) ?? [];

  return (
    <div>
      <DashboardWelcome />
      <div className="admin-toolbar">
        <Field label="Date range" htmlFor="dashboard-range">
          <Select id="dashboard-range" value={range} onChange={(e) => setRange(e.target.value)}>
            <option value="7">Last 7 days</option>
            <option value="30">Last 30 days</option>
            <option value="90">Last 90 days</option>
            <option value="all">All time</option>
          </Select>
        </Field>
      </div>

      <InfoBanner>
        {isMockMode()
          ? 'Development data. Catalogue and inventory totals show current state. Sales and activity follow the selected dates.'
          : 'Dashboard reporting requires connected Veyora services.'}
      </InfoBanner>
      {error && (
        <ErrorBanner>
          {error} <Button onClick={reload}>Retry dashboard</Button>
        </ErrorBanner>
      )}
      {loading && !data && <LoadingState label="Loading dashboard…" />}
      {commerceError && (
        <ErrorBanner>
          {commerceError} <Button onClick={reloadCommerce}>Retry sales overview</Button>
        </ErrorBanner>
      )}
      {commerceLoading && isMockMode() && (orderAccess || customers || revenue) && (
        <LoadingState label="Loading sales overview…" />
      )}
      {commerce && !commerceLoading && !commerceError && (
        <Card style={{ marginBottom: '1rem' }}>
          <h2>Sales overview</h2>
          <div className="admin-dashboard-grid">
            {orderAccess && (
              <StatCard
                label="Orders"
                value={commerce.orders.length}
                hint={commerce.orderCounts
                  .map(([status, count]) => `${count} ${status.toLowerCase().replaceAll('_', ' ')}`)
                  .join(' · ')}
              />
            )}
            {revenue && <StatCard label="Paid orders" value={commerce.paidOrders} />}
            {customers && (
              <StatCard label="Customers who ordered" value={commerce.purchasingCustomers} />
            )}
          </div>
          {revenue && (
            <section>
              <h3>Paid revenue by currency</h3>
              {commerce.revenue.length === 0 ? (
                <p>No paid orders in this period.</p>
              ) : (
                <div className="admin-dashboard-grid">
                  {commerce.revenue.map(({ currency, total }) => {
                    const info = currencyByCode(currency);
                    return (
                      info && (
                        <StatCard
                          key={currency}
                          label={currency}
                          value={formatMoney(total, info)}
                        />
                      )
                    );
                  })}
                </div>
              )}
            </section>
          )}
          {orderAccess && (
            <section id="recent-orders">
              <h3>Recent orders</h3>
              <Table minWidth={650}>
                <thead>
                  <tr>
                    <Th>Order</Th>
                    {customers && <Th>Customer</Th>}
                    <Th>Market</Th>
                    <Th>Status</Th>
                    <Th>Total</Th>
                    <Th>Placed</Th>
                  </tr>
                </thead>
                <tbody>
                  {commerce.orders.length === 0 ? (
                    <TableEmpty colSpan={customers ? 6 : 5} message="No orders in this period." />
                  ) : (
                    commerce.orders.slice(0, 8).map((order) => {
                      const info = currencyByCode(order.currency);
                      return (
                        <tr key={order.id}>
                          <Td>{order.id}</Td>
                          {customers && <Td>{order.customer}</Td>}
                          <Td>{order.market}</Td>
                          <Td>
                            <Badge>{order.status.toLowerCase().replaceAll('_', ' ')}</Badge>
                          </Td>
                          <Td>
                            {info && formatMoney(order.amount, info)} {order.currency}
                          </Td>
                          <Td>{formatDateTime(order.createdAt)}</Td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </Table>
            </section>
          )}
        </Card>
      )}

      {data && (
        <>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
              gap: '0.85rem',
              marginBottom: '1.25rem',
            }}
          >
            {catalogue && (
              <>
                <StatCard
                  label="Products"
                  value={data.productsTotal}
                  hint={`${data.activeProducts} active · ${data.draftProducts} draft · ${data.archivedProducts} archived`}
                  href="/admin/catalogue/products"
                />
                <StatCard
                  label="Categories"
                  value={data.categories}
                  href="/admin/catalogue/categories"
                />
                <StatCard label="Price lists" value={data.priceLists} href="/admin/pricing" />
              </>
            )}
            {staffAccess && (
              <>
                <StatCard label="Staff members" value={data.staff} href="/admin/staff" />
                <StatCard
                  label="Pending invitations"
                  value={data.pendingInvitations}
                  hint="Awaiting acceptance"
                  href="/admin/staff/invitations"
                />
              </>
            )}
            {inventory && (
              <StatCard
                label="Low-stock variants"
                value={data.lowStock.length}
                href="/admin/catalogue/products"
              />
            )}
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
              gap: '1rem',
              marginBottom: '1rem',
            }}
          >
            {inventory && (
              <Card padding="1rem">
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    marginBottom: '0.75rem',
                  }}
                >
                  <h2
                    id="inventory-alerts"
                    style={{ margin: 0, fontSize: '1rem', color: colors.ink }}
                  >
                    Inventory alerts
                  </h2>
                  <Badge tone={data.lowStock.length > 0 ? 'warning' : 'success'}>
                    {data.lowStock.length > 0 ? 'Attention' : 'Healthy'}
                  </Badge>
                </div>
                <Table minWidth={420}>
                  <thead>
                    <tr>
                      <Th>Variant</Th>
                      <Th>Stock</Th>
                      <Th>Threshold</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.lowStock.length === 0 ? (
                      <TableEmpty
                        colSpan={3}
                        message="No variants are below their stock threshold."
                      />
                    ) : (
                      data.lowStock.slice(0, 8).map((item) => (
                        <tr key={item.id}>
                          <Td>
                            <Link href={`/admin/catalogue/products/${item.productId}`}>
                              {item.sku}
                            </Link>
                            <div style={{ fontSize: '0.76rem', color: colors.soft }}>
                              {item.product}
                            </div>
                          </Td>
                          <Td>
                            <Badge tone={item.stock === 0 ? 'danger' : 'warning'}>
                              {item.stock}
                            </Badge>
                          </Td>
                          <Td>{item.threshold}</Td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </Table>
              </Card>
            )}

            {catalogue && (
              <Card padding="1rem">
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    marginBottom: '0.75rem',
                  }}
                >
                  <h2 style={{ margin: 0, fontSize: '1rem', color: colors.ink }}>
                    Recent products
                  </h2>
                  <Link
                    href="/admin/catalogue/products"
                    style={{
                      fontSize: '0.82rem',
                      color: colors.accent,
                      textDecoration: 'none',
                      fontWeight: 600,
                    }}
                  >
                    View all
                  </Link>
                </div>
                <Table minWidth={420}>
                  <thead>
                    <tr>
                      <Th>Product</Th>
                      <Th>Status</Th>
                      <Th>Updated</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {recentProducts.length === 0 ? (
                      <TableEmpty colSpan={3} message="No products updated in this period." />
                    ) : (
                      recentProducts.map((product) => (
                        <tr key={product.id}>
                          <Td>
                            <Link
                              href={`/admin/catalogue/products/${product.id}`}
                              style={{ color: colors.ink, textDecoration: 'none', fontWeight: 600 }}
                            >
                              {product.title}
                            </Link>
                          </Td>
                          <Td>
                            <Badge
                              tone={
                                product.status === 'ACTIVE'
                                  ? 'success'
                                  : product.status === 'DRAFT'
                                    ? 'warning'
                                    : 'neutral'
                              }
                            >
                              {product.status}
                            </Badge>
                          </Td>
                          <Td>{formatDateTime(product.updatedAt)}</Td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </Table>
              </Card>
            )}
          </div>

          <Card padding="1rem" style={{ marginBottom: '1rem' }}>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: '0.75rem',
              }}
            >
              <h2 style={{ margin: 0, fontSize: '1rem', color: colors.ink }}>Recent activity</h2>
              <span style={{ fontSize: '0.78rem', color: colors.soft }}>
                Derived from mock catalogue/pricing/staff records
              </span>
            </div>
            <Table minWidth={700}>
              <thead>
                <tr>
                  <Th>Activity</Th>
                  <Th>Detail</Th>
                  <Th>When</Th>
                </tr>
              </thead>
              <tbody>
                {filteredActivity.length === 0 ? (
                  <TableEmpty colSpan={3} message="No activity in selected range." />
                ) : (
                  filteredActivity.map((item) => (
                    <tr key={item.id}>
                      <Td>
                        <Link
                          href={item.href}
                          style={{ color: colors.ink, textDecoration: 'none', fontWeight: 600 }}
                        >
                          {item.title}
                        </Link>
                      </Td>
                      <Td style={{ color: colors.muted }}>{item.detail}</Td>
                      <Td>{formatDateTime(item.at)}</Td>
                    </tr>
                  ))
                )}
              </tbody>
            </Table>
          </Card>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
              gap: '1rem',
            }}
          >
            {WORKSTREAMS.filter((workstream) =>
              workstream.href === '/admin/staff' ? staffAccess : catalogue,
            ).map((workstream) => (
              <Card key={workstream.href}>
                <div
                  style={{
                    width: '2rem',
                    height: '4px',
                    borderRadius: '999px',
                    background: workstream.accent,
                    marginBottom: '0.85rem',
                  }}
                />
                <h2 style={{ margin: 0, fontSize: '1rem', color: colors.ink }}>
                  {workstream.title}
                </h2>
                <p
                  style={{
                    margin: '0.4rem 0 1rem',
                    fontSize: '0.85rem',
                    color: colors.muted,
                    lineHeight: 1.55,
                  }}
                >
                  {workstream.description}
                </p>
                <Link
                  href={workstream.href}
                  style={{
                    fontSize: '0.85rem',
                    fontWeight: 700,
                    color: workstream.accent,
                    textDecoration: 'none',
                  }}
                >
                  {workstream.cta} →
                </Link>
              </Card>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
