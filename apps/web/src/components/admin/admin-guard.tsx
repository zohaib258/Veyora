/**
 * AdminGuard — client-side UX gate for the admin surface.
 *
 * This is not a security boundary: the API enforces `catalog:*` / `users:manage`
 * and the mandatory staff MFA gate on every request. The guard prevents staff
 * without an eligible session from wandering into admin screens and points
 * them at the correct remediation.
 *
 * In local development only, a clearly labelled admin preview can activate a
 * mock SUPER_ADMIN identity without issuing tokens or cookies.
 */

'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import { Permission } from '@veyora/types';
import { useAuth } from '@/lib/auth-context';
import { isAdminPreviewAllowed } from '@/lib/admin-preview';
import { usePermissions } from '@/lib/permissions';
import { Button, Card, LoadingState, colors } from './ui';

const NON_STAFF_ROLES = new Set(['CUSTOMER', 'GUEST']);

export function AdminGuard({ children }: { children: ReactNode }) {
  const { user, status, isAdminPreview, enterAdminPreview } = useAuth();
  const { canAny } = usePermissions();
  const previewAllowed = isAdminPreviewAllowed();

  if (status === 'loading') {
    return (
      <div style={{ padding: '4rem 1rem' }}>
        <LoadingState label="Checking your staff session…" />
      </div>
    );
  }

  if (status === 'anonymous' || !user) {
    return (
      <div style={{ maxWidth: '560px', margin: '4rem auto', padding: '0 1rem' }}>
        <Card padding="2rem">
          <h1 style={{ marginTop: 0, fontSize: '1.35rem', color: colors.ink }}>
            Staff sign-in required
          </h1>
          <p style={{ color: colors.muted, fontSize: '0.92rem', lineHeight: 1.6 }}>
            The admin area uses the existing Veyora authentication flow. Sign in with a staff
            account that has catalogue or user-management permissions.
          </p>
          <div style={{ display: 'flex', gap: '0.5rem', marginTop: '1.25rem', flexWrap: 'wrap' }}>
            <Link
              href="/login"
              style={{
                display: 'inline-block',
                padding: '0.6rem 1rem',
                background: colors.ink,
                color: '#fff',
                borderRadius: '6px',
                textDecoration: 'none',
                fontWeight: 600,
                fontSize: '0.9rem',
              }}
            >
              Go to sign in
            </Link>
            <Link
              href="/"
              style={{
                display: 'inline-block',
                padding: '0.6rem 1rem',
                border: `1px solid ${colors.borderStrong}`,
                color: colors.ink,
                borderRadius: '6px',
                textDecoration: 'none',
                fontWeight: 600,
                fontSize: '0.9rem',
              }}
            >
              Back to store
            </Link>
          </div>

          {previewAllowed && (
            <div
              style={{
                marginTop: '1.5rem',
                paddingTop: '1.25rem',
                borderTop: `1px solid ${colors.border}`,
              }}
            >
              <p style={{ margin: 0, fontSize: '0.85rem', color: colors.muted, lineHeight: 1.55 }}>
                Local development only: open a mock admin session to exercise Stage 4 pages. This
                does not create tokens, cookies, or elevate real customer accounts.
              </p>
              <Button
                variant="secondary"
                style={{ marginTop: '0.85rem' }}
                onClick={() => enterAdminPreview()}
              >
                Enter development admin preview
              </Button>
            </div>
          )}
        </Card>
      </div>
    );
  }

  if (isAdminPreview) {
    return <>{children}</>;
  }

  const staffRoles = user.roles.filter((role) => !NON_STAFF_ROLES.has(role));

  if (staffRoles.length === 0) {
    return (
      <div style={{ maxWidth: '560px', margin: '4rem auto', padding: '0 1rem' }}>
        <Card padding="2rem">
          <h1 style={{ marginTop: 0, fontSize: '1.35rem', color: colors.ink }}>
            Admin access is restricted
          </h1>
          <p style={{ color: colors.muted, fontSize: '0.92rem', lineHeight: 1.6 }}>
            Your account does not hold a staff role. Ask a super administrator to grant an
            allowlisted staff role before using the admin area.
          </p>
          {previewAllowed && (
            <Button
              variant="secondary"
              style={{ marginTop: '1rem' }}
              onClick={() => enterAdminPreview()}
            >
              Enter development admin preview
            </Button>
          )}
          <Button
            variant="ghost"
            onClick={() => window.history.back()}
            style={{ marginTop: '0.75rem', display: 'block' }}
          >
            Go back
          </Button>
        </Card>
      </div>
    );
  }

  if (user.mfaEnabled && !user.sessionMfaVerified) {
    return (
      <Card>
        <h1>Sign in with MFA</h1>
        <p>Your current session needs a verified authenticator code to access staff features.</p>
        <Link href="/account">Open account to sign out and sign in again</Link>
      </Card>
    );
  }

  if (!user.mfaEnabled) {
    return (
      <div style={{ maxWidth: '560px', margin: '4rem auto', padding: '0 1rem' }}>
        <Card padding="2rem">
          <h1 style={{ marginTop: 0, fontSize: '1.35rem', color: colors.ink }}>
            Multi-factor authentication required
          </h1>
          <p style={{ color: colors.muted, fontSize: '0.92rem', lineHeight: 1.6 }}>
            Staff features require an active TOTP authenticator. Enable MFA in your account
            settings, then return to the admin area.
          </p>
          <Link
            href="/account"
            style={{
              display: 'inline-block',
              marginTop: '1.25rem',
              padding: '0.6rem 1rem',
              background: colors.ink,
              color: '#fff',
              borderRadius: '6px',
              textDecoration: 'none',
              fontWeight: 600,
              fontSize: '0.9rem',
            }}
          >
            Open account security
          </Link>
          {previewAllowed && (
            <div style={{ marginTop: '1rem' }}>
              <Button variant="secondary" onClick={() => enterAdminPreview()}>
                Enter development admin preview
              </Button>
            </div>
          )}
        </Card>
      </div>
    );
  }

  if (
    !canAny(
      Permission.CATALOG_READ,
      Permission.CATALOG_WRITE,
      Permission.CATALOG_DELETE,
      Permission.INVENTORY_READ,
      Permission.REPORTS_READ,
      Permission.ORDERS_READ,
      Permission.USERS_MANAGE,
    )
  ) {
    return (
      <div style={{ maxWidth: '560px', margin: '4rem auto', padding: '0 1rem' }}>
        <Card padding="2rem">
          <h1 style={{ marginTop: 0, fontSize: '1.35rem', color: colors.ink }}>
            No admin permissions
          </h1>
          <p style={{ color: colors.muted, fontSize: '0.92rem', lineHeight: 1.6 }}>
            Your staff role does not include catalogue or user-management grants for this console.
            This check is informational only — the API remains the authorization authority.
          </p>
          <Link
            href="/"
            style={{
              display: 'inline-block',
              marginTop: '1.25rem',
              padding: '0.6rem 1rem',
              border: `1px solid ${colors.borderStrong}`,
              color: colors.ink,
              borderRadius: '6px',
              textDecoration: 'none',
              fontWeight: 600,
              fontSize: '0.9rem',
            }}
          >
            Back to store
          </Link>
        </Card>
      </div>
    );
  }

  return <>{children}</>;
}
