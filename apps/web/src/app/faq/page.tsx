import Link from 'next/link';

export default function Faq() {
  return (
    <main className="store-container">
      <article className="store-prose">
        <h1>Frequently asked questions</h1>
        <details>
          <summary>How do I choose my size?</summary>
          <p>
            Open the size guide on the product page and compare its garment measurements with an
            item that fits you.
          </p>
        </details>
        <details>
          <summary>Why do prices change when I switch markets?</summary>
          <p>
            Veyora uses a separate price list for each market and currency. Availability can vary by
            size and market.
          </p>
        </details>
        <details>
          <summary>Where can I see my orders?</summary>
          <p>
            Use <Link href="/orders">Order history</Link> to find orders for the current shopping
            session.
          </p>
        </details>
        <details>
          <summary>How do shipping and returns work?</summary>
          <p>
            See <Link href="/shipping-returns">Shipping &amp; returns</Link> for delivery and return
            information, or <Link href="/contact">contact support</Link>.
          </p>
        </details>
      </article>
    </main>
  );
}
