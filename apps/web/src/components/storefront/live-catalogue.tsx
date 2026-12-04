import Link from 'next/link';
import { SizeChartPreview } from '@/components/size-chart-preview';
import { catalogueAssetUrl, type SizeChart } from '@/lib/services/catalogue.service';
import { BuyControls } from './live-bag';
import { MediaImage } from '@/components/admin/media-image';
import { apiRequest, ApiError } from '@/lib/api';
import { notFound } from 'next/navigation';
import { MarketCode } from '@veyora/types';
import { storeMoney } from '@/lib/services/storefront.service';

interface Media {
  sortOrder: number;
  url: string;
  altText: string | null;
}
interface Variant {
  id: string;
  sku: string;
  colorName: string;
  colorHex: string | null;
  sizeLabel: string;
  inStock: boolean;
  amountMinorUnits: string;
  compareAtAmountMinorUnits: string | null;
  images: Media[];
}
interface Product {
  id: string;
  slug: string;
  titleTranslations: { en: string };
  descriptionTranslations: { en: string };
  sizeChart: Pick<SizeChart, 'audience' | 'dimensionsMatrix'> | null;
  brand: { name: string };
  fabricComposition: string | null;
  careInstructions: string | null;
  images: Media[];
  variants: Variant[];
}
export type Search = Record<string, string | string[] | undefined>;
function param(search: Search, key: string) {
  const value = search[key];
  return typeof value === 'string' ? value : '';
}
function queryString(search: Search) {
  const query = new URLSearchParams();
  for (const key of ['q', 'category', 'size', 'color', 'market', 'page']) {
    const value = param(search, key);
    if (value) query.set(key, value);
  }
  return query;
}
const options = { auth: false } as const;

export async function LiveCollection({ search }: { search: Search }) {
  const query = queryString(search);
  const [result, markets] = await Promise.all([
    apiRequest<{
      products: Product[];
      total: number;
      market: MarketCode;
      limit: number;
      page: number;
    }>('/storefront/products?' + query, options),
    apiRequest<{ code: string; name: string; defaultCurrency: { code: string } }[]>(
      '/storefront/markets',
      options,
    ),
  ]);
  function pageLink(page: number) {
    const next = new URLSearchParams(query);
    next.set('page', String(page));
    return '/shop?' + next;
  }
  return (
    <main className="store-container">
      <nav aria-label="Breadcrumb">
        <Link href="/">Home</Link> / Shop
      </nav>
      <h1>{param(search, 'category') || 'Shop all'}</h1>
      <form method="get" action="/shop" className="store-filters">
        {(['q', 'category', 'size', 'color'] as const).map((key) => (
          <label key={key}>
            {{ q: 'Search', category: 'Category', size: 'Size', color: 'Colour' }[key]}
            <input name={key} defaultValue={param(search, key)} />
          </label>
        ))}
        <label>
          Shopping market
          <select name="market" defaultValue={result.market}>
            {markets.map((m) => (
              <option value={m.code} key={m.code}>
                {m.name} · {m.defaultCurrency.code}
              </option>
            ))}
          </select>
        </label>
        <button type="submit">Apply filters</button>
        <Link href="/shop">Clear filters</Link>
      </form>
      <p>
        {result.total} {result.total === 1 ? 'product' : 'products'}
      </p>
      {!result.products.length && <p>No products match this selection.</p>}
      <div className="store-product-grid">
        {result.products.map((p) => {
          const first = p.variants.find((variant) => variant.images.length);
          const media = p.images[0] ?? first?.images[0];
          const price = p.variants.reduce<string | undefined>(
            (min, v) =>
              min === undefined || BigInt(v.amountMinorUnits) < BigInt(min)
                ? v.amountMinorUnits
                : min,
            undefined,
          );
          return (
            <article key={p.id} className="store-product-card">
              <Link href={'/shop/' + encodeURIComponent(p.slug) + '?market=' + result.market}>
                <MediaImage
                  src={media?.url}
                  alt={media?.altText ?? p.titleTranslations.en}
                  className="store-product-image"
                />
                <h2>{p.titleTranslations.en}</h2>
              </Link>
              {price !== undefined && <p>From {storeMoney(price, result.market)}</p>}
            </article>
          );
        })}
      </div>
      <nav aria-label="Catalogue pages">
        {result.page > 1 && <Link href={pageLink(result.page - 1)}>Previous page</Link>}{' '}
        {result.page * result.limit < result.total && (
          <Link href={pageLink(result.page + 1)}>Next page</Link>
        )}
      </nav>
    </main>
  );
}

