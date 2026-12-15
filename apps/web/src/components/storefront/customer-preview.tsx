'use client';

import Link from 'next/link';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Role } from '@veyora/types';
import { ConfirmDialog } from '@/components/admin/ui';
import { useAuth } from '@/lib/auth-context';
import { getErrorMessage } from '@/lib/errors';
import { isMockMode } from '@/lib/mock-mode';
import {
  addressError,
  EMPTY_ADDRESS,
  getDemoOrders,
  normalizeAddress,
  PAYMENT_LABELS,
  type DemoOrder,
  type DeliveryAddress,
} from '@/lib/services/demo-checkout.service';
import {
  getDemoAddresses,
  getDemoProfile,
  saveDemoAddresses,
  saveDemoProfile,
  type PreviewAddress,
} from '@/lib/services/customer-preview.service';
import { MARKET_NAMES, storeMoney } from '@/lib/services/storefront.service';
import { AddressFields } from './address-fields';
import { useStore } from './store-provider';

function PreviewScope({ title, render }: { title: string; render: (owner: string) => ReactNode }) {
  const { user, status, isAdminPreview } = useAuth();
  const customer = !isAdminPreview && user?.roles.includes(Role.CUSTOMER) ? user : null;
  return (
    <main className="store-container">
      <h1>{title}</h1>
      {!isMockMode() ? (
        <p>
          Shopping account features require a connected Veyora service.{' '}
          <Link href="/account">Account security</Link>
        </p>
      ) : status === 'loading' ? (
        <p role="status">Loading your session…</p>
      ) : (
        <>
          <p className="store-note">
            Development preview. Use sample information. Records are stored in this browser tab.
          </p>
          <nav className="store-actions" aria-label="Shopping account">
            {customer ? (
              <Link href="/account">Account security</Link>
            ) : (
              <Link href="/login">Sign in</Link>
            )}
            <Link href="/account/profile">Shopping profile</Link>
            <Link href="/account/addresses">Addresses</Link>
            <Link href="/orders">Orders</Link>
            <Link href="/wishlist">Wishlist</Link>
          </nav>
          {render(customer ? 'customer:' + customer.id : 'guest')}
        </>
      )}
    </main>
  );
}

