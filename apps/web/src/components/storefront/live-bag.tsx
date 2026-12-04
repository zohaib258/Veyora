'use client';
import Link from 'next/link';
import { useId, useState } from 'react';
import { MarketCode } from '@veyora/types';
import { apiRequest } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { useAsyncData } from '@/lib/use-async-data';
import { storeMoney } from '@/lib/services/storefront.service';
import { MediaImage } from '@/components/admin/media-image';
import { getCheckoutOptions } from './live-orders';

interface Line {
  variantId: string;
  sku: string;
  title: string;
  slug: string;
  color: string;
  size: string;
  quantity: number;
  available: number;
  amount: string | null;
  imageUrl: string | null;
  brand: string;
}
interface Bag {
  lines: Line[];
  subtotal: string | null;
  market: MarketCode;
}
interface Saved {
  id: string;
  title: string;
  slug: string;
  imageUrl: string | null;
  brand: string;
}
const bagPath = (account: boolean) => (account ? '/customer/bag' : '/guest/bag');
const getBag = (account: boolean, market: MarketCode) =>
  apiRequest<Bag>(bagPath(account) + '?market=' + market, { auth: account });
const setQuantity = (account: boolean, market: MarketCode, id: string, quantity: number) =>
  apiRequest<Bag>(bagPath(account) + '/' + id, {
    auth: account,
    method: 'PUT',
    body: { market, quantity },
  });

export function BuyControls({
  id,
  variantId,
  market,
  available,
}: {
  id: string;
  variantId: string;
  market: MarketCode;
  available: boolean;
}) {
  const { user, status } = useAuth();
  const [quantity, setQuantityInput] = useState('1');
  const formId = useId();
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await action();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to update.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="store-buy-controls">
      <form
        id={formId}
        onSubmit={(e) => {
          e.preventDefault();
          void run(async () => {
            const bag = await getBag(Boolean(user), market);
            const count = bag.lines.find((l) => l.variantId === variantId)?.quantity ?? 0;
            await setQuantity(Boolean(user), market, variantId, count + Number(quantity));
            setNotice('Added to your bag.');
          });
        }}
      >
        <label>
          Quantity{' '}
          <input
            type="number"
            min={1}
            max={99}
            value={quantity}
            onChange={(e) => setQuantityInput(e.target.value)}
            required
            disabled={!available}
          />
        </label>
      </form>
      <div className="store-purchase-actions">
        <button
          type="submit"
          form={formId}
          className="store-button"
          disabled={!available || busy || status === 'loading'}
        >
          Add to bag
        </button>
        {user ? (
          <button
            type="button"
            className="store-button store-button-outline"
            disabled={busy}
            onClick={() =>
              void run(async () => {
                await apiRequest('/customer/wishlist/' + id, {
                  method: 'PUT',
                  body: { saved: true },
                });
                setNotice('Saved to your wishlist.');
              })
            }
          >
            Save to wishlist
          </button>
        ) : (
          <Link href="/login" className="store-button store-button-outline">
            Sign in to save
          </Link>
        )}
        <Link href={'/cart?market=' + market} className="store-button store-button-outline">
          View bag
        </Link>
      </div>
      {notice && <p role="status">{notice}</p>}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}

