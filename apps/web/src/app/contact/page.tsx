'use client';

import Link from 'next/link';
import { useStore } from '@/components/storefront/store-provider';

export default function ContactPage() {
  const { preferences, mock } = useStore();
  return (
    <main className="store-container">
      <article className="store-prose">
        <h1>Contact us</h1>
        <p>
          For help with sizing, products or an order, contact the {preferences.storeName} support
          team. Include your order reference if you have one.
        </p>
        {mock && <p>Development preview contact details.</p>}
        <p>
          Email <a href={'mailto:' + preferences.supportEmail}>{preferences.supportEmail}</a>
        </p>
        {mock && preferences.supportPhone && <p>Phone {preferences.supportPhone}</p>}
        {mock && preferences.whatsappNumber && <p>WhatsApp {preferences.whatsappNumber}</p>}
        <Link href="/faq">Find answers to common questions</Link>
      </article>
    </main>
  );
}
