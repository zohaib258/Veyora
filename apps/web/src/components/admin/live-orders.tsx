'use client';
import { useState, type FormEvent } from 'react';
import { MarketCode, Permission } from '@veyora/types';
import { usePermissions } from '@/lib/permissions';
import { useAsyncData } from '@/lib/use-async-data';
import { apiRequest } from '@/lib/api';
import { moneyInCurrency } from '@/lib/services/storefront.service';
import {
  Badge,
  Button,
  Card,
  ErrorBanner,
  Field,
  IconButton,
  LoadingState,
  Modal,
  PageHeader,
  Pagination,
  Select,
  SuccessBanner,
  Table,
  TableEmpty,
  Td,
  TextInput,
  Th,
} from './ui';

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
    <div className="admin-section-stack">
      <PageHeader title="Orders and sales" />
      {can(Permission.REPORTS_READ) && <SalesReport revision={revision} />}
      {can(Permission.ORDERS_READ) && <OrdersTable onOrderCancelled={onOrderCancelled} />}
    </div>
  );
}
function SalesReport({ revision }: { revision: number }) {
  const [days, setDays] = useState(30);
  const state = useAsyncData(
    () => apiRequest<{ rows: Sales[] }>('/admin/reports/sales?days=' + days),
    [days, revision],
  );
  return (
    <Card title="Sales by market">
      <div className="admin-toolbar">
        <Field label="Period" htmlFor="sales-period">
          <Select id="sales-period" value={days} onChange={(e) => setDays(Number(e.target.value))}>
            {[7, 30, 90, 365].map((n) => (
              <option key={n} value={n}>
                {n} days
              </option>
            ))}
          </Select>
        </Field>
      </div>
      {state.loading ? (
        <LoadingState />
      ) : state.error ? (
        <ErrorBanner>
          {state.error}{' '}
          <Button variant="secondary" size="sm" onClick={state.reload}>
            Retry
          </Button>
        </ErrorBanner>
      ) : !state.data?.rows.length ? (
        <p>No orders in this period.</p>
      ) : (
        <Table label="Sales by market" minWidth={620}>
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
                <Th key={x}>{x}</Th>
              ))}
            </tr>
          </thead>
          <tbody>
            {state.data.rows.map((r) => (
              <tr key={r.market + r.currency}>
                <Th scope="row">
                  {r.market} · {r.currency}
                </Th>
                <Td>{r.orders}</Td>
                <Td>{r.cancelled}</Td>
                <Td>{r.paidOrders}</Td>
                <Td>{moneyInCurrency(r.revenue, r.currency)}</Td>
                <Td>{moneyInCurrency(r.unpaidTotal, r.currency)}</Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
    </Card>
  );
}
const ORDER_PAGE_SIZE = 25;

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
    <Card id="recent-orders" title="Recent orders">
      {notice && <SuccessBanner>{notice}</SuccessBanner>}
      <div className="admin-toolbar">
        <Field label="Status" htmlFor="order-status">
          <Select
            id="order-status"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
              setId('');
            }}
          >
            <option value="">All statuses</option>
            <option value="CONFIRMED">Confirmed</option>
            <option value="CANCELLED">Cancelled</option>
            <option value="FULFILLED">Fulfilled</option>
          </Select>
        </Field>
      </div>
      {state.loading ? (
        <LoadingState />
      ) : state.error ? (
        <ErrorBanner>
          {state.error}{' '}
          <Button variant="secondary" size="sm" onClick={state.reload}>
            Retry
          </Button>
        </ErrorBanner>
      ) : (
        state.data && (
          <>
            <Table label="Recent orders" minWidth={760}>
              <thead>
                <tr>
                  <Th>Reference</Th>
                  <Th>Date</Th>
                  <Th>Market</Th>
                  <Th>Status</Th>
                  <Th>Payment</Th>
                  <Th>Total</Th>
                  <Th>Actions</Th>
                </tr>
              </thead>
              <tbody>
                {state.data.items.length === 0 && (
                  <TableEmpty colSpan={7} message="No matching orders." />
                )}
                {state.data.items.map((order) => (
                  <tr key={order.id}>
                    <Th scope="row">
                      <span title={order.id}>{order.id.slice(0, 8)}</span>
                    </Th>
                    <Td>{new Date(order.createdAt).toLocaleDateString()}</Td>
                    <Td>{order.marketCode}</Td>
                    <Td>
                      <Badge tone={order.status === 'CANCELLED' ? 'neutral' : 'info'}>
                        {order.status}
                      </Badge>
                    </Td>
                    <Td>
                      <Badge tone={order.paymentStatus === 'PAID' ? 'success' : 'neutral'}>
                        {order.paymentStatus}
                      </Badge>
                    </Td>
                    <Td>{moneyInCurrency(order.totalMinorUnits, order.currencyCode)}</Td>
                    <Td>
                      <IconButton
                        icon="open"
                        label={'View order ' + order.id}
                        onClick={() => setId(order.id)}
                      />
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
            <Pagination
              page={page}
              totalPages={Math.ceil(state.data.total / ORDER_PAGE_SIZE)}
              total={state.data.total}
              pageSize={ORDER_PAGE_SIZE}
              onPageChange={setPage}
            />
          </>
        )
      )}
      <Modal open={Boolean(id)} title="Order details" onClose={() => setId('')}>
        {detail.loading ? (
          <LoadingState />
        ) : detail.error ? (
          <ErrorBanner>
            {detail.error}{' '}
            <Button variant="secondary" size="sm" onClick={detail.reload}>
              Retry
            </Button>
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
              <Table label="Order items" minWidth={480}>
                <thead>
                  <tr>
                    <Th>Item</Th>
                    <Th>SKU</Th>
                    <Th>Quantity</Th>
                    <Th>Unit price</Th>
                  </tr>
                </thead>
                <tbody>
                  {selected.items.map((item) => (
                    <tr key={item.sku}>
                      <Td>{item.title}</Td>
                      <Td>{item.sku}</Td>
                      <Td>{item.quantity}</Td>
                      <Td>{moneyInCurrency(item.unitMinorUnits, selected.currencyCode)}</Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
              {can(Permission.ORDERS_WRITE) &&
                selected.status === 'CONFIRMED' &&
                selected.paymentStatus === 'UNPAID' &&
                ['DEVELOPMENT_COD', 'PAY_AT_PICKUP'].includes(selected.paymentMethod) && (
                  <CancelOrder
                    key={`cancel-${selected.id}`}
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
                    key={`pickup-${selected.id}`}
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
      </Modal>
    </Card>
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
          Cancellation reason <TextInput name="reason" maxLength={300} required />
        </label>
        {error && <ErrorBanner>{error}</ErrorBanner>}
        <Button type="submit" variant="danger" disabled={sending}>
          {sending ? 'Cancelling…' : 'Confirm cancellation'}
        </Button>
      </form>
    </details>
  );
}
