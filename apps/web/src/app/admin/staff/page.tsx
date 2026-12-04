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
} from '@/components/admin/ui';
import { useAuth } from '@/lib/auth-context';
import { formatDateTime } from '@/lib/format';
import {
  getStaff,
  getStaffRoles,
  type PaginatedResponse,
  type StaffMember,
  type StaffRole,
} from '@/lib/services/staff.service';
import { useAsyncData } from '@/lib/use-async-data';

const PAGE_SIZE = 10;

interface StaffPageData {
  staff: PaginatedResponse<StaffMember>;
  roles: StaffRole[];
}

export default function StaffPage() {
  const { user } = useAuth();
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState('');
  const [q, setQ] = useState('');
  const [roleId, setRoleId] = useState('');
  const [isActive, setIsActive] = useState<'' | 'true' | 'false'>('');
  const [mfaEnabled, setMfaEnabled] = useState<'' | 'true' | 'false'>('');

  const { data, loading, error } = useAsyncData<StaffPageData>(async () => {
    const [staff, roles] = await Promise.all([
      getStaff({
        page,
        limit: PAGE_SIZE,
        q: q || undefined,
        roleId: roleId || undefined,
        isActive: isActive === '' ? undefined : isActive === 'true',
        mfaEnabled: mfaEnabled === '' ? undefined : mfaEnabled === 'true',
      }),
      getStaffRoles(),
    ]);
    return { staff, roles };
  }, [page, q, roleId, isActive, mfaEnabled]);

  return (
    <div>
      <PageHeader
        eyebrow="Staff administration"
        title="Staff members"
        description="Staff users hold at least one allowlisted role. Customer and guest accounts are never returned by these endpoints."
        actions={
          <>
            <LinkButton href="/admin/staff/invitations" variant="secondary">
              Invitations
            </LinkButton>
            <LinkButton href="/admin/staff/invitations/new">Invite staff</LinkButton>
          </>
        }
      />

      {error && <ErrorBanner>{error}</ErrorBanner>}

      <Card padding="1rem">
        <form
          onSubmit={(event) => {
            event.preventDefault();
            setPage(1);
            setQ(searchInput.trim());
          }}
          style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', alignItems: 'flex-end' }}
        >
          <div style={{ flex: '1 1 240px', maxWidth: '320px' }}>
            <Field label="Search staff" htmlFor="staff-search">
              <TextInput
                id="staff-search"
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
                placeholder="Email or name"
              />
            </Field>
          </div>
          <div style={{ width: '190px' }}>
            <Field label="Role" htmlFor="staff-role-filter">
              <Select
                id="staff-role-filter"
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
          <div style={{ width: '140px' }}>
            <Field label="Status" htmlFor="staff-status-filter">
              <Select
                id="staff-status-filter"
                value={isActive}
                onChange={(event) => {
                  setPage(1);
                  setIsActive(event.target.value as '' | 'true' | 'false');
                }}
              >
                <option value="">All</option>
                <option value="true">Active</option>
                <option value="false">Suspended</option>
              </Select>
            </Field>
          </div>
          <div style={{ width: '140px' }}>
            <Field label="MFA" htmlFor="staff-mfa-filter">
              <Select
                id="staff-mfa-filter"
                value={mfaEnabled}
                onChange={(event) => {
                  setPage(1);
                  setMfaEnabled(event.target.value as '' | 'true' | 'false');
                }}
              >
                <option value="">All</option>
                <option value="true">Enabled</option>
                <option value="false">Not enabled</option>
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
          <LoadingState label="Loading staff…" />
        ) : (
          <Table minWidth={980}>
            <thead>
              <tr>
                <Th>Staff member</Th>
                <Th>Roles</Th>
                <Th>MFA</Th>
                <Th>Status</Th>
                <Th>Sessions</Th>
                <Th>Last login</Th>
                <Th style={{ textAlign: 'right' }}>Actions</Th>
              </tr>
            </thead>
            <tbody>
              {!data || data.staff.data.length === 0 ? (
                <TableEmpty colSpan={7} message="No staff members match these filters." />
              ) : (
                data.staff.data.map((member) => (
                  <tr key={member.id}>
                    <Td>
                      <div style={{ fontWeight: 600, color: colors.ink }}>
                        {member.firstName} {member.lastName}
                        {member.id === user?.id && (
                          <span style={{ marginLeft: '0.4rem' }}>
                            <Badge tone="info">You</Badge>
                          </span>
                        )}
                      </div>
                      <div style={{ fontSize: '0.78rem', color: colors.soft }}>{member.email}</div>
                    </Td>
                    <Td>
                      <div style={{ display: 'flex', gap: '0.25rem', flexWrap: 'wrap' }}>
                        {member.roles.map((role) => (
                          <Badge key={role.id} tone="purple">
                            {role.id.replace(/_/g, ' ')}
                          </Badge>
                        ))}
                      </div>
                    </Td>
                    <Td>
                      <Badge tone={member.mfaEnabled ? 'success' : 'warning'}>
                        {member.mfaEnabled ? 'Enabled' : 'Not enabled'}
                      </Badge>
                    </Td>
                    <Td>
                      <Badge tone={member.isActive ? 'success' : 'danger'}>
                        {member.isActive ? 'Active' : 'Suspended'}
                      </Badge>
                    </Td>
                    <Td>{member.activeSessionCount}</Td>
                    <Td>{formatDateTime(member.lastLoginAt)}</Td>
                    <Td style={{ textAlign: 'right' }}>
                      <Link
                        href={`/admin/staff/${member.id}`}
                        style={{
                          fontSize: '0.82rem',
                          fontWeight: 600,
                          color: colors.accent,
                          textDecoration: 'none',
                        }}
                      >
                        Manage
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
            page={data.staff.page}
            totalPages={data.staff.totalPages}
            total={data.staff.total}
            onPageChange={setPage}
            disabled={loading}
          />
        )}
      </Card>
    </div>
  );
}
