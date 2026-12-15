'use client';

import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import { MediaImage } from '@/components/admin/media-image';
import { SizeChartPreview } from '@/components/size-chart-preview';
import { categoryDescendantIds } from '@/lib/catalogue-utils';
import {
  lowestPrice,
  getStoreSizeChart,
  storeMoney,
  type StoreProduct,
} from '@/lib/services/storefront.service';
import { useAsyncData } from '@/lib/use-async-data';
import { useStore } from './store-provider';

export function StoreAvailability({ children }: { children: ReactNode }) {
  const { mock, loading, error, data, reload } = useStore();
  if (!mock) return <p role="status">Shopping will be available when the store is connected.</p>;
  if (error)
    return (
      <div role="alert">
        <p>{error}</p>
        <button onClick={reload}>Retry</button>
      </div>
    );
  if (loading || !data) return <p role="status">Loading the collection…</p>;
  return <>{children}</>;
}

export function ProductGrid({ products }: { products: StoreProduct[] }) {
  const { market, wishlist, toggleWishlist } = useStore();
  return (
    <div className="store-product-grid">
      {products.map((product) => {
        const price = lowestPrice(product);
        const image = product.images.find((image) => image.isPrimary) ?? product.images[0];
        const saved = wishlist.includes(product.id);
        return (
          <article className="store-product-card" key={product.id}>
            <Link href={'/shop/' + product.slug}>
              <MediaImage
                src={image?.url}
                alt={image?.altText ?? product.titleTranslations.en}
                className="store-product-image"
              />
              <h3>{product.titleTranslations.en}</h3>
            </Link>
            <div className="store-card-meta">
              <span>
                {price
                  ? 'From ' + storeMoney(price.amountMinorUnits, market)
                  : 'Unavailable in this market'}
              </span>
              <button
                className="store-text-button"
                aria-pressed={saved}
                aria-label={
                  (saved ? 'Remove ' : 'Save ') +
                  product.titleTranslations.en +
                  (saved ? ' from wishlist' : ' to wishlist')
                }
                onClick={() => toggleWishlist(product.id)}
              >
                {saved ? 'Saved' : 'Save'}
              </button>
            </div>
          </article>
        );
      })}
    </div>
  );
}

