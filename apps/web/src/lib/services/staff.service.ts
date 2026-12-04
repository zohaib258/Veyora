/**
 * Staff Administration Service Layer (Stage 4 — mock-backed)
 *
 * Authorization is `users:manage` plus the existing staff MFA gate. The role
 * allowlist comes from `@veyora/types` (`STAFF_ROLE_IDS`); this file never
 * keeps its own copy. Invitation status is derived by the API, never stored.
 *
 * Contract baseline: docs/API_PHASE4.md §4.
 */

import { apiRequest } from '@/lib/api';
import { isMockMode } from '@/lib/mock-mode';

import {
  mockGetStaffRoles,
  mockGetStaff,
  mockGetStaffMember,
  mockReplaceStaffRoles,
  mockActivateStaff,
  mockSuspendStaff,
  mockRevokeStaffSessions,
  mockGetInvitations,
  mockGetInvitation,
  mockCreateInvitation,
  mockResendInvitation,
  mockRevokeInvitation,
  mockAcceptInvitation,
  mockGetInvitationDemoToken,
  type StaffRole,
  type StaffMember,
  type StaffInvitation,
  type InvitationStatus,
  type StaffUserRef,
  type PaginatedResponse,
  type PageParams,
} from '@/lib/mock-api';

export type {
  StaffRole,
  StaffMember,
  StaffInvitation,
  InvitationStatus,
  StaffUserRef,
  PaginatedResponse,
  PageParams,
};

const staff = '/admin/staff';
const invites = staff + '/invitations';
function query(values: object = {}) {
  const params = new URLSearchParams();
  for (const [name, value] of Object.entries(values))
    if (value !== undefined && value !== '') params.set(name, String(value));
  return '?' + params;
}
function member(id: string) {
  return staff + '/' + encodeURIComponent(id);
}
function invite(id: string) {
  return invites + '/' + encodeURIComponent(id);
}

// ── Staff ─────────────────────────────────────────────────────────────────────

export interface StaffListParams extends PageParams {
  roleId?: string;
  isActive?: boolean;
  mfaEnabled?: boolean;
  /** Contract query name: matches email, first name, or last name. */
  q?: string;
}

export function getStaffRoles(): Promise<StaffRole[]> {
  return isMockMode() ? mockGetStaffRoles() : apiRequest(staff + '/roles');
}

export function getStaff(params?: StaffListParams): Promise<PaginatedResponse<StaffMember>> {
  if (!isMockMode()) return apiRequest(staff + query(params));
  const { q, ...rest } = params ?? {};
  return mockGetStaff({ ...rest, search: q });
}

export function getStaffMember(id: string): Promise<StaffMember> {
  return isMockMode() ? mockGetStaffMember(id) : apiRequest(member(id));
}

export function replaceStaffRoles(id: string, roleIds: string[]): Promise<StaffMember> {
  return isMockMode()
    ? mockReplaceStaffRoles(id, { roleIds })
    : apiRequest(member(id) + '/roles', { method: 'PUT', body: { roleIds } });
}

export function activateStaff(id: string): Promise<StaffMember> {
  return isMockMode()
    ? mockActivateStaff(id)
    : apiRequest(member(id) + '/activate', { method: 'POST' });
}

export function suspendStaff(id: string): Promise<StaffMember> {
  return isMockMode()
    ? mockSuspendStaff(id)
    : apiRequest(member(id) + '/suspend', { method: 'POST' });
}

export function revokeStaffSessions(id: string): Promise<{ revokedCount: number }> {
  return isMockMode()
    ? mockRevokeStaffSessions(id)
    : apiRequest(member(id) + '/revoke-sessions', { method: 'POST' });
}

// ── Invitations ───────────────────────────────────────────────────────────────

export interface InvitationListParams extends PageParams {
  status?: InvitationStatus;
  email?: string;
  roleId?: string;
}

export interface InvitationCreateInput {
  email: string;
  roleIds: string[];
  expiresInHours?: number;
}

export interface InvitationAcceptInput {
  token: string;
  firstName: string;
  lastName: string;
  password: string;
  phoneNumber?: string;
}

export interface InvitationAcceptResult {
  userId: string;
  email: string;
  roles: StaffRole[];
  mfaRequired: true;
  requiresLogin: true;
}

export function getInvitations(
  params?: InvitationListParams,
): Promise<PaginatedResponse<StaffInvitation>> {
  return isMockMode() ? mockGetInvitations(params) : apiRequest(invites + query(params));
}

export function getInvitation(id: string): Promise<StaffInvitation> {
  return isMockMode() ? mockGetInvitation(id) : apiRequest(invite(id));
}

export function createInvitation(body: InvitationCreateInput): Promise<StaffInvitation> {
  return isMockMode() ? mockCreateInvitation(body) : apiRequest(invites, { method: 'POST', body });
}

export function resendInvitation(id: string, expiresInHours?: number): Promise<StaffInvitation> {
  return isMockMode()
    ? mockResendInvitation(id, expiresInHours)
    : apiRequest(invite(id) + '/resend', { method: 'POST', body: { expiresInHours } });
}

export function revokeInvitation(id: string): Promise<StaffInvitation> {
  return isMockMode()
    ? mockRevokeInvitation(id)
    : apiRequest(invite(id) + '/revoke', { method: 'POST' });
}

export function acceptInvitation(body: InvitationAcceptInput): Promise<InvitationAcceptResult> {
  return isMockMode()
    ? mockAcceptInvitation(body)
    : apiRequest('/staff/invitations/accept', { method: 'POST', body, auth: false });
}

/**
 * Mock-only: returns a demo acceptance token for the invitation detail page.
 * Stage 5 removes this export; raw tokens are only ever sent by email.
 */
export function getInvitationDemoToken(id: string): Promise<string | null> {
  return isMockMode() ? mockGetInvitationDemoToken(id) : Promise.resolve(null);
}
