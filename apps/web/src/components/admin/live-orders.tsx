'use client';
import { useState, type FormEvent } from 'react';
import { MarketCode, Permission } from '@veyora/types';
import { usePermissions } from '@/lib/permissions';
import { useAsyncData } from '@/lib/use-async-data';
import { apiRequest } from '@/lib/api';
import { moneyInCurrency } from '@/lib/services/storefront.service';
import { Button, ErrorBanner, LoadingState, PageHeader } from './ui';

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
  paymentMethod: string;
  shippingAddress: {
    recipient: string;
    street: string;
    street2?: string;
    city: string;
    postalCode?: string;
    country: string;
  };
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
export function OrderOperations({
  revision,
  onOrderCancelled,
}: {
  revision: number;
  onOrderCancelled: () => void;
}) {
  const { can } = usePermissions();
  if (!can(Permission.REPORTS_READ) && !can(Permission.ORDERS_READ)) return null;
  return (
    <>
      <PageHeader title="Orders and sales" />
      {can(Permission.REPORTS_READ) && <SalesReport revision={revision} />}
      {can(Permission.ORDERS_READ) && <OrdersTable onOrderCancelled={onOrderCancelled} />}
    </>
  );
}
function SalesReport({ revision }: { revision: number }) {
  const [days, setDays] = useState(30);
  const state = useAsyncData(
    () => apiRequest<{ rows: Sales[] }>('/admin/reports/sales?days=' + days),
    [days, revision],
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
function OrdersTable({ onOrderCancelled }: { onOrderCancelled: () => void }) {
  const { can } = usePermissions();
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
  const [notice, setNotice] = useState('');
  const selected = detail.data?.id === id ? detail.data : null;
  return (
    <section>
      <h2>Recent orders</h2>
      {notice && <p role="status">{notice}</p>}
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
          <option>FULFILLED</option>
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
            selected && (
              <>
                <p>
                  {[
                    selected.shippingAddress.recipient,
                    selected.shippingAddress.street,
                    selected.shippingAddress.street2,
                    selected.shippingAddress.city,
                    selected.shippingAddress.postalCode,
                    selected.shippingAddress.country,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
                {selected.items.map((i) => (
                  <p key={i.sku}>
                    {i.quantity} × {i.title} · {i.sku} ·{' '}
                    {moneyInCurrency(i.unitMinorUnits, selected.currencyCode)}
                  </p>
                ))}
                {can(Permission.ORDERS_WRITE) &&
                  selected.status === 'CONFIRMED' &&
                  selected.paymentStatus === 'UNPAID' &&
                  ['DEVELOPMENT_COD', 'PAY_AT_PICKUP'].includes(selected.paymentMethod) && (
                    <CancelOrder
                      key={selected.id}
                      orderId={selected.id}
                      onCancelled={() => {
                        setNotice('Order cancelled. Reserved stock was released.');
                        detail.reload();
                        state.reload();
                        onOrderCancelled();
                      }}
                    />
                  )}
                {can(Permission.ORDERS_WRITE) &&
                  selected.status === 'CONFIRMED' &&
                  selected.paymentStatus === 'UNPAID' &&
                  selected.paymentMethod === 'PAY_AT_PICKUP' && (
                    <CompletePickup
                      key={selected.id}
                      order={selected}
                      onCompleted={() => {
                        setNotice('Pickup payment and handover recorded.');
                        detail.reload();
                        state.reload();
                        onOrderCancelled();
                      }}
                    />
                  )}
              </>
            )
          )}
          <button onClick={() => setId('')}>Close details</button>
        </article>
      )}
    </section>
  );
}

function CompletePickup({ order, onCompleted }: { order: Detail; onCompleted: () => void }) {
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending || !new FormData(event.currentTarget).has('received')) return;
    setSending(true);
    setError('');
    try {
      await apiRequest('/admin/orders/' + order.id + '/complete-pickup', {
        method: 'POST',
        body: { paidMinorUnits: order.totalMinorUnits },
      });
      onCompleted();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not record the pickup.');
    } finally {
      setSending(false);
    }
  }

  return (
    <details className="admin-order-cancel">
      <summary>Complete pickup</summary>
      <form onSubmit={submit}>
        <p>Record this after the customer has paid and collected the items.</p>
        <label>
          <input type="checkbox" name="received" required /> I received{' '}
          {moneyInCurrency(order.totalMinorUnits, order.currencyCode)} and handed over the order.
        </label>
        {error && <ErrorBanner>{error}</ErrorBanner>}
        <Button type="submit" disabled={sending}>
          {sending ? 'Recording…' : 'Record payment and handover'}
        </Button>
      </form>
    </details>
  );
}

function CancelOrder({ orderId, onCancelled }: { orderId: string; onCancelled: () => void }) {
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending) return;
    const reason = String(new FormData(event.currentTarget).get('reason') ?? '').trim();
    if (!reason) {
      setError('Enter a cancellation reason.');
      return;
    }
    setSending(true);
    setError('');
    try {
      await apiRequest('/admin/orders/' + orderId + '/cancel', {
        method: 'POST',
        body: { reason },
      });
      onCancelled();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not cancel the order.');
    } finally {
      setSending(false);
    }
  }

  return (
    <details className="admin-order-cancel">
      <summary>Cancel unpaid order</summary>
      <form onSubmit={submit}>
        <p>Cancelling this order releases its reserved stock and records your reason.</p>
        <label>
          Cancellation reason <input name="reason" maxLength={300} required />
        </label>
        {error && <ErrorBanner>{error}</ErrorBanner>}
        <Button type="submit" variant="danger" disabled={sending}>
          {sending ? 'Cancelling…' : 'Confirm cancellation'}
        </Button>
      </form>
    </details>
  );
}
