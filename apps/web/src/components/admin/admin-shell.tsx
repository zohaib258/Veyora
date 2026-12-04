/**
 * AdminShell — responsive sidebar + top bar for every `/admin` route.
 * Uses CSS classes from globals.css for collapse and mobile drawer behaviour.
 */

'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useAuth } from '@/lib/auth-context';
import { getErrorMessage } from '@/lib/errors';
import { ADMIN_SETTINGS_EVENT } from '@/lib/admin-settings';
import { isMockMode } from '@/lib/mock-mode';
import { usePermissions } from '@/lib/permissions';
import { getAdminNotifications } from '@/lib/services/admin-notifications.service';
import { useAsyncData } from '@/lib/use-async-data';
import { AdminNav } from './admin-nav';
import { Badge, Button, colors } from './ui';
import { ToastProvider } from './toast';

const SEGMENT_LABELS: Record<string, string> = {
  admin: 'Admin',
  catalogue: 'Catalogue',
  categories: 'Categories',
  products: 'Products',
  brands: 'Brands',
  'size-charts': 'Size charts',
  pricing: 'Pricing',
  staff: 'Staff',
  invitations: 'Invitations',
  new: 'New',
};

function crumbLabel(segment: string): string {
  if (SEGMENT_LABELS[segment]) return SEGMENT_LABELS[segment];
  if (/^[0-9a-f-]{8,}$/i.test(segment)) return 'Detail';
  return segment
    .split('-')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

function Breadcrumbs({ pathname }: { pathname: string }) {
  const segments = pathname.split('/').filter(Boolean);
  const crumbs = segments.map((segment, index) => ({
    label: crumbLabel(segment),
    href: `/${segments.slice(0, index + 1).join('/')}`,
  }));
  return (
    <nav aria-label="Breadcrumb" style={{ fontSize: '0.8rem', color: colors.soft, minWidth: 0 }}>
      {crumbs.map((crumb, index) => {
        const last = index === crumbs.length - 1;
        const parent = index < crumbs.length - 1;
        return (
          <span
            key={crumb.href}
            className={parent && index < crumbs.length - 2 ? 'admin-breadcrumb-parent' : undefined}
          >
            {index > 0 && (
              <span style={{ margin: '0 0.35rem', color: colors.borderStrong }}>/</span>
            )}
            {last ? (
              <span aria-current="page" style={{ color: colors.body, fontWeight: 600 }}>
                {crumb.label}
              </span>
            ) : (
              <Link href={crumb.href} style={{ color: colors.soft, textDecoration: 'none' }}>
                {crumb.label}
              </Link>
            )}
          </span>
        );
      })}
    </nav>
  );
}

export function AdminShell({ children }: { children: ReactNode }) {
  const pathname = usePathname() ?? '/admin';
  const router = useRouter();
  const { user, logout, isAdminPreview } = useAuth();
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState('');
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const { permissions } = usePermissions();
  const [settingsRevision, setSettingsRevision] = useState(0);
  const permissionKey = [...permissions].sort().join(' ');
  const alerts = useAsyncData(
    () => (notificationsOpen ? getAdminNotifications(permissions) : Promise.resolve([])),
    [notificationsOpen, pathname, settingsRevision, permissionKey],
  );
  useEffect(() => {
    const refreshAlerts = () => setSettingsRevision((revision) => revision + 1);
    window.addEventListener(ADMIN_SETTINGS_EVENT, refreshAlerts);
    window.addEventListener('storage', refreshAlerts);
    return () => {
      window.removeEventListener(ADMIN_SETTINGS_EVENT, refreshAlerts);
      window.removeEventListener('storage', refreshAlerts);
    };
  }, []);
  const profileRef = useRef<HTMLDivElement>(null);
  const notificationsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setMobileOpen(false);
    setProfileOpen(false);
    setNotificationsOpen(false);
  }, [pathname]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMobileOpen(false);
        setProfileOpen(false);
        setNotificationsOpen(false);
      }
    };
    const onPointerDown = (event: MouseEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (profileRef.current && !profileRef.current.contains(target)) setProfileOpen(false);
      if (notificationsRef.current && !notificationsRef.current.contains(target)) {
        setNotificationsOpen(false);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onPointerDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onPointerDown);
    };
  }, []);

  const initials = user
    ? `${user.firstName.charAt(0)}${user.lastName.charAt(0)}`.toUpperCase()
    : '?';

  const onSignOut = async () => {
    setSigningOut(true);
    setSignOutError('');
    try {
      await logout();
      router.push(isAdminPreview ? '/admin' : '/login');
    } catch (error) {
      setSignOutError(getErrorMessage(error));
    } finally {
      setSigningOut(false);
    }
  };

  return (
    <ToastProvider>
      <div className="admin-shell" data-collapsed={collapsed ? 'true' : 'false'}>
        {mobileOpen && (
          <button
            type="button"
            className="admin-backdrop"
            aria-label="Close navigation"
            onClick={() => setMobileOpen(false)}
          />
        )}

        <aside
          id="admin-navigation"
          className="admin-sidebar"
          data-open={mobileOpen ? 'true' : 'false'}
        >
          <div className="admin-sidebar-header">
            <Link
              href="/admin"
              style={{ color: '#fff', textDecoration: 'none', minWidth: 0, flex: 1 }}
            >
              <span
                style={{
                  display: 'block',
                  fontWeight: 800,
                  letterSpacing: '0.12em',
                  fontSize: '0.95rem',
                }}
              >
                VEYORA
              </span>
              <span
                className="admin-sidebar-brand-text"
                style={{ fontSize: '0.68rem', color: '#a0aec0' }}
              >
                Operations console
              </span>
            </Link>
            <button
              type="button"
              className="admin-desktop-collapse"
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              onClick={() => setCollapsed((value) => !value)}
              style={{
                border: '1px solid rgba(255,255,255,0.18)',
                background: 'transparent',
                color: '#cbd5e0',
                borderRadius: '6px',
                width: '2rem',
                height: '2rem',
                cursor: 'pointer',
              }}
            >
              {collapsed ? '»' : '«'}
            </button>
          </div>

          <div className="admin-sidebar-scroll">
            <AdminNav collapsed={collapsed} onNavigate={() => setMobileOpen(false)} />
          </div>

          <div className="admin-sidebar-footer">
            <div
              style={{ display: 'flex', gap: '0.6rem', alignItems: 'center', padding: '0.25rem' }}
            >
              <div
                style={{
                  width: '34px',
                  height: '34px',
                  borderRadius: '50%',
                  background: '#2d3748',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '0.8rem',
                  fontWeight: 700,
                  flexShrink: 0,
                }}
              >
                {initials}
              </div>
              <div className="admin-sidebar-footer-text" style={{ minWidth: 0 }}>
                <div
                  style={{
                    fontSize: '0.8rem',
                    fontWeight: 600,
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                >
                  {user ? `${user.firstName} ${user.lastName}` : 'Staff member'}
                </div>
                <div
                  style={{
                    fontSize: '0.7rem',
                    color: '#a0aec0',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                >
                  {user?.email ?? ''}
                </div>
              </div>
            </div>
          </div>
        </aside>

        <div className="admin-main">
          <header className="admin-topbar">
            <button
              type="button"
              className="admin-mobile-toggle"
              aria-label="Open navigation"
              aria-controls="admin-navigation"
              aria-expanded={mobileOpen}
              onClick={() => setMobileOpen(true)}
              style={{
                border: `1px solid ${colors.borderStrong}`,
                background: '#fff',
                borderRadius: '6px',
                width: '2.25rem',
                height: '2.25rem',
                cursor: 'pointer',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              ☰
            </button>

            <div style={{ flex: 1, minWidth: 0 }}>
              <Breadcrumbs pathname={pathname} />
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', flexShrink: 0 }}>
              {isAdminPreview ? (
                <Badge tone="warning">Dev preview · not authenticated</Badge>
              ) : (
                isMockMode() && <Badge tone="info">Mock data mode</Badge>
              )}

              <div ref={notificationsRef} style={{ position: 'relative' }}>
                <Button
                  variant="secondary"
                  size="sm"
                  aria-expanded={notificationsOpen}
                  aria-controls="admin-notifications"
                  onClick={() => {
                    setNotificationsOpen((value) => !value);
                    setProfileOpen(false);
                  }}
                >
                  Alerts
                </Button>
                {notificationsOpen && (
                  <div id="admin-notifications" className="admin-menu" aria-label="Notifications">
                    <div className="admin-menu-header">
                      <strong style={{ fontSize: '0.85rem' }}>Notifications</strong>
                      <div
                        style={{ fontSize: '0.75rem', color: colors.soft, marginTop: '0.15rem' }}
                      >
                        Development alerts
                      </div>
                    </div>
                    {alerts.loading ? (
                      <div className="admin-menu-header" role="status">
                        Loading alerts?
                      </div>
                    ) : alerts.error ? (
                      <div className="admin-menu-header" role="alert">
                        {alerts.error}{' '}
                        <Button size="sm" onClick={alerts.reload}>
                          Retry
                        </Button>
                      </div>
                    ) : !alerts.data?.length ? (
                      <div className="admin-menu-header">No alerts.</div>
                    ) : (
                      alerts.data.map((item) => (
                        <Link
                          key={item.kind}
                          href={item.href}
                          className="admin-notification-item"
                          onClick={() => setNotificationsOpen(false)}
                        >
                          {item.title}
                        </Link>
                      ))
                    )}
                  </div>
                )}
              </div>

              <div ref={profileRef} style={{ position: 'relative' }}>
                <Button
                  variant="secondary"
                  size="sm"
                  aria-expanded={profileOpen}
                  aria-controls="admin-profile"
                  aria-label="Staff profile"
                  onClick={() => {
                    setProfileOpen((value) => !value);
                    setNotificationsOpen(false);
                  }}
                >
                  {initials}
                </Button>
                {profileOpen && (
                  <div id="admin-profile" className="admin-menu" aria-label="Profile menu">
                    <div className="admin-menu-header">
                      <div style={{ fontWeight: 700, fontSize: '0.88rem' }}>
                        {user ? `${user.firstName} ${user.lastName}` : 'Staff'}
                      </div>
                      <div style={{ fontSize: '0.78rem', color: colors.soft }}>{user?.email}</div>
                      {isAdminPreview && (
                        <div style={{ marginTop: '0.45rem' }}>
                          <Badge tone="warning">Development preview</Badge>
                        </div>
                      )}
                    </div>
                    {!isAdminPreview && (
                      <Link
                        href="/account"
                        className="admin-menu-item"
                        onClick={() => setProfileOpen(false)}
                      >
                        Account settings
                      </Link>
                    )}
                    {signOutError && (
                      <div className="admin-menu-header" role="alert">
                        {signOutError}
                      </div>
                    )}
                    <Link
                      href="/"
                      className="admin-menu-item"
                      onClick={() => setProfileOpen(false)}
                    >
                      View storefront
                    </Link>
                    <button
                      type="button"
                      className="admin-menu-item"
                      disabled={signingOut}
                      onClick={() => void onSignOut()}
                    >
                      {signingOut ? 'Signing out…' : isAdminPreview ? 'Exit preview' : 'Sign out'}
                    </button>
                  </div>
                )}
              </div>
            </div>
          </header>

          <main className="admin-content">{children}</main>
        </div>
      </div>
    </ToastProvider>
  );
}
