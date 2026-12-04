'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useRef, useState, type FormEvent } from 'react';
import { MarketCode } from '@veyora/types';
import { ApiError, apiRequest } from '@/lib/api';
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
  paymentMethod: string;
  shippingAddress?: {
    recipient: string;
    street: string;
    street2?: string;
    city: string;
    postalCode?: string;
  };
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
interface SavedAddress {
  id: string;
  fullName: string;
  phoneNumber: string;
  addressLine1: string;
  addressLine2: string | null;
  city: string;
  postalCode: string | null;
  countryCode: MarketCode;
}
const checkoutFields = [
  ['recipient', 'Recipient name', 200, 'name'],
  ['phone', 'Phone', 30, 'tel'],
  ['street', 'Street address', 255, 'address-line1'],
  ['street2', 'Apartment or suite (optional)', 255, 'address-line2'],
  ['city', 'City', 100, 'address-level2'],
  ['postalCode', 'Postal code (optional)', 20, 'postal-code'],
] as const;
const prefix = (user: boolean) => (user ? '/customer' : '/guest');
export type CheckoutOption =
  { mode: 'development' | 'unavailable' } | { mode: 'pay-at-pickup'; pickupAddress: string };

export function getCheckoutOptions(market: MarketCode) {
  return apiRequest<CheckoutOption>('/storefront/checkout-options?market=' + market, {
    auth: false,
  });
}

