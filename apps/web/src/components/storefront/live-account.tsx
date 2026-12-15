'use client';
import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { MarketCode } from '@veyora/types';
import { apiRequest } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { useAsyncData } from '@/lib/use-async-data';

const fields = [
  ['fullName', 'Recipient', 200, true, 'shipping name'],
  ['phoneNumber', 'Phone', 30, true, 'shipping tel'],
  ['addressLine1', 'Street address', 255, true, 'shipping address-line1'],
  ['addressLine2', 'Apartment or suite', 255, false, 'shipping address-line2'],
  ['city', 'City', 100, true, 'shipping address-level2'],
  ['stateProvince', 'State or province', 100, false, 'shipping address-level1'],
  ['postalCode', 'Postal code', 20, false, 'shipping postal-code'],
] as const;
type Address = Record<(typeof fields)[number][0], string | null> & {
  id: string;
  countryCode: MarketCode;
  isDefault: boolean;
};

export function LiveAccount({
  addresses = false,
  embedded = false,
}: {
  addresses?: boolean;
  embedded?: boolean;
}) {
  const { user, status, isAdminPreview, refreshUser } = useAuth();
  const [edited, setEdited] = useState<Address | null>(null);
  const [adding, setAdding] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const list = useAsyncData(
    () =>
      addresses && user && !isAdminPreview
        ? apiRequest<Address[]>('/customer/addresses')
        : Promise.resolve([]),
    [addresses, user?.id, isAdminPreview],
  );
  if (status === 'loading')
    return (
      <main className="store-container" role="status">
        Loading account…
      </main>
    );
  if (!user || isAdminPreview)
    return (
      <main className="store-container">
        <Link href="/login">Sign in to your account</Link>
      </main>
    );
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form));
    setBusy(true);
    setError('');
    setNotice('');
    try {
      if (addresses) {
        await apiRequest('/customer/addresses' + (edited ? '/' + edited.id : ''), {
          method: edited ? 'PUT' : 'POST',
          body: { ...values, isDefault: values.isDefault === 'on' },
        });
        setEdited(null);
        setAdding(false);
        form.reset();
        list.reload();
        setNotice('Address saved.');
      } else {
        await apiRequest('/customer/profile', {
          method: 'PATCH',
          body: { ...values, phoneNumber: values.phoneNumber || null },
        });
        await refreshUser();
        setNotice('Profile saved.');
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to save your changes.');
    } finally {
      setBusy(false);
    }
  }
  const Wrapper = embedded ? 'section' : 'main';
  return (
    <Wrapper
      className={embedded ? 'store-profile-details' : 'store-account-backdrop store-brand-surface'}
    >
      <div className={embedded ? undefined : 'store-account-card store-address-card'}>
        {embedded ? (
          <h2>Personal details</h2>
        ) : (
          <>
            <Link className="store-account-back" href="/account">
              <span aria-hidden="true">←</span> Back to account
            </Link>
            <h1>{addresses ? 'Address book' : 'Shopping profile'}</h1>
          </>
        )}
        {addresses && (
          <section className="store-addresses" aria-label="Saved addresses">
            {list.error ? (
              <p role="alert">
                {list.error}{' '}
                <button
                  className="store-button store-button-outline"
                  type="button"
                  onClick={list.reload}
                >
                  Retry
                </button>
              </p>
            ) : list.loading ? (
              <p>Loading addresses…</p>
            ) : !list.data?.length ? (
              <p className="store-address-empty">No saved addresses yet.</p>
            ) : (
              list.data.map((a) => (
                <article key={a.id}>
                  <h3>
                    {a.fullName}
                    {a.isDefault ? ' · Default' : ''}
                  </h3>
                  <p>
                    {[
                      a.addressLine1,
                      a.addressLine2,
                      a.city,
                      a.stateProvince,
                      a.postalCode,
                      a.countryCode,
                    ]
                      .filter(Boolean)
                      .join(', ')}
                  </p>
                  <button
                    className="store-button store-button-outline"
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setEdited(a);
                      setAdding(false);
                      setNotice('');
                      setError('');
                    }}
                  >
                    Edit address
                  </button>
                </article>
              ))
            )}
            {!adding && !edited && (
              <button
                type="button"
                className="store-button"
                onClick={() => {
                  setAdding(true);
                  setNotice('');
                  setError('');
                }}
              >
                Add address
              </button>
            )}
          </section>
        )}
        {(!addresses || adding || edited) && (
          <form key={edited?.id ?? user.id} onSubmit={save} className="store-account-fields">
            {addresses ? (
              <>
                <h2 className="store-form-wide">{edited ? 'Edit address' : 'Add an address'}</h2>
                {fields.map(([name, label, max, required, autoComplete]) => (
                  <label key={name}>
                    {label}
                    <input
                      name={name}
                      type={name === 'phoneNumber' ? 'tel' : 'text'}
                      autoComplete={autoComplete}
                      defaultValue={edited?.[name] ?? ''}
                      required={required}
                      maxLength={max}
                    />
                  </label>
                ))}
                <label>
                  Country
                  <select
                    name="countryCode"
                    autoComplete="shipping country"
                    defaultValue={edited?.countryCode ?? MarketCode.PK}
                  >
                    {Object.values(MarketCode).map((code) => (
                      <option key={code}>{code}</option>
                    ))}
                  </select>
                </label>
                <label className="store-form-wide store-default-address">
                  <input type="checkbox" name="isDefault" defaultChecked={edited?.isDefault} />{' '}
                  Default shipping address
                </label>
              </>
            ) : (
              <>
                {!embedded && <p>{user.email}</p>}
                <label>
                  First name
                  <input
                    required
                    maxLength={100}
                    name="firstName"
                    autoComplete="given-name"
                    defaultValue={user.firstName}
                  />
                </label>
                <label>
                  Last name
                  <input
                    required
                    maxLength={100}
                    name="lastName"
                    autoComplete="family-name"
                    defaultValue={user.lastName}
                  />
                </label>
                <label>
                  Phone
                  <input
                    type="tel"
                    name="phoneNumber"
                    autoComplete="tel"
                    maxLength={30}
                    defaultValue={user.phoneNumber ?? ''}
                  />
                </label>
              </>
            )}
            <div className="store-form-wide store-account-form-actions">
              <button className="store-button" disabled={busy}>
                {busy ? 'Saving…' : addresses ? 'Save address' : 'Save profile'}
              </button>
              {addresses && (
                <button
                  className="store-button store-button-outline"
                  disabled={busy}
                  type="button"
                  onClick={() => {
                    setEdited(null);
                    setAdding(false);
                    setError('');
                  }}
                >
                  Cancel
                </button>
              )}
            </div>
          </form>
        )}
        {error && <p role="alert">{error}</p>}
        {notice && <p role="status">{notice}</p>}
      </div>
    </Wrapper>
  );
}
