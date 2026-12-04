import Link from 'next/link';
import { SizeChartPreview } from '@/components/size-chart-preview';
import { catalogueAssetUrl, type SizeChart } from '@/lib/services/catalogue.service';
import { BuyControls } from './live-bag';
import { MediaImage } from '@/components/admin/media-image';
import { apiRequest, ApiError } from '@/lib/api';
import { notFound } from 'next/navigation';
import { MarketCode } from '@veyora/types';
import { storeMoney } from '@/lib/services/storefront.service';
import { CatalogueDepartmentField } from './catalogue-department-field';
import { DepartmentClothingLinks } from './department-clothing-links';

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
  category: { slug: string; nameTranslations: { en: string } };
  season: string | null;
  collection: string | null;
  attributes: { name: string; value: string }[];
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
  for (const key of [
    'q',
    'category',
    'family',
    'size',
    'color',
    'season',
    'inStock',
    'occasion',
    'market',
    'page',
  ]) {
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
  const category = param(search, 'category');
  const title = category
    ? category.replaceAll('-', ' ').replace(/^./, (letter) => letter.toUpperCase())
    : 'Shop all';
  const season = param(search, 'season');
  const inStock = param(search, 'inStock');
  const clearQuery = new URLSearchParams({ market: result.market });
  if (category) clearQuery.set('category', category);
  if (season && inStock === 'true') {
    clearQuery.set('season', season);
    clearQuery.set('inStock', inStock);
  }
  return (
    <main className="store-container">
      <nav aria-label="Breadcrumb">
        <Link href="/">Home</Link> / Shop
      </nav>
      <div className="store-shop-heading">
        <h1>{season ? (category ? `${title} · ${season}` : season) : title}</h1>
        <details className="store-search-details">
          <summary aria-label="Search and filters" title="Search and filters">
            <svg
              viewBox="0 0 24 24"
              width="21"
              height="21"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.7"
              aria-hidden="true"
            >
              <circle cx="10.5" cy="10.5" r="6" />
              <path d="m15 15 5 5" strokeLinecap="round" />
            </svg>
          </summary>
          <form
            key={query.toString()}
            method="get"
            action="/shop"
            className="store-filters store-browse-filters"
          >
            {inStock === 'true' && <input type="hidden" name="inStock" value="true" />}
            <label>
              Search
              <input type="search" name="q" defaultValue={param(search, 'q')} />
            </label>
            <CatalogueDepartmentField
              category={category}
              categoryTitle={title}
              family={param(search, 'family')}
            />
            {(['size', 'color'] as const).map((key) => (
              <label key={key}>
                {{ size: 'Size', color: 'Colour' }[key]}
                <input name={key} defaultValue={param(search, key)} />
              </label>
            ))}
            <label>
              Season
              <select name="season" defaultValue={param(search, 'season')}>
                <option value="">All seasons</option>
                <option>Winter</option>
                <option>Summer</option>
              </select>
            </label>
            <label>
              Occasion
              <select name="occasion" defaultValue={param(search, 'occasion')}>
                <option value="">All occasions</option>
                <option>Formal</option>
                <option>Smart casual</option>
                <option>Casual</option>
              </select>
            </label>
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
            <div className="store-filter-actions">
              <button type="submit" className="store-button">
                Apply filters
              </button>
              <Link href={'/shop?' + clearQuery} className="store-button store-button-outline">
                Clear filters
              </Link>
            </div>
          </form>
        </details>
      </div>
      <DepartmentClothingLinks department={category} search={query} />
      {param(search, 'q') && (
        <p>
          Results for <strong>{param(search, 'q')}</strong>
        </p>
      )}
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
              <p>
                {p.brand.name} · {p.category.nameTranslations.en}
              </p>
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
  const sizeOrder = new Map(
    p.sizeChart?.dimensionsMatrix.rows.map(({ size }, index) => [size, index]),
  );
  const sizes = p.variants
    .filter((v) => v.colorName === selected.colorName)
    .sort(
      (a, b) =>
        (sizeOrder.get(a.sizeLabel) ?? Infinity) - (sizeOrder.get(b.sizeLabel) ?? Infinity) ||
        a.sizeLabel.localeCompare(b.sizeLabel, undefined, { numeric: true }),
    );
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
        <Link href={{ pathname: '/shop', query: { market, category: p.category.slug } }}>
          {p.category.nameTranslations.en}
        </Link>{' '}
        / {p.titleTranslations.en}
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
          <section
            className="store-product-information"
            aria-labelledby="product-information-title"
          >
            <h2 id="product-information-title">Product details</h2>
            <p>{p.descriptionTranslations.en}</p>
            {p.collection && <p>Collection · {p.collection}</p>}
            {p.season && <p>Season · {p.season}</p>}
            {p.attributes.some(({ name }) => name.toLowerCase() !== 'short description') && (
              <dl className="store-product-specifications">
                {p.attributes
                  .filter(({ name }) => name.toLowerCase() !== 'short description')
                  .map(({ name, value }) => (
                    <div key={name}>
                      <dt>{name}</dt>
                      <dd>{value}</dd>
                    </div>
                  ))}
              </dl>
            )}
            {p.fabricComposition && <p>Materials · {p.fabricComposition}</p>}
            {p.careInstructions && <p>Care · {p.careInstructions}</p>}
            {p.sizeChart && (
              <details>
                <summary>Size guide and measurements</summary>
                <SizeChartPreview chart={p.sizeChart} />
              </details>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}
