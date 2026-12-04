'use client';

/**
 * Veyora Reset Password Page (Phase 3)
 * Consumes the one-time reset token, sets the new password and informs the
 * user that all sessions were revoked (ADR-024).
 */

import { PasswordInput } from '@/components/password-input';
import { Suspense, useState, type FormEvent } from 'react';
import { useSearchParams } from 'next/navigation';
import { ApiError, apiRequest } from '@/lib/api';
import {
  AuthShell,
  buttonStyle,
  errorStyle,
  fieldStyle,
  labelStyle,
  successStyle,
} from '@/components/auth-shell';

function ResetPasswordInner() {
  const searchParams = useSearchParams();
  const token = searchParams.get('token') ?? '';
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    if (password !== confirm) {
      setError('The passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      await apiRequest('/auth/reset-password', {
        method: 'POST',
        body: { token, newPassword: password },
        auth: false,
      });
      setDone(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Password reset failed.');
    } finally {
      setBusy(false);
    }
  }

  if (!token) {
    return (
      <div style={errorStyle}>
        This page needs a reset token from your email link.{' '}
        <a href="/forgot-password">Request a new one</a>.
      </div>
    );
  }

  if (done) {
    return (
      <div style={successStyle}>
        Your password has been updated and every session was signed out.{' '}
        <a href="/login">Sign in →</a>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} noValidate>
      <label style={labelStyle}>
        New password
        <PasswordInput
          autoComplete="new-password"
          required
          minLength={10}
          style={fieldStyle}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </label>
      <label style={{ ...labelStyle, marginTop: '1rem' }}>
        Confirm new password
        <PasswordInput
          autoComplete="new-password"
          required
          minLength={10}
          style={fieldStyle}
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
        />
      </label>
      <span style={{ display: 'block', marginTop: '0.5rem', color: '#4a5568', fontSize: '0.9rem' }}>
        At least 10 characters with an uppercase letter, a lowercase letter and a digit.
      </span>
      {error ? <div style={errorStyle}>{error}</div> : null}
      <button type="submit" style={buttonStyle} disabled={busy}>
        {busy ? 'Updating…' : 'Set new password'}
      </button>
    </form>
  );
}

export default function ResetPasswordPage() {
  return (
    <AuthShell title="Reset password" subtitle="Choose a new password for your account.">
      <Suspense fallback={<p>Loading…</p>}>
        <ResetPasswordInner />
      </Suspense>
    </AuthShell>
  );
}
