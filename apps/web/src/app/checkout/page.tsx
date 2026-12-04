'use client';

import { Suspense, useEffect, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { LiveCheckout } from '@/components/storefront/live-orders';
import { isMockMode } from '@/lib/mock-mode';
import { useRouter, useSearchParams } from 'next/navigation';
import { MarketCode, PaymentProviderName, Role } from '@veyora/types';
import { Button, Modal } from '@/components/admin/ui';
import { useAuth } from '@/lib/auth-context';
import { getErrorMessage } from '@/lib/errors';
import { getDemoAddresses, getDemoProfile } from '@/lib/services/customer-preview.service';
import {
  createDemoOrder,
  DEMO_CONFIRMATION_CODE,
  demoPaymentMethods,
  EMPTY_ADDRESS,
  PAYMENT_LABELS,
} from '@/lib/services/demo-checkout.service';
import { MARKET_NAMES } from '@/lib/services/storefront.service';
import { AddressFields } from '@/components/storefront/address-fields';
import { CartSummary } from '@/components/storefront/cart';
import { StoreAvailability } from '@/components/storefront/catalogue';
import { useStore } from '@/components/storefront/store-provider';

function CheckoutForm() {
  const router = useRouter();
  const { user, isAdminPreview } = useAuth();
  const { market, quote, clearCart, reload } = useStore();
  const customer = !isAdminPreview && user?.roles.includes(Role.CUSTOMER) ? user : null;
  const [address, setAddress] = useState(EMPTY_ADDRESS);
  const owner = customer ? 'customer:' + customer.id : 'guest';
  const [saved, setSaved] = useState<ReturnType<typeof getDemoAddresses>>([]);
  const [email, setEmail] = useState('');
  useEffect(() => {
    setSaved(getDemoAddresses(owner).filter((item) => item.market === market));
    const profile = getDemoProfile(owner);
    setEmail(profile.email);
    setAddress({ ...EMPTY_ADDRESS, name: profile.name, phone: profile.phone });
  }, [owner, market]);
  const [method, setMethod] = useState(PaymentProviderName.SAFEPAY);
  const [startedVerification, setStartedVerification] = useState(false);
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [dutiesAcknowledged, setDutiesAcknowledged] = useState(market === MarketCode.PK);
  const request = useRef<string | null>(null);
  const submitting = useRef(false);
  const needsVerification = !customer || method === PaymentProviderName.COD;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (
      !dutiesAcknowledged ||
      submitting.current ||
      !quote.length ||
      quote.some((line) => !line.valid)
    )
      return;
    submitting.current = true;
    setBusy(true);
    setError('');
    try {
      request.current ??= 'DEMO-' + crypto.randomUUID();
      const order = await createDemoOrder({
        id: request.current,
        owner,
        market,
        address,
        email,
        method,
        verificationCode: code,
        lines: quote.map(({ variantId, quantity, item }) => ({
          variantId,
          quantity,
          expectedMinor: item?.variant.price?.amountMinorUnits ?? '',
        })),
      });
      clearCart();
      router.replace('/orders/' + order.id);
    } catch (error) {
      setError(getErrorMessage(error));
      reload();
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  if (!quote.length || quote.some((line) => !line.valid))
    return (
      <p>
        Review your items before continuing. <Link href="/cart">Open your bag</Link>
      </p>
    );
  return (
    <div className="store-split">
      <Modal
        open={!dutiesAcknowledged}
        title="International delivery"
        onClose={() => router.push('/cart')}
        footer={<Button onClick={() => setDutiesAcknowledged(true)}>Continue to checkout</Button>}
      >
        <p>
          International deliveries are planned under Delivered at Place terms. The recipient may owe
          import duties, local taxes and handling fees at delivery.
        </p>
      </Modal>
      <form className="store-panel" onSubmit={(event) => void submit(event)}>
        <fieldset disabled={busy}>
          <legend>Delivery to {MARKET_NAMES[market]}</legend>
          <p>Use sample contact and address details for this preview.</p>
          <label>
            Email
            <input
              type="email"
              autoComplete="email"
              required
              maxLength={120}
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </label>
          {saved.length > 0 && (
            <label>
              Saved preview address
              <select
                defaultValue=""
                onChange={(event) => {
                  const choice = saved.find((item) => item.id === event.target.value);
                  if (choice) setAddress(choice.address);
                }}
              >
                <option value="">Enter a custom address</option>
                {saved.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.address.name} · {item.address.city}
                  </option>
                ))}
              </select>
            </label>
          )}
          <AddressFields value={address} onChange={setAddress} market={market} />
          <p>
            <Link href="/account/addresses">Manage preview addresses</Link>
          </p>
        </fieldset>
        <fieldset disabled={busy}>
          <legend>Demo payment</legend>
          <label>
            Payment method
            <select
              value={method}
              onChange={(event) => {
                const next = demoPaymentMethods(market).find(
                  (option) => option === event.target.value,
                );
                if (next) setMethod(next);
                setStartedVerification(false);
                setCode('');
              }}
            >
              {demoPaymentMethods(market).map((option) => (
                <option key={option} value={option}>
                  {PAYMENT_LABELS[option]}
                </option>
              ))}
            </select>
          </label>
          <p>This preview keeps payment unpaid and creates a demo receipt in this tab.</p>
          {needsVerification && (
            <div className="store-panel">
              {!startedVerification ? (
                <button type="button" onClick={() => setStartedVerification(true)}>
                  Show demo verification code
                </button>
              ) : (
                <>
                  <p>
                    Enter the demo code <strong>{DEMO_CONFIRMATION_CODE}</strong>.
                  </p>
                  <label>
                    Verification code
                    <input
                      inputMode="numeric"
                      autoComplete="off"
                      required
                      pattern="[0-9]{6}"
                      maxLength={6}
                      value={code}
                      onChange={(event) => setCode(event.target.value)}
                    />
                  </label>
                </>
              )}
            </div>
          )}
        </fieldset>
        {error && <p role="alert">{error}</p>}
        <button type="submit" disabled={busy || (needsVerification && !startedVerification)}>
          {busy ? 'Creating demo order…' : 'Create unpaid demo order'}
        </button>
      </form>
      <aside>
        <CartSummary />
      </aside>
    </div>
  );
}

function ConnectedCheckout() {
  const params = useSearchParams();
  const market = Object.values(MarketCode).find((m) => m === params.get('market')) ?? MarketCode.PK;
  return <LiveCheckout market={market} />;
}
export default function CheckoutPage() {
  if (!isMockMode())
    return (
      <Suspense fallback={<p>Loading checkout?</p>}>
        <ConnectedCheckout />
      </Suspense>
    );
  const { market } = useStore();
  const { status } = useAuth();
  return (
    <main className="store-container">
      <p>
        <Link href="/cart">Back to your bag</Link>
      </p>
      <h1>Checkout preview</h1>
      <StoreAvailability>
        {status === 'loading' ? (
          <p role="status">Loading checkout…</p>
        ) : (
          <CheckoutForm key={market} />
        )}
      </StoreAvailability>
    </main>
  );
}
