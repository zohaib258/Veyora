'use client';

import { useParams } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import {
  Badge,
  Button,
  Card,
  CheckboxField,
  ConfirmDialog,
  ErrorBanner,
  InfoBanner,
  LinkButton,
  LoadingState,
  PageHeader,
  SectionTitle,
  SuccessBanner,
  colors,
} from '@/components/admin/ui';
import { useAuth } from '@/lib/auth-context';
import { getErrorMessage } from '@/lib/errors';
import { formatDateTime } from '@/lib/format';
import {
  activateStaff,
  getStaffMember,
  getStaffRoles,
  replaceStaffRoles,
  revokeStaffSessions,
  suspendStaff,
  type StaffMember,
  type StaffRole,
} from '@/lib/services/staff.service';
import { useAsyncData } from '@/lib/use-async-data';

interface StaffDetailData {
  member: StaffMember;
  roles: StaffRole[];
}

type ConfirmAction = 'suspend' | 'revoke' | null;

export default function StaffDetailPage() {
  const params = useParams();
  const id = Array.isArray(params.id) ? params.id[0] : (params.id ?? '');
  const { user } = useAuth();

  const { data, loading, error, reload } = useAsyncData<StaffDetailData>(async () => {
    const [member, roles] = await Promise.all([getStaffMember(id), getStaffRoles()]);
    return { member, roles };
  }, [id]);

  const [success, setSuccess] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmAction, setConfirmAction] = useState<ConfirmAction>(null);

  const member = data?.member;
  const isSelf = member?.id === user?.id;

  const onMessage = (message: string) => {
    setSuccess(message);
    setActionError(null);
    reload();
  };

  const runAction = async (action: () => Promise<string>) => {
    setBusy(true);
    setActionError(null);
    setSuccess(null);
    try {
      onMessage(await action());
      setConfirmAction(null);
    } catch (actionFailure) {
      setActionError(getErrorMessage(actionFailure));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <PageHeader
        eyebrow="Staff administration"
        title={member ? `${member.firstName} ${member.lastName}` : 'Staff member'}
        description={member?.email ?? 'Loading staff member…'}
        actions={
          <>
            {member && (
              <>
                <Badge tone={member.isActive ? 'success' : 'danger'}>
                  {member.isActive ? 'Active' : 'Suspended'}
                </Badge>
                <Badge tone={member.mfaEnabled ? 'success' : 'warning'}>
                  {member.mfaEnabled ? 'MFA enabled' : 'MFA not enabled'}
                </Badge>
              </>
            )}
            <LinkButton href="/admin/staff" variant="secondary">
              Back to staff
            </LinkButton>
          </>
        }
      />

      {error && <ErrorBanner>{error}</ErrorBanner>}
      {actionError && <ErrorBanner>{actionError}</ErrorBanner>}
      {success && <SuccessBanner>{success}</SuccessBanner>}

      {loading && !data ? (
        <LoadingState label="Loading staff member…" />
      ) : data && member ? (
        <div style={{ display: 'grid', gap: '1rem' }}>
          {!member.mfaEnabled && (
            <InfoBanner>
              This staff member cannot use admin features until they enrol a TOTP authenticator. The
              existing staff MFA gate returns 403 for every non-exempt permission.
            </InfoBanner>
          )}

          <Card>
            <SectionTitle
              title="Profile"
              description="Read-only account identity and session state."
            />
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                gap: '0.9rem',
                fontSize: '0.85rem',
              }}
            >
              <Detail label="User ID" value={<code>{member.id}</code>} />
              <Detail label="Phone" value={member.phoneNumber ?? '—'} />
              <Detail label="Email verified" value={member.isEmailVerified ? 'Yes' : 'No'} />
              <Detail label="Active sessions" value={String(member.activeSessionCount)} />
              <Detail label="Last login" value={formatDateTime(member.lastLoginAt)} />
              <Detail label="Created" value={formatDateTime(member.createdAt)} />
              <Detail label="Updated" value={formatDateTime(member.updatedAt)} />
            </div>
          </Card>

          <Card>
            <SectionTitle
              title="Roles"
              description="Replacement is atomic. Only the eight allowlisted staff roles can be assigned."
            />
            <RoleEditor
              key={member.updatedAt}
              member={member}
              roles={data.roles}
              isSelf={Boolean(isSelf)}
              onSaved={onMessage}
              onError={setActionError}
            />
          </Card>

          <Card>
            <SectionTitle
              title="Account actions"
              description="Suspension revokes every active session in the same transaction."
            />
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              {member.isActive ? (
                <Button
                  variant="danger"
                  disabled={busy || Boolean(isSelf)}
                  onClick={() => setConfirmAction('suspend')}
                >
                  Suspend account
                </Button>
              ) : (
                <Button
                  disabled={busy}
                  onClick={() =>
                    void runAction(async () => {
                      await activateStaff(member.id);
                      return `${member.firstName} was activated.`;
                    })
                  }
                >
                  Activate account
                </Button>
              )}
              <Button
                variant="secondary"
                disabled={busy || member.activeSessionCount === 0}
                onClick={() => setConfirmAction('revoke')}
              >
                Revoke all sessions
              </Button>
            </div>
            {isSelf && (
              <p style={{ margin: '0.75rem 0 0', fontSize: '0.8rem', color: colors.soft }}>
                You cannot change your own roles or suspend your own account.
              </p>
            )}
          </Card>
        </div>
      ) : null}

      <ConfirmDialog
        open={confirmAction === 'suspend'}
        title="Suspend staff account"
        message="Suspend this account and revoke every active session? The last active super administrator cannot be suspended."
        confirmLabel="Suspend"
        busy={busy}
        onConfirm={() => {
          if (!member) return;
          void runAction(async () => {
            await suspendStaff(member.id);
            return `${member.firstName} was suspended and sessions revoked.`;
          });
        }}
        onCancel={() => setConfirmAction(null)}
      />

      <ConfirmDialog
        open={confirmAction === 'revoke'}
        title="Revoke sessions"
        message="Revoke every active session for this staff member? Their account stays active and they can sign in again."
        confirmLabel="Revoke sessions"
        tone="primary"
        busy={busy}
        onConfirm={() => {
          if (!member) return;
          void runAction(async () => {
            const result = await revokeStaffSessions(member.id);
            return `${result.revokedCount} session(s) revoked.`;
          });
        }}
        onCancel={() => setConfirmAction(null)}
      />
    </div>
  );
}