export function LiveCheckout({ market }: { market: MarketCode }) {
  const { user, status } = useAuth();
  const option = useAsyncData(() => getCheckoutOptions(market), [market]);
  if (status === 'loading' || option.loading) return <p role="status">Loading checkout…</p>;
  if (option.error)
    return (
      <main className="store-container">
        <h1>Checkout</h1>
        <p role="alert">{option.error}</p>
        <button type="button" onClick={option.reload}>
          Retry
        </button>
      </main>
    );
  if (!option.data || option.data.mode === 'unavailable')
    return (
      <main className="store-container">
        <h1>Checkout</h1>
        <p>Ordering is currently unavailable in this market.</p>
        <Link href="/cart">Back to your bag</Link>
      </main>
    );
  return (
    <CheckoutForm
      key={(user?.id ?? 'guest') + market}
      account={Boolean(user)}
      market={market}
      pickupAddress={option.data.mode === 'pay-at-pickup' ? option.data.pickupAddress : undefined}
    />
  );
}
function CheckoutForm({
  account,
  market,
  pickupAddress,
}: {
  account: boolean;
  market: MarketCode;
  pickupAddress?: string;
}) {
  const router = useRouter();
  const bag = useAsyncData(
    () => apiRequest<Quote>(prefix(account) + '/bag?market=' + market, { auth: account }),
    [account, market],
  );
  const addresses = useAsyncData(
    () =>
      account && !pickupAddress
        ? apiRequest<SavedAddress[]>('/customer/addresses')
        : Promise.resolve([]),
    [account, pickupAddress],
  );
  const [address, setAddress] = useState({
    recipient: '',
    phone: '',
    street: '',
    street2: '',
    city: '',
    postalCode: '',
  });
  const [selectedAddress, setSelectedAddress] = useState('');
  const attempts = useRef(new Map<string, string>());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!bag.data?.revision || busy) return;
    const signature = JSON.stringify([bag.data.revision, address]);
    const requestId = attempts.current.get(signature) ?? crypto.randomUUID();
    attempts.current.set(signature, requestId);
    setBusy(true);
    setError('');
    try {
      const order = await apiRequest<Order>(prefix(account) + '/orders', {
        auth: account,
        method: 'POST',
        body: {
          ...(pickupAddress ? { recipient: address.recipient, phone: address.phone } : address),
          market,
          requestId,
          revision: bag.data.revision,
        },
      });
      router.push('/orders/' + order.id);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to place order.');
      if (e instanceof ApiError && e.status === 409) bag.reload();
      setBusy(false);
    }
  }
  return (
    <main className="store-container">
      <h1>{pickupAddress ? 'Pay at pickup' : 'Development checkout'}</h1>
      {pickupAddress ? (
        <p>
          Collect and pay for your order at <strong>{pickupAddress}</strong>.
        </p>
      ) : (
        <p>
          Simulated pickup and cash on delivery. No payment is collected or shipment dispatched.
          Shipping and tax under this development fixture are zero.
        </p>
      )}
      {bag.loading ? (
        <p>Loading bag…</p>
      ) : bag.error ? (
        <p role="alert">
          {bag.error} <button onClick={bag.reload}>Retry</button>
        </p>
      ) : !bag.data?.lines.length ? (
        <Link href={'/cart?market=' + market}>Review your bag</Link>
      ) : bag.data.subtotal === null ? (
        <p role="status">
          Some bag items are no longer available at the requested quantity.{' '}
          <Link href={'/cart?market=' + market}>Review your bag</Link>
        </p>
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
            {account && addresses.data?.some((entry) => entry.countryCode === market) && (
              <label>
                Saved address
                <select
                  value={selectedAddress}
                  onChange={(event) => {
                    setSelectedAddress(event.target.value);
                    const entry = addresses.data?.find(
                      (item) => item.id === event.target.value && item.countryCode === market,
                    );
                    if (entry)
                      setAddress({
                        recipient: entry.fullName,
                        phone: entry.phoneNumber,
                        street: entry.addressLine1,
                        street2: entry.addressLine2 ?? '',
                        city: entry.city,
                        postalCode: entry.postalCode ?? '',
                      });
                  }}
                >
                  <option value="">Enter an address</option>
                  {addresses.data
                    .filter((entry) => entry.countryCode === market)
                    .map((entry) => (
                      <option key={entry.id} value={entry.id}>
                        {entry.fullName} · {entry.addressLine1}
                      </option>
                    ))}
                </select>
              </label>
            )}
            {account && addresses.error && (
              <p role="status">Saved addresses are unavailable. You can enter one below.</p>
            )}
            {checkoutFields
              .filter(([name]) => !pickupAddress || name === 'recipient' || name === 'phone')
              .map(([name, label, max, autoComplete]) => (
                <label key={name}>
                  {label}
                  <input
                    required={name !== 'street2' && name !== 'postalCode'}
                    type={name === 'phone' ? 'tel' : 'text'}
                    autoComplete={autoComplete}
                    maxLength={max}
                    name={name}
                    value={address[name]}
                    onChange={(event) => {
                      setAddress((current) => ({ ...current, [name]: event.target.value }));
                      if (selectedAddress) setSelectedAddress('');
                    }}
                  />
                </label>
              ))}
            <p>Country · {market}</p>
            <button disabled={busy}>
              {busy
                ? 'Placing order…'
                : pickupAddress
                  ? 'Reserve for pickup'
                  : 'Place unpaid development order'}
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
  const [cancelling, setCancelling] = useState(false);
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
          {result.data?.detail?.shippingAddress && (
            <section
              aria-label={
                result.data.detail.paymentMethod === 'PAY_AT_PICKUP'
                  ? 'Pickup location'
                  : 'Order address'
              }
            >
              <h2>
                {result.data.detail.paymentMethod === 'PAY_AT_PICKUP'
                  ? 'Pickup location'
                  : 'Order address'}
              </h2>
              <address>
                {result.data.detail.shippingAddress.recipient}
                <br />
                {result.data.detail.shippingAddress.street}
                <br />
                {result.data.detail.shippingAddress.street2 && (
                  <>
                    {result.data.detail.shippingAddress.street2}
                    <br />
                  </>
                )}
                {[
                  result.data.detail.shippingAddress.city,
                  result.data.detail.shippingAddress.postalCode,
                ]
                  .filter(Boolean)
                  .join(' ')}
              </address>
            </section>
          )}
        </>
      )}
      {result.data?.detail?.status === 'CONFIRMED' &&
        result.data.detail.paymentStatus === 'UNPAID' &&
        ['DEVELOPMENT_COD', 'PAY_AT_PICKUP'].includes(result.data.detail.paymentMethod) &&
        id &&
        (confirming ? (
          <section>
            <p>Cancel this unpaid order and release its reserved stock?</p>
            <button
              disabled={cancelling}
              onClick={async () => {
                setCancelling(true);
                setFailure('');
                try {
                  await apiRequest(
                    prefix(account) + '/orders/' + encodeURIComponent(id) + '/cancel',
                    { method: 'POST', auth: account },
                  );
                  setConfirming(false);
                  result.reload();
                } catch (e) {
                  setFailure(e instanceof Error ? e.message : 'Cancellation failed.');
                } finally {
                  setCancelling(false);
                }
              }}
            >
              {cancelling ? 'Cancelling…' : 'Confirm cancellation'}
            </button>{' '}
            <button disabled={cancelling} onClick={() => setConfirming(false)}>
              Keep order
            </button>
          </section>
        ) : (
          <button onClick={() => setConfirming(true)}>Cancel order</button>
        ))}
      {failure && <p role="alert">{failure}</p>}
      {id && <Link href="/orders">Order history</Link>}
    </main>
  );
}
