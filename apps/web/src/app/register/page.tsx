'use client';

/**
 * Veyora Registration Page (Phase 3)
 * Creates a CUSTOMER account and triggers the verification email (dev sink
 * in development, SMTP when configured — ADR-026).
 */

import { PasswordInput } from '@/components/password-input';
import { useState, type FormEvent } from 'react';
import { ApiError, apiRequest } from '@/lib/api';
import {
  AuthShell,
  buttonStyle,
  errorStyle,
  fieldStyle,
  labelStyle,
  successStyle,
} from '@/components/auth-shell';

export default function RegisterPage() {
  const [form, setForm] = useState({
    firstName: '',
    lastName: '',
    email: '',
    phoneNumber: '',
    password: '',
  });
  const [error, setError] = useState<string | null>(null);
  const [delivery, setDelivery] = useState<
    'smtp-accepted' | 'local-mail-file' | 'retry-required' | null
  >(null);
  const [busy, setBusy] = useState(false);

  function update(key: keyof typeof form, value: string) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const result = await apiRequest<{ verificationDelivery: NonNullable<typeof delivery> }>(
        '/auth/register',
        {
          method: 'POST',
          auth: false,
          body: {
            firstName: form.firstName,
            lastName: form.lastName,
            email: form.email,
            phoneNumber: form.phoneNumber || undefined,
            password: form.password,
          },
        },
      );
      setDelivery(result.verificationDelivery);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Registration failed. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  if (delivery) {
    return (
      <AuthShell title="Verify your email" subtitle="Your account has been created.">
        {delivery === 'smtp-accepted' ? (
          <div role="status" style={successStyle}>
            Check <strong>{form.email}</strong> for the verification link. If it takes a moment,
            check your spam folder.
          </div>
        ) : delivery === 'local-mail-file' ? (
          <div role="status" style={successStyle}>
            Open the message for <strong>{form.email}</strong> in the local development mail file.
          </div>
        ) : (
          <p role="alert" style={errorStyle}>
            Email delivery failed. Request a new link to verify your account.
          </p>
        )}
        <p style={{ marginTop: '1.25rem' }}>
          <a href="/verify-email">Resend verification email</a>
          {' · '}
          <a href="/login">Sign in</a>
        </p>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      title="Create an account"
      subtitle="Join Veyora — it takes less than a minute."
      footer={
        <>
          Already have an account? <a href="/login">Sign in</a>
        </>
      }
    >
      <form onSubmit={handleSubmit} noValidate>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
          <label style={labelStyle}>
            First name
            <input
              required
              style={fieldStyle}
              value={form.firstName}
              onChange={(e) => update('firstName', e.target.value)}
            />
          </label>
          <label style={labelStyle}>
            Last name
            <input
              required
              style={fieldStyle}
              value={form.lastName}
              onChange={(e) => update('lastName', e.target.value)}
            />
          </label>
        </div>

        <label style={{ ...labelStyle, marginTop: '1rem' }}>
          Email
          <input
            type="email"
            autoComplete="email"
            required
            style={fieldStyle}
            value={form.email}
            onChange={(e) => update('email', e.target.value)}
          />
        </label>

        <label style={{ ...labelStyle, marginTop: '1rem' }}>
          Phone number (optional)
          <input
            type="tel"
            autoComplete="tel"
            placeholder="+92 300 1234567"
            style={fieldStyle}
            value={form.phoneNumber}
            onChange={(e) => update('phoneNumber', e.target.value)}
          />
        </label>

        <label style={{ ...labelStyle, marginTop: '1rem' }}>
          Password
          <PasswordInput
            autoComplete="new-password"
            required
            minLength={10}
            style={fieldStyle}
            value={form.password}
            onChange={(e) => update('password', e.target.value)}
          />
          <span
            style={{ display: 'block', marginTop: '0.35rem', fontWeight: 400, color: '#4a5568' }}
          >
            At least 10 characters with an uppercase letter, a lowercase letter and a digit.
          </span>
        </label>

        {error ? <div style={errorStyle}>{error}</div> : null}

        <button type="submit" style={buttonStyle} disabled={busy}>
          {busy ? 'Creating account…' : 'Create account'}
        </button>
      </form>
    </AuthShell>
  );
}
