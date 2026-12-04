'use client';

import { PasswordInput } from '@/components/password-input';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useSyncExternalStore, useState, type FormEvent } from 'react';
import {
  AuthShell,
  buttonStyle,
  errorStyle,
  fieldStyle,
  labelStyle,
  successStyle,
} from '@/components/auth-shell';
import { getErrorMessage } from '@/lib/errors';
import { isMockMode } from '@/lib/mock-mode';
import { acceptInvitation, type InvitationAcceptResult } from '@/lib/services/staff.service';

export default function AcceptInvitationPage() {
  return (
    <Suspense
      fallback={
        <main style={{ padding: '3rem 1.5rem', textAlign: 'center', color: '#4a5568' }}>
          Loading invitation…
        </main>
      }
    >
      <AcceptInvitationForm />
    </Suspense>
  );
}

function subscribeToHash(callback: () => void) {
  window.addEventListener('hashchange', callback);
  return () => window.removeEventListener('hashchange', callback);
}
function readInvitationHash() {
  return new URLSearchParams(window.location.hash.slice(1)).get('token') ?? '';
}
function AcceptInvitationForm() {
  const searchParams = useSearchParams();
  const fragment = useSyncExternalStore(subscribeToHash, readInvitationHash, () => '');
  const token = fragment || searchParams.get('token') || '';

  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<InvitationAcceptResult | null>(null);

  if (!token) {
    return (
      <AuthShell
        portal="staff"
        title="Invitation link required"
        subtitle="Open the single-use link from your invitation email. If it has expired, ask an administrator to resend or replace the invitation."
        footer={
          <Link href="/staff/sign-in" style={{ color: '#2b6cb0', fontWeight: 600 }}>
            Go to sign in
          </Link>
        }
      >
        <p style={{ color: '#4a5568', lineHeight: 1.6, fontSize: '0.95rem' }}>
          This page cannot accept an invitation without a token.
        </p>
      </AuthShell>
    );
  }

  if (result) {
    const preview = isMockMode();
    return (
      <AuthShell
        portal="staff"
        title={preview ? 'Demo invitation accepted' : 'Staff invitation accepted'}
        subtitle={
          preview
            ? 'Your demo role assignments are available in admin preview.'
            : 'Sign in to your staff account, open Account Security, and set up MFA to access the admin dashboard.'
        }
      >
        <div style={successStyle}>
          {preview ? 'Demo account' : 'Staff account'} created for {result.email}.
        </div>
        <div style={{ marginTop: '0.75rem', display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
          {result.roles.map((role) => (
            <span
              key={role.id}
              style={{
                fontSize: '0.75rem',
                fontWeight: 700,
                background: '#edf2f7',
                color: '#2d3748',
                borderRadius: '999px',
                padding: '0.2rem 0.55rem',
              }}
            >
              {role.name}
            </span>
          ))}
        </div>
        <Link
          href={preview ? '/admin/staff' : '/staff/sign-in'}
          style={{ ...buttonStyle, display: 'block', textAlign: 'center' }}
        >
          {preview ? 'Return to staff preview' : 'Continue to staff sign-in'}
        </Link>
      </AuthShell>
    );
  }

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    if (!firstName.trim() || !lastName.trim()) {
      setError('First name and last name are required.');
      return;
    }
    if (
      password.length < 10 ||
      password.length > 128 ||
      !/[A-Z]/.test(password) ||
      !/[a-z]/.test(password) ||
      !/[0-9]/.test(password)
    ) {
      setError('Password must be 10–128 characters and include uppercase, lowercase, and a digit.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setBusy(true);
    try {
      const accepted = await acceptInvitation({
        token,
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        password,
        phoneNumber: phoneNumber.trim() || undefined,
      });
      setResult(accepted);
    } catch (acceptError) {
      setError(getErrorMessage(acceptError));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell
      portal="staff"
      title="Accept staff invitation"
      subtitle="Create your staff account. The invitation email is authoritative and cannot be changed here."
      footer={
        <Link href="/staff/sign-in" style={{ color: '#2b6cb0', fontWeight: 600 }}>
          Already accepted? Sign in
        </Link>
      }
    >
      <form onSubmit={onSubmit}>
        {error && <div style={errorStyle}>{error}</div>}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0 0.75rem' }}>
          <div style={{ marginTop: '1rem' }}>
            <label htmlFor="accept-first-name" style={labelStyle}>
              First name
            </label>
            <input
              id="accept-first-name"
              style={fieldStyle}
              value={firstName}
              onChange={(event) => setFirstName(event.target.value)}
              maxLength={100}
              autoComplete="given-name"
              required
            />
          </div>
          <div style={{ marginTop: '1rem' }}>
            <label htmlFor="accept-last-name" style={labelStyle}>
              Last name
            </label>
            <input
              id="accept-last-name"
              style={fieldStyle}
              value={lastName}
              onChange={(event) => setLastName(event.target.value)}
              maxLength={100}
              autoComplete="family-name"
              required
            />
          </div>
        </div>
        <div style={{ marginTop: '1rem' }}>
          <label htmlFor="accept-phone" style={labelStyle}>
            Phone number (optional)
          </label>
          <input
            id="accept-phone"
            style={fieldStyle}
            value={phoneNumber}
            onChange={(event) => setPhoneNumber(event.target.value)}
            maxLength={30}
            autoComplete="tel"
          />
        </div>
        <div style={{ marginTop: '1rem' }}>
          <label htmlFor="accept-password" style={labelStyle}>
            Password
          </label>
          <PasswordInput
            id="accept-password"
            style={fieldStyle}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            minLength={10}
            maxLength={128}
            autoComplete="new-password"
            required
          />
          <div style={{ marginTop: '0.3rem', fontSize: '0.78rem', color: '#718096' }}>
            10–128 characters with uppercase, lowercase, and a digit.
          </div>
        </div>
        <div style={{ marginTop: '1rem' }}>
          <label htmlFor="accept-confirm" style={labelStyle}>
            Confirm password
          </label>
          <PasswordInput
            id="accept-confirm"
            style={fieldStyle}
            value={confirmPassword}
            onChange={(event) => setConfirmPassword(event.target.value)}
            minLength={10}
            maxLength={128}
            autoComplete="new-password"
            required
          />
        </div>
        <button type="submit" style={buttonStyle} disabled={busy}>
          {busy ? 'Creating account…' : 'Accept invitation'}
        </button>
      </form>
    </AuthShell>
  );
}
