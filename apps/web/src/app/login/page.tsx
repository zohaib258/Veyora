import Link from 'next/link';
import { Suspense } from 'react';
import { AuthShell } from '@/components/auth-shell';
import { LoginForm } from '@/components/login-form';

export default function LoginPage() {
  return (
    <AuthShell
      title="Sign in"
      subtitle="Welcome back to Veyora."
      footer={
        <>
          New here? <Link href="/register">Create an account</Link> ·{' '}
          <Link href="/forgot-password">Forgot password?</Link>
        </>
      }
    >
      <Suspense fallback={<p>Loading…</p>}>
        <LoginForm />
      </Suspense>
    </AuthShell>
  );
}
