'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  ErrorBanner,
  InfoBanner,
  LinkButton,
  LoadingState,
  PageHeader,
  SectionTitle,
  SuccessBanner,
  colors,
  type BadgeTone,
} from '@/components/admin/ui';
import { getErrorMessage } from '@/lib/errors';
import { formatDateTime } from '@/lib/format';
import {
  getInvitation,
  getInvitationDemoToken,
  resendInvitation,
  revokeInvitation,
  type InvitationStatus,
  type StaffInvitation,
} from '@/lib/services/staff.service';
import { useAsyncData } from '@/lib/use-async-data';

const STATUS_TONES: Record<InvitationStatus, BadgeTone> = {
  PENDING: 'warning',
  EXPIRED: 'danger',
  ACCEPTED: 'success',
  REVOKED: 'neutral',
};

interface InvitationDetailData {
  invitation: StaffInvitation;
  demoToken: string | null;
}

type ConfirmAction = 'resend' | 'revoke' | null;

export default function InvitationDetailPage() {
  const params = useParams();
  const id = Array.isArray(params.id) ? params.id[0] : (params.id ?? '');

  const { data, loading, error, reload } = useAsyncData<InvitationDetailData>(async () => {
    const [invitation, demoToken] = await Promise.all([
      getInvitation(id),
      getInvitationDemoToken(id),
    ]);
    return { invitation, demoToken };
  }, [id]);

  const [success, setSuccess] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmAction, setConfirmAction] = useState<ConfirmAction>(null);

  const invitation = data?.invitation;

  const run = async (action: () => Promise<string>) => {
    setBusy(true);
    setActionError(null);
    setSuccess(null);
    try {
      const message = await action();
      setSuccess(message);
      setConfirmAction(null);
      reload();
    } catch (actionFailure) {
      setActionError(getErrorMessage(actionFailure));
    } finally {
      setBusy(false);
    }
  };

  const canResend = invitation?.status === 'PENDING';
  const canRevoke = invitation?.status === 'PENDING' || invitation?.status === 'EXPIRED';

  return (
    <div>
      <PageHeader
        eyebrow="Staff / Invitations"
        title={invitation ? invitation.email : 'Invitation'}
        description={
          invitation
            ? `Invited ${formatDateTime(invitation.createdAt)} by ${invitation.invitedBy.firstName} ${invitation.invitedBy.lastName}`
            : 'Loading invitation…'
        }
        actions={
          <>
            {invitation && (
              <Badge tone={STATUS_TONES[invitation.status]}>{invitation.status}</Badge>
            )}
            <LinkButton href="/admin/staff/invitations" variant="secondary">
              Back to invitations
            </LinkButton>
          </>
        }
      />

      {error && <ErrorBanner>{error}</ErrorBanner>}
      {actionError && <ErrorBanner>{actionError}</ErrorBanner>}
      {success && <SuccessBanner>{success}</SuccessBanner>}

      {loading && !data ? (
        <LoadingState label="Loading invitation…" />
      ) : data && invitation ? (
        <div style={{ display: 'grid', gap: '1rem' }}>
          {invitation.emailDelivery === 'local-mail-file' && (
            <InfoBanner>
              The invitation is saved in the local development mail file. Open the newest staff
              invitation for this address in <code>apps/api/.dev-mail-sink.jsonl</code> or your
              configured mail file. The link is private and works once.
            </InfoBanner>
          )}
          {invitation.emailDelivery === 'retry-required' && (
            <ErrorBanner>
              The invitation was saved. Email delivery failed. Check the API mail logs, then use
              Resend invitation to create a new link.
            </ErrorBanner>
          )}
          {invitation.emailDelivery === 'smtp-accepted' && (
            <SuccessBanner>
              The mail provider accepted the invitation. Ask the invitee to check their inbox and
              spam folder.
            </SuccessBanner>
          )}
          {invitation.emailDelivery === null && invitation.status === 'PENDING' && (
            <InfoBanner>
              No delivery result was recorded for this attempt. Use Resend invitation to record a
              new attempt.
            </InfoBanner>
          )}

          <Card>
            <SectionTitle
              title="Invitation details"
              description="Review the assigned roles and expiry."
            />
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))',
                gap: '0.9rem',
                fontSize: '0.85rem',
              }}
            >
              <Detail label="Email" value={invitation.email} />
              <Detail label="Invitation ID" value={<code>{invitation.id}</code>} />
              <Detail
                label="Roles"
                value={
                  <div style={{ display: 'flex', gap: '0.25rem', flexWrap: 'wrap' }}>
                    {invitation.roles.map((role) => (
                      <Badge key={role.id} tone="purple">
                        {role.id.replace(/_/g, ' ')}
                      </Badge>
                    ))}
                  </div>
                }
              />
              <Detail label="Expires" value={formatDateTime(invitation.expiresAt)} />
              <Detail label="Last attempt" value={formatDateTime(invitation.lastSentAt)} />
              <Detail label="Accepted at" value={formatDateTime(invitation.acceptedAt)} />
              <Detail label="Revoked at" value={formatDateTime(invitation.revokedAt)} />
              <Detail
                label="Accepted by"
                value={
                  invitation.acceptedBy
                    ? `${invitation.acceptedBy.firstName} ${invitation.acceptedBy.lastName}`
                    : '—'
                }
              />
            </div>
          </Card>

          {data.demoToken && invitation.status === 'PENDING' && (
            <Card>
              <SectionTitle
                title="Mock acceptance shortcut"
                description="Stage 4 only. The real API sends the raw token exclusively in the invitation email."
              />
              <InfoBanner>
                This link is generated from the mock service so the acceptance flow can be exercised
                locally. It is not part of the production contract.
              </InfoBanner>
              <Link
                href={`/staff/accept-invitation?token=${encodeURIComponent(data.demoToken)}`}
                style={{
                  display: 'inline-block',
                  padding: '0.55rem 0.95rem',
                  background: colors.ink,
                  color: '#fff',
                  borderRadius: '6px',
                  textDecoration: 'none',
                  fontWeight: 600,
                  fontSize: '0.875rem',
                }}
              >
                Open acceptance page
              </Link>
            </Card>
          )}

          <Card>
            <SectionTitle
              title="Actions"
              description="Resend is pending-only. Revoke accepts pending and expired rows; revoked and accepted rows are terminal."
            />
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              <Button disabled={!canResend || busy} onClick={() => setConfirmAction('resend')}>
                Resend invitation
              </Button>
              <Button
                variant="danger"
                disabled={!canRevoke || busy}
                onClick={() => setConfirmAction('revoke')}
              >
                Revoke invitation
              </Button>
            </div>
          </Card>
        </div>
      ) : null}

      <ConfirmDialog
        open={confirmAction === 'resend'}
        title="Resend invitation"
        message="Rotate the token and extend the expiry? The previous token becomes invalid immediately."
        confirmLabel="Resend"
        tone="primary"
        busy={busy}
        onConfirm={() => {
          void run(async () => {
            await resendInvitation(invitation?.id ?? id);
            return 'A new invitation link was created.';
          });
        }}
        onCancel={() => setConfirmAction(null)}
      />

      <ConfirmDialog
        open={confirmAction === 'revoke'}
        title="Revoke invitation"
        message="Revoke this invitation? This is terminal and allows a replacement invitation to be created."
        confirmLabel="Revoke"
        busy={busy}
        onConfirm={() => {
          void run(async () => {
            await revokeInvitation(invitation?.id ?? id);
            return 'Invitation revoked.';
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
