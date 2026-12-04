import Link from 'next/link';

export default function Privacy() {
  return (
    <main className="store-container">
      <article className="store-prose">
        <h1>Privacy</h1>
        <h2>Account information</h2>
        <p>
          Veyora uses account details for sign-in and account security. You can review your profile,
          active sessions and two-factor settings from your account.
        </p>
        <h2>Storefront preview</h2>
        <p>
          In development, the bag, wishlist, example addresses and demo receipts are stored in the
          current browser tab. Use sample contact and delivery details when testing checkout.
        </p>
        <p>
          For questions about your information, <Link href="/contact">contact Veyora support</Link>.
        </p>
      </article>
    </main>
  );
}
