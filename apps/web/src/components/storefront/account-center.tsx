'use client';

/**
 * Veyora Account Page (Phase 3)
 * Profile summary, device/session management, password change, TOTP MFA
 * enrollment/disable and logout. All calls go through the shared API client,
 * which handles a 401 by silently rotating the refresh token; a failed
 * rotation signs the user out and returns them to /login.
 */

import { PasswordInput } from '@/components/password-input';
import { AccountDialog } from '@/components/storefront/account-dialog';
import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Role } from '@veyora/types';
import { ApiError, apiRequest } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import {
  AuthShell,
  buttonStyle,
  errorStyle,
  fieldStyle,
  labelStyle,
  secondaryButtonStyle,
  successStyle,
} from '@/components/auth-shell';

interface SessionInfo {
  id: string;
  ipAddress: string | null;
  userAgent: string | null;
  createdAt: string;
  lastUsedAt: string | null;
  expiresAt: string;
  isCurrent: boolean;
}

interface MfaSetup {
  otpauthUrl: string;
  qrDataUrl: string;
}

const accountDialogs = {
  sessions: 'Active sessions',
  password: 'Change password',
  mfa: 'Two-factor authentication',
  signout: 'Sign out?',
} as const;

function formatDate(value: string | null): string {
  if (!value) return '—';
  return new Date(value).toLocaleString();
}

function shortAgent(userAgent: string | null): string {
  if (!userAgent) return 'Unknown device';
  return userAgent.length > 90 ? `${userAgent.slice(0, 90)}…` : userAgent;
}

