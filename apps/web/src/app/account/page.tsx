'use client';

/**
 * Veyora Account Page (Phase 3)
 * Profile summary, device/session management, password change, TOTP MFA
 * enrollment/disable and logout. All calls go through the shared API client,
 * which handles a 401 by silently rotating the refresh token; a failed
 * rotation signs the user out and returns them to /login.
 */

import { useCallback, useEffect, useState, type FormEvent } from 'react';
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

function formatDate(value: string | null): string {
  if (!value) return '—';
  return new Date(value).toLocaleString();
}

function shortAgent(userAgent: string | null): string {
  if (!userAgent) return 'Unknown device';
  return userAgent.length > 90 ? `${userAgent.slice(0, 90)}…` : userAgent;
}

export default function AccountPage() {
  const router = useRouter();
  const { user, status, logout, refreshUser, isAdminPreview } = useAuth();

  const [sessions, setSessions] = useState<SessionInfo[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [mfaSetup, setMfaSetup] = useState<MfaSetup | null>(null);
  const [mfaCode, setMfaCode] = useState('');
  const [disableCode, setDisableCode] = useState('');

  useEffect(() => {
    if (status === 'anonymous') {
      router.replace('/login?next=/account');
    }
  }, [status, router]);

  const loadSessions = useCallback(async () => {
    try {
      const data = await apiRequest<SessionInfo[]>('/auth/sessions');
      setSessions(data);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) return; // handled globally
      setError(err instanceof ApiError ? err.message : 'Could not load sessions.');
    }
  }, []);

  useEffect(() => {
    if (status === 'authenticated' && !isAdminPreview) {
      void loadSessions();
    }
  }, [status, isAdminPreview, loadSessions]);

  async function handleLogout() {
    await logout();
    router.push('/login');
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
      await loadSessions();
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
        <Link href="/admin">Return to admin</Link>
      </AuthShell>
    );

  return (
    <AuthShell title={`Hello, ${user.firstName}`} subtitle={`Signed in as ${user.email}`}>
      {notice ? <div style={successStyle}>{notice}</div> : null}
      {error ? <div style={errorStyle}>{error}</div> : null}

      {user.roles.includes(Role.CUSTOMER) && (
        <nav aria-label="Shopping account" className="store-actions">
          <Link href="/account/profile">Shopping profile</Link>
          <Link href="/account/addresses">Addresses</Link>
          <Link href="/orders">Orders</Link>
          <Link href="/wishlist">Wishlist</Link>
        </nav>
      )}
      <section style={{ marginTop: '1.5rem' }}>
        <h2 style={{ fontSize: '1.15rem' }}>Profile</h2>
        <p style={{ color: '#4a5568', lineHeight: 1.7 }}>
          {user.firstName} {user.lastName}
          <br />
          Email: {user.email} {user.isEmailVerified ? '✅ verified' : '⚠️ not verified'}
          <br />
          Roles: {user.roles.join(', ') || '—'}
          <br />
          Two-factor authentication: {user.mfaEnabled ? 'enabled' : 'disabled'}
        </p>
        {!user.isEmailVerified ? (
          <p style={{ fontSize: '0.9rem' }}>
            <a href="/verify-email">Verify your email address →</a>
          </p>
        ) : null}
      </section>

      <section style={{ marginTop: '2rem', borderTop: '1px solid #e2e8f0', paddingTop: '1.5rem' }}>
        <h2 style={{ fontSize: '1.15rem' }}>Active sessions</h2>
        {sessions.length === 0 ? (
          <p style={{ color: '#4a5568' }}>No active sessions found.</p>
        ) : null}
        <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
          {sessions.map((session) => (
            <li
              key={session.id}
              style={{
                border: '1px solid #e2e8f0',
                borderRadius: '8px',
                padding: '0.85rem 1rem',
                marginBottom: '0.75rem',
              }}
            >
              <div style={{ fontWeight: 600 }}>
                {session.isCurrent ? 'This device' : shortAgent(session.userAgent)}
              </div>
              <div style={{ color: '#4a5568', fontSize: '0.85rem', marginTop: '0.3rem' }}>
                IP: {session.ipAddress ?? 'unknown'} · Started: {formatDate(session.createdAt)} ·
                Last used: {formatDate(session.lastUsedAt)}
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
        <button type="button" style={secondaryButtonStyle} onClick={() => void revokeAll()}>
          Sign out all other sessions
        </button>
      </section>

      <section style={{ marginTop: '2rem', borderTop: '1px solid #e2e8f0', paddingTop: '1.5rem' }}>
        <h2 style={{ fontSize: '1.15rem' }}>Change password</h2>
        <form onSubmit={changePassword} noValidate>
          <label style={labelStyle}>
            Current password
            <input
              type="password"
              autoComplete="current-password"
              required
              style={fieldStyle}
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
            />
          </label>
          <label style={{ ...labelStyle, marginTop: '0.75rem' }}>
            New password
            <input
              type="password"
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
            <input
              type="password"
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
      </section>

      <section style={{ marginTop: '2rem', borderTop: '1px solid #e2e8f0', paddingTop: '1.5rem' }}>
        <h2 style={{ fontSize: '1.15rem' }}>Two-factor authentication</h2>
        {user.mfaEnabled ? (
          <form onSubmit={disableMfa}>
            <p style={{ color: '#4a5568', fontSize: '0.9rem' }}>
              Enter a current authenticator code to disable MFA.
            </p>
            <input
              type="text"
              inputMode="numeric"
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
            <p style={{ color: '#4a5568', fontSize: '0.9rem' }}>
              Scan this QR code with Google Authenticator, 1Password, Authy or a similar app, then
              enter the 6-digit code.
            </p>
            <img
              src={mfaSetup.qrDataUrl}
              alt="MFA QR code"
              width={200}
              height={200}
              style={{ display: 'block', margin: '0.75rem 0' }}
            />
            <p style={{ fontSize: '0.8rem', color: '#718096', wordBreak: 'break-all' }}>
              {mfaSetup.otpauthUrl}
            </p>
            <input
              type="text"
              inputMode="numeric"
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
            <p style={{ color: '#4a5568', fontSize: '0.9rem' }}>
              Protect your account with a time-based one-time code.
            </p>
            <button type="button" style={buttonStyle} onClick={() => void beginMfa()}>
              Set up MFA
            </button>
          </>
        )}
      </section>

      <section style={{ marginTop: '2rem', borderTop: '1px solid #e2e8f0', paddingTop: '1.5rem' }}>
        <button type="button" style={secondaryButtonStyle} onClick={() => void handleLogout()}>
          Sign out
        </button>
      </section>
    </AuthShell>
  );
}
