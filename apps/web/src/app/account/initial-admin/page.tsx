'use client';

import { PasswordInput } from '@/components/password-input';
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

const setupCommands = [
  "$env:VEYORA_INITIAL_ADMIN_EMAIL = 'your-verified-email@example.test'",
  "$env:VEYORA_INITIAL_ADMIN_SETUP_KEY = (node -e \"process.stdout.write(require('node:crypto').randomBytes(32).toString('hex'))\")",
  'Set-Clipboard -Value $env:VEYORA_INITIAL_ADMIN_SETUP_KEY',
  'pnpm.cmd local:dev',
].join('\n');

function SetupSteps() {
  return (
    <section className="veyora-initial-admin-steps" aria-labelledby="initial-admin-steps-heading">
      <h2 id="initial-admin-steps-heading">First-time setup</h2>
      <ol>
        <li>
          <strong>Create and verify your account.</strong> <Link href="/register">Register</Link> if
          you need an account. Open the verification link for your email in{' '}
          <code>apps/api/.dev-mail-sink.jsonl</code> from your project folder. Use{' '}
          <Link href="/verify-email">Resend verification email</Link> if you need a fresh link.
        </li>
        <li>
          <strong>Set up your authenticator.</strong> Sign in, open{' '}
          <Link href="/account">Account security</Link> and choose <strong>Set up MFA</strong>. Scan
          the QR code, enter the six-digit code and sign out.
        </li>
        <li>
          <strong>Enable local setup in PowerShell.</strong> Stop the running local stack with
          Ctrl+C in its terminal, then run the commands below from the Veyora folder with your
          verified email. Keep the setup key private.
          <details>
            <summary>Show PowerShell commands</summary>
            <pre tabIndex={0} aria-label="PowerShell commands">
              {setupCommands}
            </pre>
            <p>The key is copied to your clipboard. The last command starts Veyora again.</p>
          </details>
        </li>
        <li>
          <strong>Assign the role.</strong>{' '}
          <Link href="/login?next=%2Faccount%2Finitial-admin">
            Sign in with your authenticator code
          </Link>
          , paste the setup key here and select <strong>Assign Super Admin</strong>. Sign in again
          after assignment to open the admin dashboard.
        </li>
      </ol>
    </section>
  );
}

export default function InitialAdminPage() {
  const { user, status, isAdminPreview, logout } = useAuth();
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
      window.location.replace('/staff/sign-in');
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
          Start with the checklist below, or{' '}
          <Link href="/login?next=%2Faccount%2Finitial-admin">sign in to continue setup</Link>.
        </p>
      ) : null}
      {signedIn && availability === 'disabled' ? (
        <p>
          Setup is unavailable for <strong>{user.email}</strong>. Use this exact email in the
          PowerShell commands in step 3 and restart Veyora.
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
      {signedIn && availability === 'available' && !user.isEmailVerified ? (
        <p>
          Verify <strong>{user.email}</strong> using the local verification email in step 1. Return
          to this page after verification.
        </p>
      ) : null}
      {signedIn && availability === 'available' && user.isEmailVerified && !user.mfaEnabled ? (
        <p>
          Enable MFA in <Link href="/account">Account security</Link>, then sign in again.
        </p>
      ) : null}
      {signedIn &&
      availability === 'available' &&
      user.isEmailVerified &&
      user.mfaEnabled &&
      !user.sessionMfaVerified ? (
        <button
          type="button"
          style={buttonStyle}
          onClick={async () => {
            try {
              await logout();
              window.location.assign('/login?next=%2Faccount%2Finitial-admin');
            } catch {
              setError('Could not sign out. Open Account security and sign out there.');
            }
          }}
        >
          Sign out and sign in with MFA
        </button>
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
          <PasswordInput
            revealLabel="setup key"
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
      {availability !== 'closed' && !(availability === 'available' && canAssign) ? (
        <SetupSteps />
      ) : null}
    </AuthShell>
  );
}
