'use client';
import { useState } from 'react';
import { MarketCode, Permission } from '@veyora/types';
import { usePermissions } from '@/lib/permissions';
import { useAsyncData } from '@/lib/use-async-data';
import { apiRequest } from '@/lib/api';
import { moneyInCurrency } from '@/lib/services/storefront.service';
import { ErrorBanner, LoadingState, PageHeader } from './ui';

interface Order {
  id: string;
  currencyCode: string;
  status: string;
  paymentStatus: string;
  marketCode: MarketCode;
  totalMinorUnits: string;
  createdAt: string;
}
interface Detail extends Order {
  shippingAddress: { recipient: string; street: string; city: string; country: string };
  items: { sku: string; quantity: number; title: string; unitMinorUnits: string }[];
}
interface Sales {
  market: MarketCode;
  currency: string;
  orders: number;
  cancelled: number;
  paidOrders: number;
  revenue: string;
  unpaidTotal: string;
}
export function OrderOperations() {
  const { can } = usePermissions();
  return (
    <>
      <PageHeader title="Orders and sales" />
      {can(Permission.REPORTS_READ) && <SalesReport />}
      {can(Permission.ORDERS_READ) && <OrdersTable />}
    </>
  );
}
function SalesReport() {
  const [days, setDays] = useState(30);
  const state = useAsyncData(
    () => apiRequest<{ rows: Sales[] }>('/admin/reports/sales?days=' + days),
    [days],
  );
  return (
    <section>
      <h2>Sales by market</h2>
      <label>
        Period{' '}
        <select value={days} onChange={(e) => setDays(Number(e.target.value))}>
          {[7, 30, 90, 365].map((n) => (
            <option key={n} value={n}>
              {n} days
            </option>
          ))}
        </select>
      </label>
      {state.loading ? (
        <LoadingState />
      ) : state.error ? (
        <ErrorBanner>
          {state.error} <button onClick={state.reload}>Retry</button>
        </ErrorBanner>
      ) : !state.data?.rows.length ? (
        <p>No orders in this period.</p>
      ) : (
        <div style={{ overflowX: 'auto' }}>
          <table>
            <thead>
              <tr>
                {[
                  'Market',
                  'Orders',
                  'Cancelled',
                  'Paid orders',
                  'Paid revenue',
                  'Unpaid order value',
                ].map((x) => (
                  <th key={x}>{x}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {state.data.rows.map((r) => (
                <tr key={r.market + r.currency}>
                  <th scope="row">
                    {r.market} · {r.currency}
                  </th>
                  <td>{r.orders}</td>
                  <td>{r.cancelled}</td>
                  <td>{r.paidOrders}</td>
                  <td>{moneyInCurrency(r.revenue, r.currency)}</td>
                  <td>{moneyInCurrency(r.unpaidTotal, r.currency)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
function OrdersTable() {
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('');
  const [id, setId] = useState('');
  const state = useAsyncData(
    () =>
      apiRequest<{ total: number; items: Order[] }>(
        '/admin/orders?page=' + page + (status ? '&status=' + status : ''),
      ),
    [page, status],
  );
  const detail = useAsyncData(
    () => (id ? apiRequest<Detail>('/admin/orders/' + id) : Promise.resolve(null)),
    [id],
  );
  return (
    <section>
      <h2>Recent orders</h2>
      <label>
        Status{' '}
        <select
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
            setId('');
          }}
        >
          <option value="">All</option>
          <option>CONFIRMED</option>
          <option>CANCELLED</option>
        </select>
      </label>
      {state.loading ? (
        <LoadingState />
      ) : state.error ? (
        <ErrorBanner>
          {state.error} <button onClick={state.reload}>Retry</button>
        </ErrorBanner>
      ) : !state.data?.items.length ? (
        <p>No matching orders.</p>
      ) : (
        <>
          <ul>
            {state.data.items.map((o) => (
              <li key={o.id}>
                <button onClick={() => setId(o.id)}>{o.id}</button> ·{' '}
                {new Date(o.createdAt).toLocaleDateString()} · {o.status} · {o.paymentStatus} ·{' '}
                {moneyInCurrency(o.totalMinorUnits, o.currencyCode)}
              </li>
            ))}
          </ul>
          {page > 1 && <button onClick={() => setPage(page - 1)}>Previous</button>}
          {page * 25 < state.data.total && <button onClick={() => setPage(page + 1)}>Next</button>}
        </>
      )}
      {id && (
        <article>
          <h3>Order details</h3>
          {detail.loading ? (
            <LoadingState />
          ) : detail.error ? (
            <ErrorBanner>
              {detail.error} <button onClick={detail.reload}>Retry</button>
            </ErrorBanner>
          ) : (
            detail.data && (
              <>
                <p>
                  {detail.data.shippingAddress.recipient} · {detail.data.shippingAddress.street} ·{' '}
                  {detail.data.shippingAddress.city}
                </p>
                {detail.data.items.map((i) => (
                  <p key={i.sku}>
                    {i.quantity} × {i.title} · {i.sku} ·{' '}
                    {moneyInCurrency(i.unitMinorUnits, detail.data!.currencyCode)}
                  </p>
                ))}
              </>
            )
          )}
          <button onClick={() => setId('')}>Close details</button>
        </article>
      )}
    </section>
  );
}