function Detail({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div>
      <div
        style={{
          fontSize: '0.72rem',
          textTransform: 'uppercase',
          letterSpacing: '0.05em',
          color: colors.soft,
        }}
      >
        {label}
      </div>
      <div style={{ marginTop: '0.15rem', color: colors.body }}>{value}</div>
    </div>
  );
}

function RoleEditor({
  member,
  roles,
  isSelf,
  onSaved,
  onError,
}: {
  member: StaffMember;
  roles: StaffRole[];
  isSelf: boolean;
  onSaved: (message: string) => void;
  onError: (message: string) => void;
}) {
  const [selected, setSelected] = useState<string[]>(member.roles.map((role) => role.id));
  const [busy, setBusy] = useState(false);

  const toggle = (roleId: string, checked: boolean) => {
    setSelected((current) =>
      checked ? [...current, roleId] : current.filter((value) => value !== roleId),
    );
  };

  const save = async () => {
    if (selected.length === 0) {
      onError('Select at least one staff role. Use suspension instead of removing all roles.');
      return;
    }
    setBusy(true);
    try {
      await replaceStaffRoles(member.id, selected);
      onSaved('Staff roles replaced.');
    } catch (saveError) {
      onError(getErrorMessage(saveError));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))',
          gap: '0.5rem',
        }}
      >
        {roles.map((role) => (
          <CheckboxField
            key={role.id}
            label={role.name}
            description={role.description}
            checked={selected.includes(role.id)}
            onChange={(checked) => toggle(role.id, checked)}
            disabled={isSelf || busy}
          />
        ))}
      </div>
      <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '1rem' }}>
        <Button onClick={() => void save()} disabled={isSelf || busy}>
          {busy ? 'Saving…' : 'Save roles'}
        </Button>
      </div>
    </div>
  );
}