export function LiveBag({ market }: { market: MarketCode }) {
  const { user, status } = useAuth();
  if (status === 'loading') return <p role="status">Loading bag…</p>;
  return (
    <BagContents key={(user?.id ?? 'guest') + market} account={Boolean(user)} market={market} />
  );
}
function BagContents({ account, market }: { account: boolean; market: MarketCode }) {
  const state = useAsyncData(() => getBag(account, market), [account, market]);
  const checkout = useAsyncData(() => getCheckoutOptions(market), [market]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function change(id: string, quantity: number) {
    setBusy(true);
    setError('');
    try {
      state.setData(await setQuantity(account, market, id, quantity));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to update bag.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="store-container">
      <h1>Shopping bag</h1>
      {state.error ? (
        <p role="alert">
          {state.error} <button onClick={state.reload}>Retry</button>
        </p>
      ) : state.loading ? (
        <p>Loading bag…</p>
      ) : (
        <>
          {!state.data?.lines.length && <p>Your bag is empty.</p>}
          <div className="store-product-grid store-saved-grid">
            {state.data?.lines.map((l) => {
              const href =
                '/shop/' +
                encodeURIComponent(l.slug) +
                '?' +
                new URLSearchParams({ market, sku: l.sku });
              return (
                <article key={l.variantId} className="store-product-card">
                  <Link href={href}>
                    <MediaImage
                      src={l.imageUrl}
                      alt={l.title + ' in ' + l.color}
                      className="store-product-image"
                    />
                    <h2>{l.title}</h2>
                  </Link>
                  <p>
                    {l.brand} · {l.color} · {l.size} ·{' '}
                    {l.amount === null ? 'Unavailable' : storeMoney(l.amount, market)}
                  </p>
                  <form
                    className="store-bag-line-actions"
                    onSubmit={(e) => {
                      e.preventDefault();
                      void change(l.variantId, Number(new FormData(e.currentTarget).get('qty')));
                    }}
                  >
                    <label>
                      Quantity{' '}
                      <input
                        key={l.quantity}
                        name="qty"
                        type="number"
                        min={1}
                        max={Math.min(l.available, 99)}
                        required
                        defaultValue={l.quantity}
                      />
                    </label>
                    <button
                      type="submit"
                      className="store-button"
                      disabled={busy || l.available < 1}
                    >
                      Update
                    </button>
                    <button
                      type="button"
                      className="store-button store-button-outline"
                      disabled={busy}
                      onClick={() => void change(l.variantId, 0)}
                    >
                      Remove
                    </button>
                  </form>
                </article>
              );
            })}
          </div>
          {checkout.data &&
            checkout.data.mode !== 'unavailable' &&
            Boolean(state.data?.lines.length) &&
            state.data?.subtotal != null && (
              <Link className="store-button" href={'/checkout?market=' + market}>
                {checkout.data.mode === 'pay-at-pickup'
                  ? 'Continue to pickup checkout'
                  : 'Development checkout'}
              </Link>
            )}
          {Boolean(state.data?.lines.length) && (
            <p>
              Subtotal ·{' '}
              {state.data?.subtotal != null
                ? storeMoney(state.data.subtotal, market)
                : 'Review unavailable items'}
            </p>
          )}
        </>
      )}
      {error && <p role="alert">{error}</p>}
      <Link href={'/shop?market=' + market}>Continue shopping</Link>
    </main>
  );
}
export function LiveWishlist() {
  const { user, status } = useAuth();
  if (status === 'loading') return <p>Loading account…</p>;
  if (!user)
    return (
      <main className="store-container">
        <h1>Wishlist</h1>
        <Link href="/login">Sign in to see saved items</Link>
      </main>
    );
  return <SavedItems key={user.id} />;
}
function SavedItems() {
  const state = useAsyncData(() => apiRequest<Saved[]>('/customer/wishlist'), []);
  const [error, setError] = useState('');
  return (
    <main className="store-container">
      <h1>Wishlist</h1>
      {state.error ? (
        <p role="alert">
          {state.error} <button onClick={state.reload}>Retry</button>
        </p>
      ) : state.loading ? (
        <p>Loading saved items…</p>
      ) : !state.data?.length ? (
        <p>Your wishlist is empty.</p>
      ) : (
        <div className="store-product-grid store-saved-grid">
          {state.data.map((item) => (
            <article key={item.id} className="store-product-card">
              <Link href={'/shop/' + encodeURIComponent(item.slug)}>
                <MediaImage src={item.imageUrl} alt={item.title} className="store-product-image" />
                <h2>{item.title}</h2>
              </Link>
              <p>{item.brand}</p>
              <button
                type="button"
                className="store-button store-button-outline"
                onClick={async () => {
                  try {
                    await apiRequest('/customer/wishlist/' + item.id, {
                      method: 'PUT',
                      body: { saved: false },
                    });
                    setError('');
                    state.reload();
                  } catch (e) {
                    setError(e instanceof Error ? e.message : 'Unable to update wishlist.');
                  }
                }}
              >
                Remove
              </button>
            </article>
          ))}
        </div>
      )}
      {error && <p role="alert">{error}</p>}
      <Link href="/shop">Browse the collection</Link>
    </main>
  );
}
