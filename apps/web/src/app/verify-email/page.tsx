'use client';

/**
 * Veyora Email Verification Page (Phase 3)
 * Consumes the one-time token from the emailed link; also offers a resend
 * form. Tokens are single-use and expire after 24 hours.
 */

import { Suspense, useEffect, useRef, useState, type FormEvent } from 'react';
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

function VerifyEmailInner() {
  const searchParams = useSearchParams();
  const token = searchParams.get('token');
  const [state, setState] = useState<'idle' | 'working' | 'verified' | 'failed'>('idle');
  const [message, setMessage] = useState('');
  const [email, setEmail] = useState('');
  const [resendMessage, setResendMessage] = useState<string | null>(null);
  const startedRef = useRef(false);

  useEffect(() => {
    if (!token) {
      setState('failed');
      setMessage('This page needs a verification token from your email link.');
      return;
    }
    if (startedRef.current) return;
    startedRef.current = true;
    (async () => {
      setState('working');
      try {
        await apiRequest('/auth/verify-email', { method: 'POST', body: { token }, auth: false });
        setState('verified');
      } catch (err) {
        setState('failed');
        setMessage(err instanceof ApiError ? err.message : 'Verification failed.');
      }
    })();
  }, [token]);

  async function handleResend(event: FormEvent) {
    event.preventDefault();
    setResendMessage(null);
    try {
      await apiRequest('/auth/resend-verification', {
        method: 'POST',
        body: { email },
        auth: false,
      });
      setResendMessage('If the account exists and is unverified, a new email has been sent.');
    } catch (err) {
      setResendMessage(err instanceof ApiError ? err.message : 'Could not resend the email.');
    }
  }

  return (
    <>
      {state === 'working' ? <p>Verifying your email address…</p> : null}
      {state === 'verified' ? (
        <div style={successStyle}>
          Your email address is verified. <a href="/login">Sign in →</a>
        </div>
      ) : null}
      {state === 'failed' ? <div style={errorStyle}>{message}</div> : null}

      <form onSubmit={handleResend} style={{ marginTop: '1.5rem' }}>
        <label style={labelStyle}>
          Need a new verification link?
          <input
            type="email"
            required
            style={fieldStyle}
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        {resendMessage ? <div style={successStyle}>{resendMessage}</div> : null}
        <button type="submit" style={buttonStyle}>
          Resend verification email
        </button>
      </form>
    </>
  );
}

export default function VerifyEmailPage() {
  return (
    <AuthShell title="Verify your email" subtitle="Confirm your address to unlock your account.">
      <Suspense fallback={<p>Loading…</p>}>
        <VerifyEmailInner />
      </Suspense>
    </AuthShell>
  );
}
