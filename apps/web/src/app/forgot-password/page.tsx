'use client';

/**
 * Veyora Forgot Password Page (Phase 3)
 * Enumeration-resistant: the API returns the same message whether or not the
 * account exists, and so does this page.
 */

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

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await apiRequest('/auth/forgot-password', { method: 'POST', body: { email }, auth: false });
      setSent(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not submit the request.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell
      title="Forgot password"
      subtitle="Enter your account email and we will send a reset link."
      footer={
        <>
          Remembered it? <a href="/login">Back to sign in</a>
        </>
      }
    >
      {sent ? (
        <div style={successStyle}>
          If an account exists for <strong>{email}</strong>, a password reset email has been sent.
          The link expires in 30 minutes.
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate>
          <label style={labelStyle}>
            Email
            <input
              type="email"
              autoComplete="email"
              required
              style={fieldStyle}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
          {error ? <div style={errorStyle}>{error}</div> : null}
          <button type="submit" style={buttonStyle} disabled={busy}>
            {busy ? 'Sending…' : 'Send reset link'}
          </button>
        </form>
      )}
    </AuthShell>
  );
}
