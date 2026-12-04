'use client';

import Link from 'next/link';

export default function PageError({ reset }: { reset: () => void }) {
  return (
    <main className="store-container">
      <h1>This page could not load</h1>
      <p>Try loading the page again.</p>
      <div className="store-actions">
        <button type="button" onClick={reset}>
          Retry
        </button>
        <Link href="/">Veyora home</Link>
      </div>
    </main>
  );
}
