import Link from 'next/link';

const collections = [
  {
    season: 'Winter',
    title: 'Cold-weather layers',
    photo: '/images/campaigns/lifestyle-winter-edit.webp',
    alt: 'Model wearing the Veyora forest-green pile fleece in a winter courtyard',
  },
  {
    season: 'Summer',
    title: 'Light layers for warm days',
    photo: '/images/campaigns/lifestyle-summer-edit.webp',
    alt: 'Model wearing the Veyora ivory linen resort shirt in a sunny courtyard',
  },
] as const;

export default function LifestylePage() {
  return (
    <main className="store-container">
      <header className="store-lifestyle-heading">
        <h1>Lifestyle</h1>
        <p>Shop outfits by season.</p>
      </header>
      <div className="store-lifestyle-grid">
        {collections.map(({ season, title, photo, alt }) => (
          <article key={season}>
            <Link href={{ pathname: '/shop', query: { category: 'lifestyle', season } }}>
              <img src={photo} alt={alt} width={960} height={1200} />
              <div>
                <h2>{season}</h2>
                <p>{title}</p>
                <span className="store-button store-button-outline">
                  Shop {season.toLowerCase()}
                </span>
              </div>
            </Link>
          </article>
        ))}
      </div>
    </main>
  );
}
