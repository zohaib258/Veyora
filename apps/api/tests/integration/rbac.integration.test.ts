/**
 * RBAC & MFA-Gate Integration Tests (ADR-023 / NFR-SEC-04)
 * The permission matrix is read from the seeded database; the guard is the
 * real PermissionsGuard used by the global guard chain.
 */

import type { ExecutionContext, INestApplication } from '@nestjs/common';
import { ForbiddenException } from '@nestjs/common';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '../../src/database/prisma.service';
import { PERMISSIONS_KEY, ROLES_KEY } from '../../src/iam/decorators/auth.decorators';
import { PermissionsGuard, type AuthenticatedUser } from '../../src/iam/guards/auth.guards';
import { createTestApp } from './helpers';

function contextFor(
  user: Partial<AuthenticatedUser>,
  metadata: { permissions?: string[]; roles?: string[] } = {},
): ExecutionContext {
  const handler = function handler(): void {
    /* metadata target */
  };
  if (metadata.permissions) Reflect.defineMetadata(PERMISSIONS_KEY, metadata.permissions, handler);
  if (metadata.roles) Reflect.defineMetadata(ROLES_KEY, metadata.roles, handler);

  return {
    getHandler: () => handler,
    getClass: () => class TestController {},
    switchToHttp: () => ({
      getRequest: () => ({ user }),
      getResponse: () => ({}),
      getNext: () => undefined,
    }),
    getType: () => 'http',
    getArgs: () => [],
    getArgByIndex: () => undefined,
    switchToRpc: () => ({ getContext: () => ({}), getData: () => undefined }),
    switchToWs: () => ({ getClient: () => ({}), getData: () => undefined, getPattern: () => '' }),
  } as unknown as ExecutionContext;
}

describe('RBAC permissions matrix (integration)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let guard: PermissionsGuard;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    guard = app.get(PermissionsGuard);
  });

  afterAll(async () => {
    await app.close();
  });

  it('seeds the 26-permission catalog and the nine-role matrix', async () => {
    expect(await prisma.permission.count()).toBe(26);
    expect(await prisma.role.count()).toBe(9);
    expect(await prisma.rolePermission.count()).toBe(107);
  });

  it('grants customers only self-scoped permissions', async () => {
    const customer = await prisma.rolePermission.findMany({
      where: { roleId: 'CUSTOMER' },
      select: { permissionId: true },
    });
    const permissions = customer.map((entry) => entry.permissionId).sort();

    expect(permissions).toContain('profile:read-own');
    expect(permissions).toContain('profile:update-own');
    expect(permissions).toContain('orders:read-own');
    expect(permissions).toContain('mfa:manage');
    expect(permissions).not.toContain('orders:read');
    expect(permissions).not.toContain('users:manage');
    expect(permissions).not.toContain('catalog:write');
  });

  it('keeps staff separation of duties (Finance Manager has no catalog access)', async () => {
    const finance = await prisma.rolePermission.findMany({
      where: { roleId: 'FINANCE_MANAGER' },
      select: { permissionId: true },
    });
    const permissions = new Set(finance.map((entry) => entry.permissionId));

    expect(permissions.has('payments:verify')).toBe(true);
    expect(permissions.has('refunds:approve')).toBe(true);
    expect(permissions.has('catalog:write')).toBe(false);
    expect(permissions.has('catalog:read')).toBe(false);
  });

  it('denies a permission the role does not hold', async () => {
    await expect(
      guard.canActivate(
        contextFor(
          { id: 'u1', roles: ['CUSTOMER'], mfaEnabled: false },
          { permissions: ['orders:read'] },
        ),
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('allows a customer to use a granted self-scoped permission', async () => {
    await expect(
      guard.canActivate(
        contextFor(
          { id: 'u1', roles: ['CUSTOMER'], mfaEnabled: false },
          { permissions: ['profile:read-own'] },
        ),
      ),
    ).resolves.toBe(true);
  });

  it('blocks staff without MFA from non-exempt staff permissions (NFR-SEC-04)', async () => {
    await expect(
      guard.canActivate(
        contextFor(
          { id: 'staff1', roles: ['ORDER_MANAGER'], mfaEnabled: false },
          { permissions: ['orders:read'] },
        ),
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('requires proof from the current session after enrollment', async () => {
    await expect(
      guard.canActivate(
        contextFor(
          { roles: ['ORDER_MANAGER'], mfaEnabled: true, sessionMfaVerified: false },
          { permissions: ['orders:read'] },
        ),
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it('allows staff with MFA enabled to use granted staff permissions', async () => {
    await expect(
      guard.canActivate(
        contextFor(
          { id: 'staff1', roles: ['ORDER_MANAGER'], mfaEnabled: true, sessionMfaVerified: true },
          { permissions: ['orders:read'] },
        ),
      ),
    ).resolves.toBe(true);
  });

  it('still requires the permission for MFA-exempt paths', async () => {
    // MFA exemption waives the MFA gate, never the permission itself.
    await expect(
      guard.canActivate(
        contextFor(
          { id: 'staff2', roles: ['DELIVERY_MANAGER'], mfaEnabled: false },
          { permissions: ['users:manage'] },
        ),
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('enforces role-membership gates independently of permissions', async () => {
    await expect(
      guard.canActivate(
        contextFor(
          { id: 'u1', roles: ['CUSTOMER'], mfaEnabled: false },
          { roles: ['SUPER_ADMIN'] },
        ),
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);

    await expect(
      guard.canActivate(
        contextFor(
          { id: 'admin1', roles: ['SUPER_ADMIN'], mfaEnabled: true, sessionMfaVerified: true },
          { roles: ['SUPER_ADMIN'] },
        ),
      ),
    ).resolves.toBe(true);
  });
});
