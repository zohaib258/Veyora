import Link from 'next/link';

export default function About() {
  return (
    <main className="store-container">
      <article className="store-prose">
        <h1>About Veyora</h1>
        <p>
          Veyora is a Pakistani fashion store bringing together apparel and accessories for men,
          women and children. Our collections cover everyday essentials and pieces for special
          occasions.
        </p>
        <p>
          Explore each product for its materials, fit, care instructions and available sizes. Choose
          your shopping market to see local availability and prices.
        </p>
        <Link className="store-button" href="/shop">
          Explore the collections
        </Link>
      </article>
    </main>
  );
}
