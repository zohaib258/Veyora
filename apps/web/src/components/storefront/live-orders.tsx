'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { MarketCode } from '@veyora/types';
import { apiRequest } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { useAsyncData } from '@/lib/use-async-data';
import { storeMoney, moneyInCurrency } from '@/lib/services/storefront.service';

interface Order {
  id: string;
  marketCode: MarketCode;
  currencyCode: string;
  totalMinorUnits: string;
  status: string;
  paymentStatus: string;
  createdAt: string;
}
interface Details extends Order {
  items: {
    sku: string;
    title: string;
    sizeLabel: string;
    colorName: string;
    quantity: number;
    unitMinorUnits: string;
  }[];
}
interface Quote {
  revision: string;
  subtotal: string | null;
  lines: { sku: string; quantity: number; title: string }[];
}
const prefix = (user: boolean) => (user ? '/customer' : '/guest');
export function LiveCheckout({ market }: { market: MarketCode }) {
  const { user, status } = useAuth();
  if (status === 'loading') return <p>Loading account…</p>;
  if (process.env.NODE_ENV === 'production')
    return (
      <main className="store-container">
        <h1>Checkout</h1>
        <p>Ordering is available in the local development simulator.</p>
      </main>
    );
  return (
    <CheckoutForm key={(user?.id ?? 'guest') + market} account={Boolean(user)} market={market} />
  );
}
function CheckoutForm({ account, market }: { account: boolean; market: MarketCode }) {
  const router = useRouter();
  const bag = useAsyncData(
    () => apiRequest<Quote>(prefix(account) + '/bag?market=' + market, { auth: account }),
    [account, market],
  );
  const [key, setKey] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!bag.data?.revision || busy) return;
    const form = Object.fromEntries(new FormData(event.currentTarget));
    const requestId = key ?? crypto.randomUUID();
    setKey(requestId);
    setBusy(true);
    setError('');
    try {
      const order = await apiRequest<Order>(prefix(account) + '/orders', {
        auth: account,
        method: 'POST',
        body: { ...form, market, requestId, revision: bag.data.revision },
      });
      router.push('/orders/' + order.id);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to place order.');
      setBusy(false);
    }
  }
  return (
    <main className="store-container">
      <h1>Development checkout</h1>
      <p>
        Simulated pickup and cash on delivery. No payment is collected or shipment dispatched.
        Shipping and tax under this development fixture are zero.
      </p>
      {bag.loading ? (
        <p>Loading bag…</p>
      ) : bag.error ? (
        <p role="alert">
          {bag.error} <button onClick={bag.reload}>Retry</button>
        </p>
      ) : !bag.data?.lines.length || bag.data.subtotal === null ? (
        <Link href={'/cart?market=' + market}>Review your bag</Link>
      ) : (
        <>
          <ul>
            {bag.data.lines.map((l) => (
              <li key={l.sku}>
                {l.quantity} × {l.title} · {l.sku}
              </li>
            ))}
          </ul>
          <p>Total · {storeMoney(bag.data.subtotal, market)}</p>
          <form onSubmit={submit} className="store-form">
            {(
              [
                ['recipient', 'Recipient name', 200],
                ['phone', 'Phone', 30],
                ['street', 'Street address', 255],
                ['city', 'City', 100],
              ] as const
            ).map(([name, label, max]) => (
              <label key={name}>
                {label}
                <input required maxLength={max} name={name} />
              </label>
            ))}
            <p>Country · {market}</p>
            <button disabled={busy}>
              {busy ? 'Placing order…' : 'Place unpaid development order'}
            </button>
          </form>
        </>
      )}
      {error && (
        <p role="alert">
          {error} <Link href={'/cart?market=' + market}>Review bag</Link>
        </p>
      )}
    </main>
  );
}
export function LiveOrders({ id }: { id?: string }) {
  const { user, status } = useAuth();
  if (status === 'loading') return <p>Loading account…</p>;
  return <OrderList key={(user?.id ?? 'guest') + (id ?? '')} account={Boolean(user)} id={id} />;
}
function OrderList({ account, id }: { account: boolean; id?: string }) {
  const [confirming, setConfirming] = useState(false);
  const [failure, setFailure] = useState('');
  const result = useAsyncData(async () => {
    const path = prefix(account) + '/orders';
    if (id) {
      const detail = await apiRequest<Details>(path + '/' + encodeURIComponent(id), {
        auth: account,
      });
      return { orders: [detail], detail };
    }
    return { orders: await apiRequest<Order[]>(path, { auth: account }), detail: null };
  }, [account, id]);
  return (
    <main className="store-container">
      <h1>{id ? 'Order details' : 'Order history'}</h1>
      {result.loading ? (
        <p>Loading orders…</p>
      ) : result.error ? (
        <p role="alert">
          {result.error} <button onClick={result.reload}>Retry</button>
        </p>
      ) : (
        <>
          {!result.data?.orders.length && <p>No orders yet.</p>}
          {result.data?.orders.map((o) => (
            <article key={o.id}>
              <h2>
                <Link href={'/orders/' + o.id}>Order {o.id}</Link>
              </h2>
              <p>
                {new Date(o.createdAt).toLocaleDateString()} · {o.status} · {o.paymentStatus}
              </p>
              <p>
                {o.currencyCode} · {moneyInCurrency(o.totalMinorUnits, o.currencyCode)}
              </p>
            </article>
          ))}
          {result.data?.detail?.items.map((l) => (
            <p key={l.sku}>
              {l.quantity} × {l.title} · {l.colorName} · {l.sizeLabel} · {l.sku}
            </p>
          ))}
        </>
      )}
      {result.data?.detail?.status === 'CONFIRMED' &&
        id &&
        (confirming ? (
          <section>
            <p>Cancel this unpaid order and release its reserved stock?</p>
            <button
              onClick={async () => {
                try {
                  await apiRequest(
                    prefix(account) + '/orders/' + encodeURIComponent(id) + '/cancel',
                    { method: 'POST', auth: account },
                  );
                  setConfirming(false);
                  result.reload();
                } catch (e) {
                  setFailure(e instanceof Error ? e.message : 'Cancellation failed.');
                }
              }}
            >
              Confirm cancellation
            </button>{' '}
            <button onClick={() => setConfirming(false)}>Keep order</button>
          </section>
        ) : (
          <button onClick={() => setConfirming(true)}>Cancel order</button>
        ))}
      {failure && <p role="alert">{failure}</p>}
      {id && <Link href="/orders">Order history</Link>}
    </main>
  );
}