export function AccountCenter({ profile }: { profile?: ReactNode }) {
  const router = useRouter();
  const { user, status, logout, refreshUser, isAdminPreview } = useAuth();

  const [sessions, setSessions] = useState<SessionInfo[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dialog, setDialog] = useState<keyof typeof accountDialogs | null>(null);
  const [signingOut, setSigningOut] = useState(false);
  const [sessionsLoading, setSessionsLoading] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [mfaSetup, setMfaSetup] = useState<MfaSetup | null>(null);
  const [mfaCode, setMfaCode] = useState('');
  const [disableCode, setDisableCode] = useState('');

  useEffect(() => {
    if (status === 'anonymous') {
      router.replace(profile ? '/login?next=/account/profile' : '/login?next=/account');
    }
  }, [status, router, profile]);

  const loadSessions = useCallback(async () => {
    setSessionsLoading(true);
    try {
      const data = await apiRequest<SessionInfo[]>('/auth/sessions');
      setSessions(data);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) return; // handled globally
      setError(err instanceof ApiError ? err.message : 'Could not load sessions.');
    } finally {
      setSessionsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (dialog === 'sessions' && status === 'authenticated' && !isAdminPreview) {
      void loadSessions();
    }
  }, [dialog, status, isAdminPreview, loadSessions]);

  async function handleLogout() {
    setSigningOut(true);
    try {
      await logout();
      router.push('/login');
    } catch {
      setError('Could not contact the server to revoke this session. Check your connection.');
    } finally {
      setSigningOut(false);
    }
  }

  function openDialog(next: keyof typeof accountDialogs) {
    setError(null);
    setNotice(null);
    setDialog(next);
  }

  function dismissDialog() {
    if (signingOut) return;
    setDialog(null);
    setError(null);
    setNotice(null);
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setMfaSetup(null);
    setMfaCode('');
    setDisableCode('');
  }

  async function revokeSession(id: string) {
    setError(null);
    setNotice(null);
    try {
      await apiRequest(`/auth/sessions/${id}`, { method: 'DELETE' });
      setNotice('Session revoked.');
      await loadSessions();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not revoke the session.');
    }
  }

  async function revokeAll() {
    setError(null);
    setNotice(null);
    try {
      const data = await apiRequest<{ revokedCount: number }>('/auth/sessions/revoke-all', {
        method: 'POST',
        body: { confirm: 'true' },
      });
      setNotice(
        data.revokedCount > 0
          ? `${data.revokedCount} other session(s) revoked.`
          : 'No other active sessions.',
      );
      await loadSessions();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not revoke sessions.');
    }
  }

  async function changePassword(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setNotice(null);
    if (newPassword !== confirmPassword) {
      setError('The new passwords do not match.');
      return;
    }
    try {
      await apiRequest('/auth/change-password', {
        method: 'POST',
        body: { currentPassword, newPassword },
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setNotice('Password changed. All other sessions were signed out.');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not change the password.');
    }
  }

  async function beginMfa() {
    setError(null);
    setNotice(null);
    try {
      const data = await apiRequest<MfaSetup>('/auth/mfa/setup', { method: 'POST' });
      setMfaSetup(data);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not start MFA enrollment.');
    }
  }

  async function confirmMfa(event: FormEvent) {
    event.preventDefault();
    setError(null);
    try {
      await apiRequest('/auth/mfa/verify', { method: 'POST', body: { code: mfaCode } });
      setMfaSetup(null);
      setMfaCode('');
      setNotice('Two-factor authentication is now enabled.');
      await refreshUser();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not verify the code.');
    }
  }

  async function disableMfa(event: FormEvent) {
    event.preventDefault();
    setError(null);
    try {
      await apiRequest('/auth/mfa/disable', { method: 'POST', body: { code: disableCode } });
      setDisableCode('');
      await logout();
      router.replace('/login');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not disable MFA.');
    }
  }

  if (status === 'loading') {
    return (
      <AuthShell title="Your account">
        <p>Loading your session…</p>
      </AuthShell>
    );
  }

  if (!user) {
    return (
      <AuthShell title="Your account">
        <p>Redirecting to sign in…</p>
      </AuthShell>
    );
  }

  if (isAdminPreview)
    return (
      <AuthShell title="Account security">
        <p>Exit development admin preview to open a real account session.</p>
        <Link href="/">Return to the storefront</Link>
      </AuthShell>
    );

  return (
    <main className="store-account-backdrop store-brand-surface">
      <span className="store-account-wordmark" aria-hidden="true">
        VEYORA
      </span>
      <div className="store-account-card">
        {profile && (
          <Link className="store-account-back" href="/account">
            <span aria-hidden="true">←</span> Back to account
          </Link>
        )}
        <h1>{profile ? 'Profile' : 'My account'}</h1>
        <section className="store-account-summary" aria-label="Account details">
          <span className="store-account-avatar" aria-hidden="true">
            {(user.firstName[0] ?? '') + (user.lastName[0] ?? '')}
          </span>
          <div className="store-account-identity">
            <strong>
              {user.firstName} {user.lastName}
            </strong>
            <span>{user.email}</span>
          </div>
          {user.isEmailVerified ? (
            <span className="store-account-verified">Email verified</span>
          ) : (
            <Link className="store-button store-button-outline" href="/verify-email">
              Verify email
            </Link>
          )}
        </section>

        {!profile && (
          <nav aria-label="My account" className="store-account-links">
            <Link href="/account/profile">
              <span>
                <strong>Profile</strong>
                <small>Personal details and security</small>
              </span>
              <span aria-hidden="true">›</span>
            </Link>
            {user.roles.includes(Role.CUSTOMER) && (
              <>
                <Link href="/orders">
                  <span>
                    <strong>Orders</strong>
                    <small>View your order history</small>
                  </span>
                  <span aria-hidden="true">›</span>
                </Link>
                <Link href="/account/addresses">
                  <span>
                    <strong>Addresses</strong>
                    <small>Manage delivery addresses</small>
                  </span>
                  <span aria-hidden="true">›</span>
                </Link>
                <Link href="/wishlist">
                  <span>
                    <strong>Wishlist</strong>
                    <small>See the items you saved</small>
                  </span>
                  <span aria-hidden="true">›</span>
                </Link>
              </>
            )}
          </nav>
        )}
        {profile && user.roles.includes(Role.CUSTOMER) && profile}
        {profile && (
          <section className="store-account-security" aria-labelledby="account-security-heading">
            <h2 id="account-security-heading">Security</h2>
            <div className="store-account-actions">
              <button
                type="button"
                className="store-button store-button-outline"
                onClick={() => openDialog('password')}
              >
                Change password
              </button>
              <button
                type="button"
                className="store-button store-button-outline"
                onClick={() => openDialog('sessions')}
              >
                Active sessions
              </button>
              <button
                type="button"
                className="store-button store-button-outline"
                onClick={() => openDialog('mfa')}
              >
                Two-factor authentication
              </button>
            </div>
          </section>
        )}
        <div className="store-account-bottom">
          <Link href="/shop">Continue shopping</Link>
          <button
            type="button"
            className="store-button store-account-signout"
            onClick={() => openDialog('signout')}
          >
            Sign out
          </button>
        </div>
      </div>

      {dialog && (
        <AccountDialog title={accountDialogs[dialog]} onDismiss={dismissDialog}>
          {notice && (
            <p role="status" style={successStyle}>
              {notice}
            </p>
          )}
          {error && (
            <p role="alert" style={errorStyle}>
              {error}
            </p>
          )}
          {dialog === 'sessions' && (
            <div>
              {sessionsLoading ? (
                <p role="status">Loading sessions…</p>
              ) : sessions.length === 0 && !error ? (
                <p className="store-account-help">No active sessions found.</p>
              ) : null}
              <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
                {sessions.map((session) => (
                  <li key={session.id} data-session>
                    <div style={{ fontWeight: 600 }}>
                      {session.isCurrent ? 'This device' : shortAgent(session.userAgent)}
                    </div>
                    <div className="store-account-help">
                      IP: {session.ipAddress ?? 'unknown'} · Started:{' '}
                      {formatDate(session.createdAt)} · Last used: {formatDate(session.lastUsedAt)}
                    </div>
                    {!session.isCurrent ? (
                      <button
                        type="button"
                        style={{ ...secondaryButtonStyle, width: 'auto', marginTop: '0.6rem' }}
                        onClick={() => void revokeSession(session.id)}
                      >
                        Revoke session
                      </button>
                    ) : null}
                  </li>
                ))}
              </ul>
              <button
                type="button"
                disabled={sessionsLoading || !sessions.some((session) => !session.isCurrent)}
                style={secondaryButtonStyle}
                onClick={() => void revokeAll()}
              >
                Sign out all other sessions
              </button>
            </div>
          )}

          {dialog === 'password' && (
            <form onSubmit={changePassword} className="store-account-form">
              <label style={labelStyle}>
                Current password
                <PasswordInput
                  autoComplete="current-password"
                  required
                  style={fieldStyle}
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                />
              </label>
              <label style={{ ...labelStyle, marginTop: '0.75rem' }}>
                New password
                <PasswordInput
                  autoComplete="new-password"
                  required
                  minLength={10}
                  style={fieldStyle}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                />
              </label>
              <label style={{ ...labelStyle, marginTop: '0.75rem' }}>
                Confirm new password
                <PasswordInput
                  autoComplete="new-password"
                  required
                  minLength={10}
                  style={fieldStyle}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                />
              </label>
              <button type="submit" style={buttonStyle}>
                Update password
              </button>
            </form>
          )}

          {dialog === 'mfa' && (
            <div className="store-account-form">
              <p>Status: {user.mfaEnabled ? 'Enabled' : 'Off'}</p>
              {user.mfaEnabled ? (
                <form onSubmit={disableMfa}>
                  <p className="store-account-help">
                    Enter a current authenticator code to disable MFA.
                  </p>
                  <input
                    type="text"
                    aria-label="Current authenticator code"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    pattern="[0-9]{6}"
                    maxLength={6}
                    required
                    style={fieldStyle}
                    value={disableCode}
                    onChange={(e) => setDisableCode(e.target.value.replace(/\D/g, ''))}
                  />
                  <button type="submit" style={secondaryButtonStyle}>
                    Disable MFA
                  </button>
                </form>
              ) : mfaSetup ? (
                <form onSubmit={confirmMfa}>
                  <p className="store-account-help">
                    Scan this QR code with Google Authenticator, 1Password, Authy or a similar app,
                    then enter the 6-digit code.
                  </p>
                  <img
                    src={mfaSetup.qrDataUrl}
                    alt="MFA QR code"
                    width={200}
                    height={200}
                    style={{ display: 'block', margin: '0.75rem 0' }}
                  />
                  <p className="store-account-help" style={{ overflowWrap: 'anywhere' }}>
                    {mfaSetup.otpauthUrl}
                  </p>
                  <input
                    type="text"
                    aria-label="Authenticator verification code"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    pattern="[0-9]{6}"
                    maxLength={6}
                    required
                    style={fieldStyle}
                    value={mfaCode}
                    onChange={(e) => setMfaCode(e.target.value.replace(/\D/g, ''))}
                  />
                  <button type="submit" style={buttonStyle}>
                    Verify and enable
                  </button>
                </form>
              ) : (
                <>
                  <p className="store-account-help">
                    Protect your account with a time-based one-time code.
                  </p>
                  <button type="button" style={buttonStyle} onClick={() => void beginMfa()}>
                    Set up MFA
                  </button>
                </>
              )}
            </div>
          )}

          {dialog === 'signout' && (
            <>
              <p>Are you sure you want to sign out of this device?</p>
              <div className="store-account-actions">
                <button
                  type="button"
                  className="store-button store-button-outline"
                  disabled={signingOut}
                  onClick={dismissDialog}
                >
                  Stay signed in
                </button>
                <button
                  type="button"
                  className="store-button"
                  disabled={signingOut}
                  onClick={() => void handleLogout()}
                >
                  {signingOut ? 'Signing out…' : 'Sign out'}
                </button>
              </div>
            </>
          )}
        </AccountDialog>
      )}
    </main>
  );
}
