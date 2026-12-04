/**
 * Veyora Auth UI shell — shared layout and form primitives for the auth
 * pages, styled inline to match the existing storefront baseline pages.
 */

import Link from 'next/link';
import type { CSSProperties, ReactNode } from 'react';

export const fieldStyle: CSSProperties = {
  display: 'block',
  width: '100%',
  boxSizing: 'border-box',
  minHeight: '2.75rem',
  padding: '0.65rem 0.8rem',
  marginTop: '0.35rem',
  background: 'var(--store-control)',
  color: 'var(--store-ink)',
  border: '1px solid #9a8d82',
  borderRadius: '6px',
  fontSize: '1rem',
};

export const labelStyle: CSSProperties = {
  display: 'block',
  fontSize: '0.9rem',
  fontWeight: 600,
  color: 'var(--store-ink)',
};

export const buttonStyle: CSSProperties = {
  width: '100%',
  padding: '0.7rem 1rem',
  marginTop: '1rem',
  minHeight: '2.75rem',
  background: 'var(--store-ink)',
  color: 'var(--store-button-ink)',
  border: '1px solid var(--store-ink)',
  borderRadius: '6px',
  fontSize: '1rem',
  fontWeight: 600,
  cursor: 'pointer',
};

export const secondaryButtonStyle: CSSProperties = {
  ...buttonStyle,
  background: 'var(--store-control)',
  color: 'var(--store-ink)',
  border: '1px solid #9a8d82',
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
  portal = 'storefront',
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
  footer?: ReactNode;
  portal?: 'storefront' | 'staff' | 'account';
}) {
  return (
    <main className="veyora-auth-layout" data-portal={portal}>
      <div className="veyora-auth-art" aria-hidden="true" />
      <section className="veyora-auth-panel" aria-labelledby="veyora-auth-title">
        <Link href="/" className="veyora-auth-home">
          Back to Veyora
        </Link>
        <h1 id="veyora-auth-title">{title}</h1>
        {subtitle ? <p className="veyora-auth-subtitle">{subtitle}</p> : null}
        {children}
        {footer ? <div className="veyora-auth-footer">{footer}</div> : null}
      </section>
    </main>
  );
}
