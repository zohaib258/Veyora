import type { ReactNode } from 'react';
import { AuthProvider } from '@/lib/auth-context';

export const metadata = {
  title: 'Veyora | Global Fashion E-Commerce',
  description:
    'Contemporary fashion for Men, Women, and Children across Pakistan and international markets.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" dir="ltr">
      <body style={{ fontFamily: 'system-ui, -apple-system, sans-serif', margin: 0, padding: 0 }}>
        <header
          style={{
            borderBottom: '1px solid #eaeaea',
            padding: '1rem 2rem',
            display: 'flex',
            alignItems: 'center',
            gap: '1.5rem',
          }}
        >
          <a
            href="/"
            style={{
              fontWeight: 700,
              letterSpacing: '0.04em',
              color: '#1a202c',
              textDecoration: 'none',
            }}
          >
            VEYORA
          </a>
          <nav style={{ marginLeft: 'auto', display: 'flex', gap: '1.25rem', fontSize: '0.95rem' }}>
            <a href="/account" style={{ color: '#2d3748' }}>
              Account
            </a>
            <a href="/login" style={{ color: '#2d3748' }}>
              Sign in
            </a>
            <a href="/register" style={{ color: '#2d3748' }}>
              Register
            </a>
          </nav>
        </header>
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
