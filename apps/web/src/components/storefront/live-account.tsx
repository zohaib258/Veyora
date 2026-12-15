'use client';
import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { MarketCode } from '@veyora/types';
import { apiRequest } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { useAsyncData } from '@/lib/use-async-data';

const fields = [
  ['fullName', 'Recipient', 200, true],
  ['phoneNumber', 'Phone', 30, true],
  ['addressLine1', 'Street address', 255, true],
  ['addressLine2', 'Apartment or suite', 255, false],
  ['city', 'City', 100, true],
  ['stateProvince', 'State or province', 100, false],
  ['postalCode', 'Postal code', 20, false],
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
      className={
        embedded
          ? 'store-profile-details'
          : 'store-container store-brand-surface store-account-subpage'
      }
    >
      {embedded ? (
        <h2>Personal details</h2>
      ) : (
        <>
          <Link href="/account">Account</Link>
          <h1>{addresses ? 'Address book' : 'Shopping profile'}</h1>
        </>
      )}
      {addresses && (
        <section aria-label="Saved addresses">
          {list.error ? (
            <p role="alert">
              {list.error} <button onClick={list.reload}>Retry</button>
            </p>
          ) : list.loading ? (
            <p>Loading addresses…</p>
          ) : !list.data?.length ? (
            <p>Your address book is empty.</p>
          ) : (
            list.data.map((a) => (
              <article key={a.id}>
                <h2>
                  {a.fullName}
                  {a.isDefault ? ' · Default' : ''}
                </h2>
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
                  disabled={busy}
                  onClick={() => {
                    setEdited(a);
                    setNotice('');
                    setError('');
                  }}
                >
                  Edit address
                </button>
              </article>
            ))
          )}
        </section>
      )}
      <form key={edited?.id ?? user.id} onSubmit={save} className="store-form">
        {addresses ? (
          <>
            <h2>{edited ? 'Edit address' : 'Add an address'}</h2>
            {fields.map(([name, label, max, required]) => (
              <label key={name}>
                {label}
                <input
                  name={name}
                  defaultValue={edited?.[name] ?? ''}
                  required={required}
                  maxLength={max}
                />
              </label>
            ))}
            <label>
              Country
              <select name="countryCode" defaultValue={edited?.countryCode ?? MarketCode.PK}>
                {Object.values(MarketCode).map((code) => (
                  <option key={code}>{code}</option>
                ))}
              </select>
            </label>
            <label>
              <input type="checkbox" name="isDefault" defaultChecked={edited?.isDefault} /> Default
              shipping address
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
        <button disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
        {edited && (
          <button disabled={busy} type="button" onClick={() => setEdited(null)}>
            Cancel edit
          </button>
        )}
      </form>
      {error && <p role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}
    </Wrapper>
  );
}
