import type { ReactNode } from 'react';
import { AuthProvider } from '@/lib/auth-context';
import { SiteChrome } from '@/components/site-chrome';
import { storeThemeScript } from '@/lib/store-theme';
import './globals.css';
import './storefront.css';

export const metadata = {
  title: 'Veyora | Global Fashion E-Commerce',
  description:
    'Contemporary fashion for Men, Women, and Children across Pakistan and international markets.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" dir="ltr" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: storeThemeScript }} />
      </head>
      <body>
        <a href="#main-content" className="veyora-skip-link">
          Skip to main content
        </a>
        <AuthProvider>
          <SiteChrome>
            <div id="main-content">{children}</div>
          </SiteChrome>
        </AuthProvider>
      </body>
    </html>
  );
}
