import type { ReactNode } from 'react';

export const metadata = {
  title: 'Veyora | Global Fashion E-Commerce',
  description:
    'Contemporary fashion for Men, Women, and Children across Pakistan and international markets.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" dir="ltr">
      <body style={{ fontFamily: 'system-ui, -apple-system, sans-serif', margin: 0, padding: 0 }}>
        {children}
      </body>
    </html>
  );
}
