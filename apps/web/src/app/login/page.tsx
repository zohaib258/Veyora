'use client';

/**
 * Veyora Login Page (Phase 3)
 * Password login with the MFA challenge branch (TOTP code step).
 */

import { Suspense, useState, type FormEvent } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ApiError } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { loginDestination } from '@/lib/login-destination';
import {
  AuthShell,
  buttonStyle,
  errorStyle,
  fieldStyle,
  labelStyle,
  secondaryButtonStyle,
} from '@/components/auth-shell';

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const next = loginDestination(searchParams.get('next'));
  const { login, completeMfa } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [challengeToken, setChallengeToken] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      if (challengeToken) {
        await completeMfa(challengeToken, code);
      } else {
        const result = await login(email, password);
        if (result.mfaRequired) {
          setChallengeToken(result.challengeToken);
          setBusy(false);
          return;
        }
      }
      router.push(next);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Sign-in failed. Please try again.');
      setBusy(false);
    }
  }

  return (
    <form onSubmit={handleSubmit}>
      <label style={labelStyle}>
        Email
        <input
          type="email"
          autoComplete="email"
          required
          style={fieldStyle}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          disabled={challengeToken !== null}
        />
      </label>

      <label style={{ ...labelStyle, marginTop: '1rem' }}>
        Password
        <input
          type="password"
          autoComplete="current-password"
          required
          style={fieldStyle}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          disabled={challengeToken !== null}
        />
      </label>

      {challengeToken ? (
        <label style={{ ...labelStyle, marginTop: '1rem' }}>
          Authenticator code
          <input
            type="text"
            inputMode="numeric"
            pattern="[0-9]{6}"
            maxLength={6}
            autoComplete="one-time-code"
            required
            style={fieldStyle}
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
            autoFocus
          />
          <span
            style={{ display: 'block', marginTop: '0.4rem', fontWeight: 400, color: '#4a5568' }}
          >
            Two-factor authentication is enabled — enter the 6-digit code from your app.
          </span>
        </label>
      ) : null}

      {error ? (
        <div role="alert" style={errorStyle}>
          {error}
        </div>
      ) : null}

      <button type="submit" style={buttonStyle} disabled={busy}>
        {busy ? 'Signing in…' : challengeToken ? 'Verify code' : 'Sign in'}
      </button>
      {challengeToken ? (
        <button
          type="button"
          style={secondaryButtonStyle}
          disabled={busy}
          onClick={() => {
            setChallengeToken(null);
            setPassword('');
            setCode('');
            setError(null);
          }}
        >
          Use another sign-in
        </button>
      ) : null}
    </form>
  );
}

export default function LoginPage() {
  return (
    <AuthShell
      title="Sign in"
      subtitle="Welcome back to Veyora."
      footer={
        <>
          New here? <a href="/register">Create an account</a> ·{' '}
          <a href="/forgot-password">Forgot password?</a>
        </>
      }
    >
      <Suspense fallback={<p>Loading…</p>}>
        <LoginForm />
      </Suspense>
    </AuthShell>
  );
}
