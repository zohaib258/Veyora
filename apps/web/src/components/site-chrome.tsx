'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { MarketCode } from '@veyora/types';
import type { ReactNode } from 'react';
import { useAuth } from '@/lib/auth-context';
import { MARKET_CURRENCIES } from '@/lib/services/storefront.service';
import { StoreProvider, useStore } from './storefront/store-provider';

const shopDepartments = [
  ['Men', 'men'],
  ['Women', 'women'],
  ['Kids', 'kids'],
  ['Accessories', 'accessories'],
] as const;

const customerIcons = {
  wishlist:
    'M20.8 8.6c0 4.3-8.8 9-8.8 9s-8.8-4.7-8.8-9a4.5 4.5 0 0 1 8.8-1.2 4.5 4.5 0 0 1 8.8 1.2Z',
  bag: 'M5 8h14l1 12H4L5 8Zm4 1V6a3 3 0 0 1 6 0v3',
  account: 'M15.4 7.2a3.4 3.4 0 1 1-6.8 0 3.4 3.4 0 0 1 6.8 0ZM5.5 20v-1.2a6.5 6.5 0 0 1 13 0V20',
};

function CustomerIcon({ name }: { name: keyof typeof customerIcons }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="18"
      height="18"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={customerIcons[name]} />
    </svg>
  );
}

function StoreChrome({ children }: { children: ReactNode }) {
  const { user, isAdminPreview } = useAuth();
  const { mock, market, setMarket, lines, preferences, ready } = useStore();
  const name = preferences.storeName;
  const count = lines.reduce((sum, line) => sum + line.quantity, 0);
  const account = user && !isAdminPreview;
  return (
    <>
      <div className="store-announcement" aria-hidden="true" />
      <header className="veyora-site-header">
        <Link href="/" className="store-wordmark">
          {name}
        </Link>
        <nav className="veyora-site-nav store-customer-nav" aria-label="Customer">
          <Link href="/wishlist" aria-label="Wishlist" title="Wishlist">
            <CustomerIcon name="wishlist" />
          </Link>
          <Link
            href="/cart"
            aria-label={count ? `Shopping bag, ${count} items` : 'Shopping bag'}
            title="Shopping bag"
          >
            <CustomerIcon name="bag" />
            {count > 0 && (
              <span className="store-bag-count" aria-hidden="true">
                {count}
              </span>
            )}
          </Link>
          <Link
            href={account ? '/account' : '/login'}
            aria-label={account ? 'Your account' : 'Sign in'}
            title={account ? 'Your account' : 'Sign in'}
          >
            <CustomerIcon name="account" />
          </Link>
          {mock && (
            <select
              aria-label="Shopping market"
              value={market}
              disabled={!ready}
              onChange={(event) => {
                const value = Object.values(MarketCode).find((code) => code === event.target.value);
                if (value) setMarket(value);
              }}
            >
              {Object.values(MarketCode).map((code) => (
                <option key={code} value={code}>
                  {code} · {MARKET_CURRENCIES[code]}
                </option>
              ))}
            </select>
          )}
        </nav>
        <nav className="veyora-site-nav store-department-nav" aria-label="Shop by department">
          {shopDepartments.map(([label, category]) => (
            <Link key={category} href={{ pathname: '/shop', query: { category } }}>
              {label}
            </Link>
          ))}
          <details className="store-season-menu">
            <summary>Lifestyle</summary>
            <div>
              <Link href="/shop?category=lifestyle&season=Winter">Winter</Link>
              <Link href="/shop?category=lifestyle&season=Summer">Summer</Link>
            </div>
          </details>
        </nav>
      </header>
      {children}
      <footer className="store-footer">
        <div className="store-footer-inner">
          <Link href="/" className="store-wordmark">
            {name}
          </Link>
          <nav aria-labelledby="footer-discover">
            <h2 id="footer-discover">Discover</h2>
            <Link href="/shop">Shop all</Link>
            <Link href="/about">About Veyora</Link>
            <Link href="/wishlist">Wishlist</Link>
          </nav>
          <nav aria-labelledby="footer-support">
            <h2 id="footer-support">Support</h2>
            <Link href="/contact">Contact</Link>
            <Link href="/faq">FAQs</Link>
            <Link href="/shipping-returns">Shipping &amp; returns</Link>
            <Link href="/privacy">Privacy</Link>
          </nav>
          <nav aria-labelledby="footer-access">
            <h2 id="footer-access">Account</h2>
            <Link href={user && !isAdminPreview ? '/account' : '/login'}>
              {user && !isAdminPreview ? 'Your account' : 'Customer sign-in'}
            </Link>
            <Link href="/orders">Your orders</Link>
          </nav>
        </div>
      </footer>
    </>
  );
}

export function SiteChrome({ children }: { children: ReactNode }) {
  const pathname = usePathname() ?? '/';
  if (pathname === '/admin' || pathname.startsWith('/admin/') || pathname.startsWith('/staff/')) {
    return <>{children}</>;
  }
  return (
    <StoreProvider>
      <StoreChrome>{children}</StoreChrome>
    </StoreProvider>
  );
}
