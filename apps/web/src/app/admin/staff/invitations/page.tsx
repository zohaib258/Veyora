'use client';

import Link from 'next/link';
import { useState } from 'react';
import {
  Badge,
  Card,
  ErrorBanner,
  Field,
  LinkButton,
  LoadingState,
  PageHeader,
  Pagination,
  Select,
  Table,
  TableEmpty,
  Td,
  TextInput,
  Th,
  colors,
  type BadgeTone,
} from '@/components/admin/ui';
import { formatDateTime } from '@/lib/format';
import {
  getInvitations,
  getStaffRoles,
  type InvitationStatus,
  type PaginatedResponse,
  type StaffInvitation,
  type StaffRole,
} from '@/lib/services/staff.service';
import { useAsyncData } from '@/lib/use-async-data';

const PAGE_SIZE = 10;

const STATUS_TONES: Record<InvitationStatus, BadgeTone> = {
  PENDING: 'warning',
  EXPIRED: 'danger',
  ACCEPTED: 'success',
  REVOKED: 'neutral',
};

interface InvitationsPageData {
  invitations: PaginatedResponse<StaffInvitation>;
  roles: StaffRole[];
}

export default function InvitationsPage() {
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<'' | InvitationStatus>('');
  const [roleId, setRoleId] = useState('');
  const [emailInput, setEmailInput] = useState('');
  const [email, setEmail] = useState('');

  const { data, loading, error } = useAsyncData<InvitationsPageData>(async () => {
    const [invitations, roles] = await Promise.all([
      getInvitations({
        page,
        limit: PAGE_SIZE,
        status: status || undefined,
        roleId: roleId || undefined,
        email: email || undefined,
      }),
      getStaffRoles(),
    ]);
    return { invitations, roles };
  }, [page, status, roleId, email]);

  return (
    <div>
      <PageHeader
        eyebrow="Staff administration"
        title="Invitations"
        description="Invitation status is derived from acceptance, revocation, and expiry. Expired rows block replacement until they are explicitly revoked."
        actions={
          <>
            <LinkButton href="/admin/staff" variant="secondary">
              Staff members
            </LinkButton>
            <LinkButton href="/admin/staff/invitations/new">New invitation</LinkButton>
          </>
        }
      />

      {error && <ErrorBanner>{error}</ErrorBanner>}

      <Card padding="1rem">
        <form
          onSubmit={(event) => {
            event.preventDefault();
            setPage(1);
            setEmail(emailInput.trim().toLowerCase());
          }}
          style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', alignItems: 'flex-end' }}
        >
          <div style={{ flex: '1 1 240px', maxWidth: '320px' }}>
            <Field label="Exact email" htmlFor="invitation-email-filter">
              <TextInput
                id="invitation-email-filter"
                type="email"
                value={emailInput}
                onChange={(event) => setEmailInput(event.target.value)}
                placeholder="name@veyora.pk"
              />
            </Field>
          </div>
          <div style={{ width: '170px' }}>
            <Field label="Status" htmlFor="invitation-status-filter">
              <Select
                id="invitation-status-filter"
                value={status}
                onChange={(event) => {
                  setPage(1);
                  setStatus(event.target.value as '' | InvitationStatus);
                }}
              >
                <option value="">All statuses</option>
                <option value="PENDING">Pending</option>
                <option value="EXPIRED">Expired</option>
                <option value="ACCEPTED">Accepted</option>
                <option value="REVOKED">Revoked</option>
              </Select>
            </Field>
          </div>
          <div style={{ width: '190px' }}>
            <Field label="Role" htmlFor="invitation-role-filter">
              <Select
                id="invitation-role-filter"
                value={roleId}
                onChange={(event) => {
                  setPage(1);
                  setRoleId(event.target.value);
                }}
              >
                <option value="">All roles</option>
                {(data?.roles ?? []).map((role) => (
                  <option key={role.id} value={role.id}>
                    {role.name}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <button
            type="submit"
            style={{
              marginBottom: '0.9rem',
              padding: '0.55rem 0.95rem',
              background: '#fff',
              border: `1px solid ${colors.borderStrong}`,
              borderRadius: '6px',
              fontWeight: 600,
              fontSize: '0.875rem',
              cursor: 'pointer',
            }}
          >
            Search
          </button>
        </form>

        {loading && !data ? (
          <LoadingState label="Loading invitations…" />
        ) : (
          <Table minWidth={980}>
            <thead>
              <tr>
                <Th>Email</Th>
                <Th>Roles</Th>
                <Th>Status</Th>
                <Th>Invited by</Th>
                <Th>Expires</Th>
                <Th>Created</Th>
                <Th style={{ textAlign: 'right' }}>Actions</Th>
              </tr>
            </thead>
            <tbody>
              {!data || data.invitations.data.length === 0 ? (
                <TableEmpty colSpan={7} message="No invitations match these filters." />
              ) : (
                data.invitations.data.map((invitation) => (
                  <tr key={invitation.id}>
                    <Td>
                      <div style={{ fontWeight: 600, color: colors.ink }}>{invitation.email}</div>
                    </Td>
                    <Td>
                      <div style={{ display: 'flex', gap: '0.25rem', flexWrap: 'wrap' }}>
                        {invitation.roles.map((role) => (
                          <Badge key={role.id} tone="purple">
                            {role.id.replace(/_/g, ' ')}
                          </Badge>
                        ))}
                      </div>
                    </Td>
                    <Td>
                      <Badge tone={STATUS_TONES[invitation.status]}>{invitation.status}</Badge>
                    </Td>
                    <Td>
                      <div style={{ fontSize: '0.82rem' }}>
                        {invitation.invitedBy.firstName} {invitation.invitedBy.lastName}
                      </div>
                      <div style={{ fontSize: '0.74rem', color: colors.soft }}>
                        {invitation.invitedBy.email}
                      </div>
                    </Td>
                    <Td>{formatDateTime(invitation.expiresAt)}</Td>
                    <Td>{formatDateTime(invitation.createdAt)}</Td>
                    <Td style={{ textAlign: 'right' }}>
                      <Link
                        href={`/admin/staff/invitations/${invitation.id}`}
                        style={{
                          fontSize: '0.82rem',
                          fontWeight: 600,
                          color: colors.accent,
                          textDecoration: 'none',
                        }}
                      >
                        View
                      </Link>
                    </Td>
                  </tr>
                ))
              )}
            </tbody>
          </Table>
        )}

        {data && (
          <Pagination
            page={data.invitations.page}
            totalPages={data.invitations.totalPages}
            total={data.invitations.total}
            onPageChange={setPage}
            disabled={loading}
          />
        )}
      </Card>
    </div>
  );
}
