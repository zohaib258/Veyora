import Link from 'next/link';

export default function ShippingReturns() {
  return (
    <main className="store-container">
      <article className="store-prose">
        <h1>Shipping &amp; returns</h1>
        <h2>Delivery</h2>
        <p>
          Orders ship from Lahore. The delivery address determines whether a local delivery team or
          a courier serves a domestic order.
        </p>
        <h2>International orders</h2>
        <p>
          International delivery is planned on Delivered at Place terms. Import duties and taxes may
          be collected from the recipient separately.
        </p>
        <h2>Returns and exchanges</h2>
        <p>
          Eligibility depends on the market and the product. Keep your order reference and contact
          support to request a return or a size or colour exchange.
        </p>
        <Link href="/contact">Contact support</Link>
      </article>
    </main>
  );
}
