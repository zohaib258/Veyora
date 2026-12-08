/**
 * AdminNav — permission-filtered sidebar for catalogue, pricing, and staff.
 * Visibility is UX-only; the API remains the authorization boundary.
 */

'use client';

import { AdminIcon, type AdminIconName } from './admin-icon';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Permission } from '@veyora/types';
import { usePermissions } from '@/lib/permissions';
import { isMockMode } from '@/lib/mock-mode';

interface NavChild {
  label: string;
  href: string;
  permission?: Permission;
}

interface NavItem {
  label: string;
  href: string;
  section: string;
  icon: AdminIconName;
  requiredAny: string[];
  children?: NavChild[];
}

const NAV_ITEMS: NavItem[] = [
  {
    label: 'Dashboard',
    href: '/admin',
    section: 'dashboard',
    icon: 'grid',
    requiredAny: [
      Permission.CATALOG_READ,
      Permission.CATALOG_WRITE,
      Permission.CATALOG_DELETE,
      Permission.INVENTORY_READ,
      Permission.ORDERS_READ,
      Permission.REPORTS_READ,
      Permission.USERS_MANAGE,
    ],
  },
  {
    label: 'Catalogue',
    href: '/admin/catalogue',
    section: 'catalogue',
    icon: 'box',
    requiredAny: [Permission.CATALOG_READ, Permission.CATALOG_WRITE],
    children: [
      { label: 'Overview', href: '/admin/catalogue' },
      { label: 'Categories', href: '/admin/catalogue/categories' },
      { label: 'Products', href: '/admin/catalogue/products' },
      { label: 'Brands', href: '/admin/catalogue/brands' },
      { label: 'Size charts', href: '/admin/catalogue/size-charts' },
    ],
  },
  {
    label: 'Pricing',
    href: '/admin/pricing',
    section: 'pricing',
    icon: 'tag',
    requiredAny: [Permission.CATALOG_READ, Permission.CATALOG_WRITE],
    children: [
      { label: 'Price lists', href: '/admin/pricing' },
      { label: 'New price list', href: '/admin/pricing/new', permission: Permission.CATALOG_WRITE },
    ],
  },
  {
    label: 'Staff',
    href: '/admin/staff',
    section: 'staff',
    icon: 'users',
    requiredAny: [Permission.USERS_MANAGE],
    children: [
      { label: 'Staff members', href: '/admin/staff' },
      { label: 'Invitations', href: '/admin/staff/invitations' },
      { label: 'Invite staff', href: '/admin/staff/invitations/new' },
    ],
  },
  {
    label: 'Settings',
    href: '/admin/settings',
    section: 'settings',
    icon: 'settings',
    requiredAny: [Permission.USERS_MANAGE, Permission.CATALOG_WRITE],
    children: [{ label: 'General', href: '/admin/settings' }],
  },
];

function sectionForPath(pathname: string): string {
  if (pathname === '/admin') return 'dashboard';
  if (pathname.startsWith('/admin/catalogue')) return 'catalogue';
  if (pathname.startsWith('/admin/pricing')) return 'pricing';
  if (pathname.startsWith('/admin/staff')) return 'staff';
  if (pathname.startsWith('/admin/settings')) return 'settings';
  return '';
}

function activeChildHref(pathname: string, children: NavChild[]): string | null {
  const matches = children
    .filter((child) => pathname === child.href || pathname.startsWith(`${child.href}/`))
    .sort((a, b) => b.href.length - a.href.length);
  return matches[0]?.href ?? null;
}

export function AdminNav({
  collapsed = false,
  onNavigate,
}: {
  collapsed?: boolean;
  onNavigate?: () => void;
}) {
  const pathname = usePathname() ?? '/admin';
  const activeSection = sectionForPath(pathname);
  const { can, canAny } = usePermissions();

  const visibleItems = NAV_ITEMS.filter(
    (item) => (item.section !== 'settings' || isMockMode()) && canAny(...item.requiredAny),
  ).map((item) => ({
    ...item,
    children: item.children?.filter((child) => !child.permission || can(child.permission)),
  }));

  return (
    <nav aria-label="Admin navigation">
      {visibleItems.length === 0 && (
        <p style={{ color: '#a0aec0', fontSize: '0.8rem', padding: '0.5rem 0.65rem' }}>
          No admin sections are available for your permissions.
        </p>
      )}
      <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
        {visibleItems.map((item) => {
          const isActive = activeSection === item.section;
          const currentChild = item.children ? activeChildHref(pathname, item.children) : null;
          return (
            <li key={item.section} style={{ marginBottom: '0.35rem' }}>
              <Link
                href={item.href}
                className="admin-nav-link"
                aria-label={item.label}
                aria-current={isActive && !item.children ? 'page' : undefined}
                title={collapsed ? item.label : undefined}
                onClick={onNavigate}
                style={
                  isActive
                    ? { background: 'rgba(255,255,255,0.12)', color: '#fff', fontWeight: 700 }
                    : undefined
                }
              >
                <span className="admin-nav-icon" aria-hidden>
                  <AdminIcon name={item.icon} />
                </span>
                <span className="admin-nav-label">{item.label}</span>
              </Link>
              {item.children && !collapsed && (
                <ul style={{ listStyle: 'none', margin: '0.15rem 0 0.45rem', padding: 0 }}>
                  {item.children.map((child) => {
                    const childActive = currentChild === child.href;
                    return (
                      <li key={child.href}>
                        <Link
                          href={child.href}
                          onClick={onNavigate}
                          style={{
                            display: 'block',
                            padding: '0.32rem 0.75rem 0.32rem 2.2rem',
                            textDecoration: 'none',
                            fontSize: '0.8rem',
                            color: childActive ? '#ffffff' : '#a0aec0',
                            borderRadius: '4px',
                            borderLeft: childActive ? '2px solid #63b3ed' : '2px solid transparent',
                            background: childActive ? 'rgba(255,255,255,0.06)' : 'transparent',
                          }}
                        >
                          {child.label}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </li>
          );
        })}
      </ul>

      <div
        style={{
          borderTop: '1px solid rgba(255,255,255,0.12)',
          marginTop: '1rem',
          paddingTop: '0.75rem',
        }}
      >
        <Link
          href="/"
          className="admin-nav-link"
          onClick={onNavigate}
          style={{ color: '#a0aec0', fontSize: '0.82rem' }}
        >
          <span className="admin-nav-icon" aria-hidden>
            ←
          </span>
          <span className="admin-nav-label">Back to store</span>
        </Link>
      </div>
    </nav>
  );
}
