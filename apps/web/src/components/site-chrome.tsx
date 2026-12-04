'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { MarketCode } from '@veyora/types';
import type { ReactNode } from 'react';
import { useAuth } from '@/lib/auth-context';
import { isStaffUser } from '@/lib/permissions';
import { MARKET_CURRENCIES } from '@/lib/services/storefront.service';
import { StoreProvider, useStore } from './storefront/store-provider';

const shopDepartments = [
  ['Men', 'men'],
  ['Women', 'women'],
  ['Kids', 'kids'],
  ['Accessories', 'accessories'],
  ['Footwear', 'footwear'],
  ['Bags', 'bags'],
  ['Lifestyle', 'lifestyle'],
] as const;
const previewDepartments = new Set(['men', 'women', 'kids', 'accessories']);

function StoreChrome({ children }: { children: ReactNode }) {
  const { user, isAdminPreview } = useAuth();
  const { mock, market, setMarket, lines, preferences, ready } = useStore();
  const name = preferences.storeName;
  return (
    <>
      {preferences.announcementBar && (
        <div className="store-announcement">{preferences.announcementBar}</div>
      )}
      <header className="veyora-site-header">
        <Link href="/" className="store-wordmark">
          {name}
        </Link>
        <nav className="veyora-site-nav store-customer-nav" aria-label="Customer">
          <Link href="/wishlist">Wishlist</Link>
          <Link href="/cart">
            Bag{' '}
            {lines.length > 0 && '(' + lines.reduce((sum, line) => sum + line.quantity, 0) + ')'}
          </Link>
          <Link href={user && !isAdminPreview ? '/account' : '/login'}>
            {user && !isAdminPreview ? 'Account' : 'Sign in'}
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
          <Link href="/shop">Shop all</Link>
          {shopDepartments
            .filter(([, category]) => !mock || previewDepartments.has(category))
            .map(([label, category]) => (
              <Link key={category} href={{ pathname: '/shop', query: { category } }}>
                {label}
              </Link>
            ))}
        </nav>
      </header>
      {children}
      <footer className="store-footer">
        <Link href="/" className="store-wordmark">
          {name}
        </Link>
        <nav aria-label="Store information">
          <Link href="/about">About</Link>
          <Link href="/contact">Contact</Link>
          <Link href="/faq">FAQs</Link>
          <Link href="/shipping-returns">Shipping &amp; returns</Link>
          <Link href="/privacy">Privacy</Link>
          {(mock || isStaffUser(user)) && <Link href="/admin">Admin</Link>}
        </nav>
      </footer>
    </>
  );
}

export function SiteChrome({ children }: { children: ReactNode }) {
  const pathname = usePathname() ?? '/';
  if (pathname === '/admin' || pathname.startsWith('/admin/')) return <>{children}</>;
  return (
    <StoreProvider>
      <StoreChrome>{children}</StoreChrome>
    </StoreProvider>
  );
}
