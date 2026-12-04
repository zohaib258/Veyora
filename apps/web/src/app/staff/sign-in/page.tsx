import Link from 'next/link';
import { Suspense } from 'react';
import { AuthShell } from '@/components/auth-shell';
import { LoginForm } from '@/components/login-form';

export default function StaffSignInPage() {
  return (
    <AuthShell
      portal="staff"
      title="Veyora staff sign-in"
      subtitle="Use your invited staff account. The admin dashboard requires an authenticator code."
      footer={
        <>
          <Link href="/forgot-password">Reset your password</Link>
          {' · '}
          <Link href="/login">Customer sign-in</Link>
        </>
      }
    >
      <Suspense fallback={<p role="status">Loading sign-in…</p>}>
        <LoginForm audience="staff" />
      </Suspense>
    </AuthShell>
  );
}