function Addresses({ owner }: { owner: string }) {
  const { market } = useStore();
  const [items, setItems] = useState<PreviewAddress[] | null>(null);
  const [editing, setEditing] = useState<PreviewAddress | null>(null);
  const [remove, setRemove] = useState<PreviewAddress | null>(null);
  const [address, setAddress] = useState<DeliveryAddress>(EMPTY_ADDRESS);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => setItems(getDemoAddresses(owner)), [owner]);

  function persist(next: PreviewAddress[], message: string) {
    setNotice('');
    setError('');
    try {
      saveDemoAddresses(owner, next);
      setItems(next);
      setEditing(null);
      setAddress(EMPTY_ADDRESS);
      setRemove(null);
      setNotice(message);
    } catch (error) {
      setError(getErrorMessage(error));
      setRemove(null);
    }
  }

  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!items) return;
    const fail = addressError(address, editing?.market ?? market);
    if (fail) {
      setError(fail);
      return;
    }
    const next = {
      id: editing?.id ?? crypto.randomUUID(),
      market: editing?.market ?? market,
      address: normalizeAddress(address),
    };
    persist([...items.filter((item) => item.id !== next.id), next], 'Preview address saved.');
  };

  return (
    <div className="store-split">
      <div>
        <h2>Saved addresses</h2>
        {!items ? (
          <p role="status">Loading addresses…</p>
        ) : items.length === 0 ? (
          <p>You have no saved addresses.</p>
        ) : (
          <ul className="store-list">
            {items.map((item) => (
              <li key={item.id}>
                <div>
                  <strong>{item.address.name}</strong>
                  <div>
                    {[
                      item.address.line1,
                      item.address.line2,
                      item.address.city,
                      item.address.region,
                      item.address.postalCode,
                      MARKET_NAMES[item.market],
                    ]
                      .filter(Boolean)
                      .join(', ')}
                  </div>
                  <div>{item.address.phone}</div>
                </div>
                <div className="store-actions">
                  <button
                    onClick={() => {
                      setEditing(item);
                      setAddress(item.address);
                      setNotice('');
                      setError('');
                    }}
                  >
                    Edit
                  </button>
                  <button className="store-text-button" onClick={() => setRemove(item)}>
                    Remove
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
      <form className="store-panel" onSubmit={save}>
        <h2>{editing ? 'Edit address' : 'New address'}</h2>
        <p>{MARKET_NAMES[editing?.market ?? market]}</p>
        <AddressFields value={address} onChange={setAddress} market={editing?.market ?? market} />
        <div className="store-actions">
          <button type="submit" disabled={!items}>
            Save address
          </button>
          {editing && (
            <button
              type="button"
              className="store-text-button"
              onClick={() => {
                setEditing(null);
                setAddress(EMPTY_ADDRESS);
                setError('');
              }}
            >
              Cancel edit
            </button>
          )}
        </div>
        {error && <p role="alert">{error}</p>}
        {notice && <p role="status">{notice}</p>}
      </form>
      <ConfirmDialog
        open={Boolean(remove)}
        title="Remove this address?"
        message="The address will be removed from this browser tab."
        confirmLabel="Remove address"
        onConfirm={() => {
          if (remove && items)
            persist(
              items.filter((item) => item.id !== remove.id),
              'Preview address removed.',
            );
        }}
        onCancel={() => setRemove(null)}
      />
    </div>
  );
}

function Profile({ owner }: { owner: string }) {
  const [profile, setProfile] = useState<ReturnType<typeof getDemoProfile> | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  useEffect(() => setProfile(getDemoProfile(owner)), [owner]);
  if (!profile) return <p role="status">Loading shopping profile…</p>;
  return (
    <form
      className="store-panel store-prose"
      onSubmit={(event) => {
        event.preventDefault();
        setNotice('');
        setError('');
        try {
          if (!profile.name.trim()) throw new Error('Enter a name for your preview profile.');
          saveDemoProfile(owner, {
            name: profile.name.trim(),
            email: profile.email.trim(),
            phone: profile.phone.trim(),
          });
          setNotice('Shopping profile saved for checkout preview.');
        } catch (error) {
          setError(getErrorMessage(error));
        }
      }}
    >
      <p>
        Save example contact details for checkout. Your account sign-in and security details are
        managed separately.
      </p>
      <div className="store-form-grid">
        <label>
          Name
          <input
            autoComplete="name"
            maxLength={120}
            required
            value={profile.name}
            onChange={(event) => setProfile({ ...profile, name: event.target.value })}
          />
        </label>
        <label>
          Email
          <input
            type="email"
            autoComplete="email"
            maxLength={120}
            required
            value={profile.email}
            onChange={(event) => setProfile({ ...profile, email: event.target.value })}
          />
        </label>
        <label>
          Phone (optional)
          <input
            type="tel"
            autoComplete="tel"
            maxLength={24}
            value={profile.phone}
            onChange={(event) => setProfile({ ...profile, phone: event.target.value })}
          />
        </label>
      </div>
      <p>
        <button type="submit">Save preview profile</button>
      </p>
      {notice && <p role="status">{notice}</p>}
      {error && <p role="alert">{error}</p>}
    </form>
  );
}

function OrderDetail({ order }: { order: DemoOrder }) {
  return (
    <div className="store-panel">
      <h2>{order.id}</h2>
      <p>
        {MARKET_NAMES[order.market]} · {new Date(order.createdAt).toLocaleString()}
      </p>
      <p>Demo order · Payment pending · Unpaid</p>
      <p>Selected method {PAYMENT_LABELS[order.method]}</p>
      <p>Delivery city {order.city}</p>
      <ul className="store-list">
        {order.lines.map((line) => (
          <li key={line.variantId}>
            <div>
              {line.name}
              <div>
                {line.option} · Qty {line.quantity}
              </div>
            </div>
            <span>
              {storeMoney(
                (BigInt(line.quantity) * BigInt(line.unitMinor)).toString(),
                order.market,
              )}
            </span>
          </li>
        ))}
      </ul>
      <p>
        <strong>Total {storeMoney(order.totalMinor, order.market)}</strong>
      </p>
      <Link href="/orders">View order history</Link>
    </div>
  );
}

function Orders({ owner, id }: { owner: string; id?: string }) {
  const [orders, setOrders] = useState<DemoOrder[] | null>(null);
  useEffect(() => setOrders(getDemoOrders(owner)), [owner]);
  if (!orders) return <p role="status">Loading orders…</p>;
  if (id) {
    const order = orders.find((item) => item.id === id);
    return order ? (
      <OrderDetail order={order} />
    ) : (
      <p>
        Order unavailable in this preview session. <Link href="/orders">View your orders</Link>
      </p>
    );
  }
  return orders.length === 0 ? (
    <p>
      No demo orders yet. <Link href="/shop">Browse the collection</Link>
    </p>
  ) : (
    <ul className="store-list">
      {orders.map((order) => (
        <li key={order.id}>
          <Link href={'/orders/' + order.id}>{order.id}</Link>
          <time dateTime={order.createdAt}>{new Date(order.createdAt).toLocaleDateString()}</time>
          <span>Unpaid · {storeMoney(order.totalMinor, order.market)}</span>
        </li>
      ))}
    </ul>
  );
}

export function AddressBookPage() {
  return (
    <PreviewScope
      title="Address book"
      render={(owner) => <Addresses owner={owner} key={owner} />}
    />
  );
}
export function ShoppingProfilePage({ embedded = false }: { embedded?: boolean }) {
  const { user } = useAuth();
  if (embedded && user) {
    const owner = 'customer:' + user.id;
    return (
      <section className="store-profile-details">
        <h2>Personal details</h2>
        <Profile owner={owner} key={owner} />
      </section>
    );
  }
  return (
    <PreviewScope
      title="Shopping profile"
      render={(owner) => <Profile owner={owner} key={owner} />}
    />
  );
}
export function OrdersPage({ id }: { id?: string }) {
  return (
    <PreviewScope
      title={id ? 'Order details' : 'Order history'}
      render={(owner) => <Orders id={id} owner={owner} key={owner} />}
    />
  );
}
