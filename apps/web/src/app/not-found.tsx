import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="store-container">
      <h1>Page unavailable</h1>
      <p>The page may have moved or the link may have changed.</p>
      <Link className="store-button" href="/">
        Back to Veyora
      </Link>
    </main>
  );
}