export async function LiveProduct({ slug, search }: { slug: string; search: Search }) {
  const market = param(search, 'market') || 'PK';
  let result;
  try {
    result = await apiRequest<{ product: Product; market: MarketCode }>(
      '/storefront/products/' + encodeURIComponent(slug) + '?market=' + encodeURIComponent(market),
      options,
    );
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) notFound();
    throw error;
  }
  const p = result.product;
  const selected =
    p.variants.find((v) => v.sku === param(search, 'sku')) ??
    p.variants.find((v) => v.inStock) ??
    p.variants[0];
  if (!selected) notFound();
  const colours = [...new Set(p.variants.map((v) => v.colorName))];
  const sizes = p.variants.filter((v) => v.colorName === selected.colorName);
  const galleryByUrl = new Map<string, Media>();
  for (const image of sizes
    .flatMap((variant) => variant.images)
    .sort((a, b) => a.sortOrder - b.sortOrder || a.url.localeCompare(b.url))) {
    if (!galleryByUrl.has(image.url)) galleryByUrl.set(image.url, image);
  }
  const gallery = [...galleryByUrl.values()];
  const media = gallery.length ? gallery : colours.length === 1 ? p.images : [];
  const variantLink = (v: Variant) => '?' + new URLSearchParams({ market, sku: v.sku });
  return (
    <main className="store-container">
      <nav aria-label="Breadcrumb">
        <Link href={'/shop?market=' + encodeURIComponent(market)}>Shop</Link> /{' '}
        {p.titleTranslations.en}
      </nav>
      <div className="live-product-layout">
        <section className="live-product-gallery" aria-label={selected.colorName + ' gallery'}>
          {media.map((m) => (
            <a key={m.url} href={catalogueAssetUrl(m.url)}>
              <MediaImage
                src={m.url}
                alt={m.altText ?? p.titleTranslations.en + ' in ' + selected.colorName}
                className="store-product-image"
              />
            </a>
          ))}
          {!media.length && <p>Photography for {selected.colorName} is unavailable.</p>}
        </section>
        <div className="live-product-details">
          <p>{p.brand.name}</p>
          <h1>{p.titleTranslations.en}</h1>
          <p>
            {storeMoney(selected.amountMinorUnits, result.market)}{' '}
            {selected.compareAtAmountMinorUnits && (
              <del>{storeMoney(selected.compareAtAmountMinorUnits, result.market)}</del>
            )}
          </p>
          <nav className="product-options" aria-label="Colours">
            {colours.map((c) => {
              const group = p.variants.filter((v) => v.colorName === c);
              const v =
                group.find((v) => v.sizeLabel === selected.sizeLabel && v.inStock) ??
                group.find((v) => v.inStock) ??
                group[0]!;
              return (
                <Link
                  key={c}
                  href={variantLink(v)}
                  aria-current={c === selected.colorName ? 'true' : undefined}
                >
                  <span
                    className="colour-swatch"
                    style={{ backgroundColor: v.colorHex ?? undefined }}
                  />
                  {c}{' '}
                </Link>
              );
            })}
          </nav>
          <nav className="product-options" aria-label="Sizes">
            {sizes.map((v) => (
              <Link
                key={v.id}
                aria-current={v.id === selected.id ? 'true' : undefined}
                href={variantLink(v)}
              >
                {v.sizeLabel}
                {!v.inStock ? ' (sold out)' : ''}{' '}
              </Link>
            ))}
          </nav>
          <p>
            {selected.inStock ? 'In stock' : 'Sold out'} · SKU {selected.sku}
          </p>
          <BuyControls
            key={selected.id}
            id={p.id}
            variantId={selected.id}
            market={result.market}
            available={selected.inStock}
          />
          <p>{p.descriptionTranslations.en}</p>
          {p.fabricComposition && <p>Materials · {p.fabricComposition}</p>}
          {p.careInstructions && <p>Care · {p.careInstructions}</p>}
          {p.sizeChart && (
            <details>
              <summary>Size guide and measurements</summary>
              <SizeChartPreview chart={p.sizeChart} />
            </details>
          )}
        </div>
      </div>
    </main>
  );
}
