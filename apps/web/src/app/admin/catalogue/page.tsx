'use client';

import Link from 'next/link';
import { Card, PageHeader, colors } from '@/components/admin/ui';

const SECTIONS = [
  {
    title: 'Categories',
    description: 'Hierarchy, localized names, audience, ordering, and activation.',
    href: '/admin/catalogue/categories',
    icon: '🗂️',
  },
  {
    title: 'Products',
    description: 'Products, variants, media, attributes, and archive state.',
    href: '/admin/catalogue/products',
    icon: '📦',
  },
  {
    title: 'Brands',
    description: 'Brand identity, logos, slugs, and storefront availability.',
    href: '/admin/catalogue/brands',
    icon: '🏷️',
  },
  {
    title: 'Size charts',
    description: 'Reusable measurement matrices scoped to a category.',
    href: '/admin/catalogue/size-charts',
    icon: '📏',
  },
];

export default function CataloguePage() {
  return (
    <div>
      <PageHeader
        eyebrow="Fashion catalogue"
        title="Catalogue management"
        description="Manage the products customers browse. Catalogue reads use catalog:read; mutations use catalog:write; archive and deactivation use catalog:delete."
      />

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
          gap: '1rem',
        }}
      >
        {SECTIONS.map((section) => (
          <Link key={section.href} href={section.href} style={{ textDecoration: 'none' }}>
            <Card style={{ height: '100%' }}>
              <div style={{ fontSize: '1.4rem' }} aria-hidden="true">
                {section.icon}
              </div>
              <h2 style={{ margin: '0.6rem 0 0.3rem', fontSize: '1rem', color: colors.ink }}>
                {section.title}
              </h2>
              <p style={{ margin: 0, fontSize: '0.85rem', color: colors.muted, lineHeight: 1.55 }}>
                {section.description}
              </p>
              <div
                style={{
                  marginTop: '0.9rem',
                  fontSize: '0.82rem',
                  fontWeight: 700,
                  color: colors.accent,
                }}
              >
                Open →
              </div>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}