export function Collection({
  initialCategory = '',
  initialSearch = '',
  savedOnly = false,
}: {
  initialCategory?: string;
  initialSearch?: string;
  savedOnly?: boolean;
}) {
  const { data, wishlist } = useStore();
  const [category, setCategory] = useState(initialCategory);
  const [search, setSearch] = useState(initialSearch);
  const [brand, setBrand] = useState('');
  const [sort, setSort] = useState('recent');
  const [onlyAvailable, setOnlyAvailable] = useState(false);
  const categories = data?.categories ?? [];
  const selected = categories.find((item) => item.slug === category);
  const descendants = selected ? categoryDescendantIds(categories, selected.id) : new Set<string>();
  if (selected) descendants.add(selected.id);
  const products = data?.products ?? [];
  const brands = new Map(
    products.flatMap((item) => (item.brand ? [[item.brand.id, item.brand.name] as const] : [])),
  );
  const query = search.trim().toLowerCase();
  const matching = products
    .filter(
      (item) =>
        (!savedOnly || wishlist.includes(item.id)) &&
        (!selected || descendants.has(item.categoryId)) &&
        (!brand || item.brandId === brand) &&
        (!onlyAvailable ||
          item.variants.some((variant) => variant.price && variant.stockOnHand > 0)) &&
        [
          item.titleTranslations.en,
          item.titleTranslations.ur,
          item.brand?.name,
          item.category?.nameTranslations.en,
          ...item.variants.map((variant) => variant.sku),
        ].some((value) => value?.toLowerCase().includes(query)),
    )
    .sort((a, b) => {
      if (sort === 'name') return a.titleTranslations.en.localeCompare(b.titleTranslations.en);
      if (sort === 'recent') return Date.parse(b.createdAt) - Date.parse(a.createdAt);
      const left = lowestPrice(a);
      const right = lowestPrice(b);
      if (!left || !right) return left ? -1 : right ? 1 : 0;
      const difference = BigInt(left.amountMinorUnits) - BigInt(right.amountMinorUnits);
      const order = difference === 0n ? 0 : difference > 0n ? 1 : -1;
      return sort === 'price-asc' ? order : -order;
    });

  return (
    <main className="store-container">
      <h1>
        {savedOnly ? 'Your wishlist' : (selected?.nameTranslations.en ?? 'Shop the collection')}
      </h1>
      {savedOnly && <p>Saved pieces in this browser tab.</p>}
      <StoreAvailability>
        {!savedOnly && (
          <div className="store-filters">
            <label>
              Search
              <input
                type="search"
                value={search}
                placeholder="Try linen or oxford"
                onChange={(event) => setSearch(event.target.value)}
              />
            </label>
            <label>
              Category
              <select value={category} onChange={(event) => setCategory(event.target.value)}>
                <option value="">All categories</option>
                {categories.map((item) => (
                  <option key={item.id} value={item.slug}>
                    {item.nameTranslations.en}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Brand
              <select value={brand} onChange={(event) => setBrand(event.target.value)}>
                <option value="">All brands</option>
                {[...brands].map(([id, name]) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Sort by
              <select value={sort} onChange={(event) => setSort(event.target.value)}>
                <option value="recent">Newest</option>
                <option value="price-asc">Price low to high</option>
                <option value="price-desc">Price high to low</option>
                <option value="name">Name</option>
              </select>
            </label>
            <label className="store-check">
              <input
                type="checkbox"
                checked={onlyAvailable}
                onChange={(event) => setOnlyAvailable(event.target.checked)}
              />{' '}
              In stock
            </label>
          </div>
        )}
        {matching.length ? (
          <ProductGrid products={matching} />
        ) : (
          <p>
            {savedOnly ? 'Your wishlist is empty.' : 'No products match these filters.'}{' '}
            {savedOnly && <Link href="/shop">Browse the collection</Link>}
          </p>
        )}
      </StoreAvailability>
    </main>
  );
}

function ProductDetails({ product }: { product: StoreProduct }) {
  const { data, market, wishlist, toggleWishlist, lines, changeQuantity } = useStore();
  const [selected, setSelected] = useState('');
  const [imageId, setImageId] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [notice, setNotice] = useState('');
  const [chartOpen, setChartOpen] = useState(false);
  const chart = useAsyncData(
    () => (chartOpen ? getStoreSizeChart(product, data?.categories ?? []) : Promise.resolve(null)),
    [chartOpen, product.id],
  );
  const variant =
    product.variants.find((item) => item.id === selected) ??
    product.variants.find((item) => item.price && item.stockOnHand > 0) ??
    product.variants[0];
  const images = product.images.filter(
    (image) => !image.variantId || image.variantId === variant?.id,
  );
  const image =
    images.find((item) => item.id === imageId) ??
    images.find((item) => item.variantId === variant?.id) ??
    images.find((item) => item.isPrimary) ??
    images[0];
  const price = variant?.price;
  const saved = wishlist.includes(product.id);
  const remaining = variant
    ? Math.max(
        0,
        variant.stockOnHand - (lines.find((line) => line.variantId === variant.id)?.quantity ?? 0),
      )
    : 0;

  return (
    <div className="store-product-detail">
      <div>
        <MediaImage
          src={image?.url}
          alt={image?.altText ?? product.titleTranslations.en}
          className="store-detail-image"
        />
        {images.length > 1 && (
          <div className="store-thumbnails">
            {images.map((item, index) => (
              <button
                type="button"
                key={item.id}
                aria-pressed={item.id === image?.id}
                onClick={() => setImageId(item.id)}
              >
                Image {index + 1}
              </button>
            ))}
          </div>
        )}
      </div>
      <div>
        <p>{product.brand?.name}</p>
        <h1>{product.titleTranslations.en}</h1>
        <p className="store-price">
          {price ? storeMoney(price.amountMinorUnits, market) : 'Pricing unavailable'}{' '}
          {price?.compareAtAmountMinorUnits &&
            BigInt(price.compareAtAmountMinorUnits) > BigInt(price.amountMinorUnits) && (
              <del>{storeMoney(price.compareAtAmountMinorUnits, market)}</del>
            )}
        </p>
        <p>{product.descriptionTranslations.en}</p>
        {variant && (
          <label>
            Size and colour
            <select
              value={variant.id}
              onChange={(event) => {
                setSelected(event.target.value);
                setQuantity(1);
                setNotice('');
              }}
            >
              {product.variants.map((item) => (
                <option value={item.id} key={item.id}>
                  {item.sizeLabel} / {item.colorName}
                  {item.stockOnHand === 0 ? ' · Out of stock' : !item.price ? ' · Unavailable' : ''}
                </option>
              ))}
            </select>
          </label>
        )}
        <p role="status">
          {!variant || variant.stockOnHand === 0
            ? 'Out of stock'
            : !price
              ? 'Unavailable in this market'
              : remaining === 0
                ? 'All available stock is in your bag'
                : 'In stock'}
        </p>
        {price && remaining > 0 && (
          <form
            className="store-actions"
            onSubmit={(event) => {
              event.preventDefault();
              if (!variant) return;
              const current = lines.find((line) => line.variantId === variant.id)?.quantity ?? 0;
              setNotice(
                changeQuantity(variant.id, current + quantity)
                  ? 'Added to your bag.'
                  : 'Choose a quantity within the available stock.',
              );
            }}
          >
            <label>
              Quantity
              <input
                type="number"
                min={1}
                max={remaining}
                required
                value={quantity || ''}
                onChange={(event) => setQuantity(event.target.valueAsNumber)}
              />
            </label>
            <button>Add to bag</button>
          </form>
        )}
        <p role="status">
          {notice} {notice === 'Added to your bag.' && <Link href="/cart">View bag</Link>}
        </p>
        <button
          type="button"
          className="store-text-button"
          aria-pressed={saved}
          onClick={() => toggleWishlist(product.id)}
        >
          {saved ? 'Remove from wishlist' : 'Save to wishlist'}
        </button>
        <details onToggle={(event) => setChartOpen(event.currentTarget.open)}>
          <summary>Size guide</summary>
          {chartOpen &&
            (chart.loading ? (
              <p role="status">Loading size guide…</p>
            ) : chart.error ? (
              <p role="alert">
                {chart.error} <button onClick={chart.reload}>Retry</button>
              </p>
            ) : chart.data ? (
              <SizeChartPreview chart={chart.data} />
            ) : (
              <p>No size chart is available for this item.</p>
            ))}
        </details>
        {(product.fabricComposition ||
          product.fitType ||
          product.careInstructions ||
          product.attributes.length > 0) && (
          <details>
            <summary>Fabric, fit and care</summary>
            <dl>
              {product.fabricComposition && (
                <>
                  <dt>Fabric</dt>
                  <dd>{product.fabricComposition}</dd>
                </>
              )}
              {product.fitType && (
                <>
                  <dt>Fit</dt>
                  <dd>{product.fitType}</dd>
                </>
              )}
              {product.careInstructions && (
                <>
                  <dt>Care</dt>
                  <dd>{product.careInstructions}</dd>
                </>
              )}
              {product.attributes.map((item) => (
                <div key={item.id ?? item.name}>
                  <dt>{item.name}</dt>
                  <dd>{item.value}</dd>
                </div>
              ))}
            </dl>
          </details>
        )}
      </div>
    </div>
  );
}

export function ProductPage({ slug }: { slug: string }) {
  const { data, market } = useStore();
  const product = data?.products.find((item) => item.slug === slug);
  return (
    <main className="store-container">
      <p>
        <Link href="/shop">Shop all</Link>
      </p>
      <StoreAvailability>
        {product ? (
          <ProductDetails key={product.id + market} product={product} />
        ) : (
          <>
            <h1>Product unavailable</h1>
            <p>Browse the current collection for available pieces.</p>
          </>
        )}
      </StoreAvailability>
    </main>
  );
}
