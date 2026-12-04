'use client';

import Link from 'next/link';
import { useEffect, useState, type FormEvent } from 'react';
import {
  AuthShell,
  buttonStyle,
  errorStyle,
  fieldStyle,
  labelStyle,
} from '@/components/auth-shell';
import { ApiError, apiRequest, setAccessToken } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';

export default function InitialAdminPage() {
  const { user, status, isAdminPreview } = useAuth();
  const [availability, setAvailability] = useState<
    'loading' | 'available' | 'closed' | 'disabled' | 'error'
  >('loading');
  const [attempt, setAttempt] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!user || isAdminPreview) return;
    let active = true;
    apiRequest<{ available: boolean }>('/auth/initial-admin')
      .then(({ available }) => {
        if (active) setAvailability(available ? 'available' : 'closed');
      })
      .catch((cause: unknown) => {
        if (active)
          setAvailability(cause instanceof ApiError && cause.status === 404 ? 'disabled' : 'error');
      });
    return () => {
      active = false;
    };
  }, [user, isAdminPreview, attempt]);

  async function assign(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const key = new FormData(form).get('key');
    if (typeof key !== 'string' || saving) return;
    setSaving(true);
    setError('');
    try {
      await apiRequest('/auth/initial-admin', { method: 'POST', body: { key } });
      form.reset();
      setAccessToken(null);
      window.location.replace('/login?next=%2Fadmin');
    } catch (cause) {
      form.reset();
      if (cause instanceof ApiError && cause.status === 409) setAvailability('closed');
      else setError(cause instanceof ApiError ? cause.message : 'Setup could not be completed.');
    } finally {
      setSaving(false);
    }
  }

  const signedIn = status === 'authenticated' && user && !isAdminPreview;
  const canAssign = signedIn && user.isEmailVerified && user.mfaEnabled && user.sessionMfaVerified;

  return (
    <AuthShell
      title="Set up the first Super Admin"
      footer={<Link href="/account">Back to account security</Link>}
    >
      {status === 'loading' || (signedIn && availability === 'loading') ? (
        <p role="status">Checking setup availability…</p>
      ) : null}
      {status !== 'loading' && !signedIn ? (
        <p>
          Use a real operator account.{' '}
          <Link href="/login?next=%2Faccount%2Finitial-admin">Sign in</Link>
        </p>
      ) : null}
      {signedIn && availability === 'disabled' ? (
        <p>
          Setup is unavailable for this account. Check the operator email and local setup
          configuration.
        </p>
      ) : null}
      {signedIn && availability === 'closed' ? (
        <p>
          The initial administrator has already been assigned. <Link href="/admin">Open admin</Link>
        </p>
      ) : null}
      {signedIn && availability === 'error' ? (
        <>
          <p role="alert">Could not check setup availability.</p>
          <button
            type="button"
            style={buttonStyle}
            onClick={() => {
              setAvailability('loading');
              setAttempt((current) => current + 1);
            }}
          >
            Try again
          </button>
        </>
      ) : null}
      {signedIn && availability === 'available' && !canAssign ? (
        <p>
          Verify your email and enable two-factor authentication in{' '}
          <Link href="/account">account security</Link>. Then sign out and sign in with a one-time
          code.
        </p>
      ) : null}
      {canAssign && availability === 'available' ? (
        <form onSubmit={assign}>
          <p>
            Assign Super Admin to <strong>{user.email}</strong>. This ends your active sessions.
            You’ll sign in again before opening admin.
          </p>
          <label style={labelStyle} htmlFor="setup-key">
            Local setup key
          </label>
          <input
            type="password"
            id="setup-key"
            name="key"
            required
            minLength={64}
            maxLength={64}
            pattern="[a-f0-9]{64}"
            autoComplete="off"
            spellCheck={false}
            style={fieldStyle}
          />
          <button type="submit" style={buttonStyle} disabled={saving}>
            {saving ? 'Assigning…' : 'Assign Super Admin'}
          </button>
        </form>
      ) : null}
      {error ? (
        <p role="alert" style={errorStyle}>
          {error}
        </p>
      ) : null}
    </AuthShell>
  );
}
