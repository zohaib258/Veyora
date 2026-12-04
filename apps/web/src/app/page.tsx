'use client';

import Link from 'next/link';
import { useEffect } from 'react';
import { MediaImage } from '@/components/admin/media-image';
import { ProductGrid, StoreAvailability } from '@/components/storefront/catalogue';
import { CampaignSlider } from '@/components/storefront/campaign-slider';
import { useStore } from '@/components/storefront/store-provider';
import campaignContent from '@/content/homepage.json';
import { apiRequest } from '@/lib/api';
import { useAsyncData } from '@/lib/use-async-data';
import { catalogueAssetUrl } from '@/lib/services/catalogue.service';

function ConnectedHome() {
  const { campaigns, story, newArrivals } = campaignContent;
  const { market } = useStore();
  const items = useAsyncData(
    () =>
      apiRequest<{
        products: {
          id: string;
          slug: string;
          titleTranslations: { en: string };
          descriptionTranslations?: { en: string };
          collection?: string | null;
          brand: { name: string };
          images: { url: string; altText?: string }[];
          variants: { images: { url: string; altText?: string }[] }[];
        }[];
      }>('/storefront/products?' + new URLSearchParams({ market, limit: '8' }), { auth: false }),
    [market],
  );
  const refresh = items.reload;
  useEffect(() => {
    const update = () => {
      if (document.visibilityState === 'visible') refresh();
    };
    const interval = window.setInterval(update, 60000);
    window.addEventListener('focus', update);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', update);
    };
  }, [refresh]);
  const latest =
    items.data?.products.flatMap((product) => {
      const media =
        product.images[0] ?? product.variants.find((variant) => variant.images.length)?.images[0];
      const image = media && catalogueAssetUrl(media.url);
      if (!image) return [];
      return [
        {
          collection: product.collection || product.brand.name,
          title: product.titleTranslations.en,
          description: product.descriptionTranslations?.en ?? '',
          image,
          alt: media.altText || product.titleTranslations.en,
          action: 'View product',
          href: '/shop/' + encodeURIComponent(product.slug) + '?' + new URLSearchParams({ market }),
        },
      ];
    }) ?? [];
  const [firstCampaign, ...otherCampaigns] = latest.length ? latest : campaigns;
  return (
    <main>
      {firstCampaign && <CampaignSlider campaigns={[firstCampaign, ...otherCampaigns]} />}
      <section className="store-container">
        <h2>{newArrivals.title}</h2>
        {items.error ? (
          <p role="alert">
            {items.error} <button onClick={items.reload}>Retry</button>
          </p>
        ) : items.loading ? (
          <p>Loading arrivals…</p>
        ) : !items.data?.products.length ? (
          <p>The collection is being prepared.</p>
        ) : (
          <div className="store-product-grid">
            {items.data.products.map((p) => (
              <article className="store-product-card editorial-page-turn" key={p.id}>
                <Link href={'/shop/' + encodeURIComponent(p.slug)}>
                  <MediaImage
                    src={p.images[0]?.url ?? p.variants[0]?.images[0]?.url}
                    alt={p.titleTranslations.en}
                    className="store-product-image"
                  />
                  <h3>{p.titleTranslations.en}</h3>
                </Link>
              </article>
            ))}
          </div>
        )}
        <Link href="/shop">Shop the collection</Link>
      </section>
      <section className="store-container editorial-scroll">
        <h2>{story.title}</h2>
        <p>{story.description}</p>
        <Link href={story.href}>{story.action}</Link>
      </section>
    </main>
  );
}

export default function HomePage() {
  const { data, preferences, mock } = useStore();
  if (!mock) return <ConnectedHome />;
  const categories = data?.categories.filter((item) => !item.parentId) ?? [];
  const featured =
    data?.products.filter((item) => item.variants.some((variant) => variant.price)).slice(0, 4) ??
    [];
  return (
    <main>
      <section className="store-hero">
        <div className="store-hero-copy">
          <h1>Everyday style, thoughtfully chosen.</h1>
          <p>
            Discover clothing and accessories for men, women and kids at {preferences.storeName}.
          </p>
          <Link className="store-button" href="/shop">
            Shop the collection
          </Link>
        </div>
        <MediaImage
          className="store-hero-image"
          src="/images/catalogue/linen-shirt.jpg"
          alt="Veyora linen collection"
        />
      </section>
      <div className="store-container">
        <StoreAvailability>
          {categories.length > 0 && (
            <section>
              <h2>Shop by collection</h2>
              <div className="store-category-grid">
                {categories.map((category) => (
                  <Link
                    key={category.id}
                    href={'/shop?category=' + encodeURIComponent(category.slug)}
                  >
                    <MediaImage className="store-category-image" src={category.imageUrl} alt="" />
                    <h3>{category.nameTranslations.en}</h3>
                  </Link>
                ))}
              </div>
            </section>
          )}
          <section>
            <h2>Featured pieces</h2>
            {featured.length ? (
              <ProductGrid products={featured} />
            ) : (
              <p>No featured pieces are available for the selected market.</p>
            )}
          </section>
        </StoreAvailability>
        {mock && <p className="store-note">Development store. Checkout uses demo payments.</p>}
      </div>
    </main>
  );
}
