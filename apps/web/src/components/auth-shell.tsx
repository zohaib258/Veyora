/**
 * Veyora Auth UI shell — shared layout and form primitives for the auth
 * pages, styled inline to match the existing storefront baseline pages.
 */

import type { CSSProperties, ReactNode } from 'react';

export const fieldStyle: CSSProperties = {
  display: 'block',
  width: '100%',
  boxSizing: 'border-box',
  padding: '0.65rem 0.8rem',
  marginTop: '0.35rem',
  border: '1px solid #cbd5e0',
  borderRadius: '6px',
  fontSize: '1rem',
};

export const labelStyle: CSSProperties = {
  display: 'block',
  fontSize: '0.9rem',
  fontWeight: 600,
  color: '#2d3748',
};

export const buttonStyle: CSSProperties = {
  width: '100%',
  padding: '0.7rem 1rem',
  marginTop: '1rem',
  background: '#1a202c',
  color: '#fff',
  border: 'none',
  borderRadius: '6px',
  fontSize: '1rem',
  fontWeight: 600,
  cursor: 'pointer',
};

export const secondaryButtonStyle: CSSProperties = {
  ...buttonStyle,
  background: '#fff',
  color: '#1a202c',
  border: '1px solid #cbd5e0',
  marginTop: '0.5rem',
};

export const errorStyle: CSSProperties = {
  marginTop: '1rem',
  padding: '0.75rem 1rem',
  background: '#fff5f5',
  border: '1px solid #feb2b2',
  borderRadius: '6px',
  color: '#c53030',
  fontSize: '0.9rem',
};

export const successStyle: CSSProperties = {
  ...errorStyle,
  background: '#f0fff4',
  border: '1px solid #9ae6b4',
  color: '#276749',
};

export function AuthShell({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <main style={{ padding: '3rem 1.5rem', maxWidth: '560px', margin: '0 auto' }}>
      <p style={{ margin: '0 0 2rem' }}>
        <a href="/" style={{ color: '#1a202c', textDecoration: 'none', fontWeight: 700 }}>
          ← VEYORA
        </a>
      </p>
      <section
        style={{
          border: '1px solid #e2e8f0',
          borderRadius: '10px',
          padding: '2rem',
          background: '#fff',
        }}
      >
        <h1 style={{ marginTop: 0, fontSize: '1.6rem', letterSpacing: '-0.01em' }}>{title}</h1>
        {subtitle ? (
          <p style={{ color: '#4a5568', marginTop: '-0.25rem', lineHeight: 1.5 }}>{subtitle}</p>
        ) : null}
        {children}
      </section>
      {footer ? (
        <p style={{ marginTop: '1.5rem', color: '#4a5568', fontSize: '0.95rem' }}>{footer}</p>
      ) : null}
    </main>
  );
}
