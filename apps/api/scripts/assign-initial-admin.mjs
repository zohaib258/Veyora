import { randomUUID } from 'node:crypto';

export async function assignInitialAdmin(client, userId, source = 'local-operator-cli') {
  let outcome = 'transaction';
  try {
    await client.query('BEGIN');
    outcome = 'role lock';
    const role = await client.query(
      "SELECT id FROM public.roles WHERE id = 'SUPER_ADMIN' FOR UPDATE",
    );
    if (role.rowCount !== 1) throw new Error();
    outcome = 'bootstrap already used or administrator already assigned';
    const used = await client.query(
      "SELECT 1 FROM public.audit_events WHERE action = 'INITIAL_ADMIN_PROVISIONED' UNION ALL SELECT 1 FROM public.user_roles WHERE role_id = 'SUPER_ADMIN' LIMIT 1",
    );
    if (used.rowCount) throw new Error();
    outcome = 'account must be active, verified and MFA enrolled';
    const account = await client.query(
      'SELECT id FROM public.users WHERE id = $1 AND is_active AND is_email_verified AND mfa_enabled AND mfa_secret IS NOT NULL AND deleted_at IS NULL FOR UPDATE',
      [userId],
    );
    if (account.rowCount !== 1) throw new Error();
    outcome = 'role assignment transaction';
    await client.query(
      "INSERT INTO public.user_roles (user_id, role_id) VALUES ($1, 'SUPER_ADMIN')",
      [userId],
    );
    await client.query(
      "UPDATE public.user_sessions SET revoked_at = now(), revoked_reason = 'ROLE_CHANGED', updated_at = now() WHERE user_id = $1 AND revoked_at IS NULL",
      [userId],
    );
    await client.query(
      "INSERT INTO public.audit_events (actor_type, action, resource_type, resource_id, correlation_id, after_state) VALUES ('SYSTEM', 'INITIAL_ADMIN_PROVISIONED', 'USER', $1, $2, $3::jsonb)",
      [userId, randomUUID(), JSON.stringify({ role: 'SUPER_ADMIN', source })],
    );
    await client.query('COMMIT');
  } catch {
    await client.query('ROLLBACK');
    throw new Error('Initial administrator assignment failed during ' + outcome + '.');
  }
}
