import { Permission } from '@veyora/types';
import { useAuth, type AuthUser } from './auth-context';

export function permissionsForUser(
  user: Pick<AuthUser, 'roles' | 'permissions'> | null | undefined,
): Set<string> {
  return new Set(user?.permissions ?? []);
}

export function hasPermission(
  user: Pick<AuthUser, 'roles' | 'permissions'> | null | undefined,
  permission: Permission | string,
): boolean {
  return permissionsForUser(user).has(permission);
}

/** Customer and guest identities are never staff identities. */
export function isStaffUser(user: Pick<AuthUser, 'roles'> | null | undefined): boolean {
  if (!user) return false;
  return (user.roles ?? []).some((role) => role !== 'CUSTOMER' && role !== 'GUEST');
}

export interface PermissionHelpers {
  permissions: Set<string>;
  can: (permission: Permission | string) => boolean;
  canAny: (...permissions: Array<Permission | string>) => boolean;
  isStaff: boolean;
}

export function usePermissions(): PermissionHelpers {
  const { user } = useAuth();
  const permissions = permissionsForUser(user);
  return {
    permissions,
    can: (permission) => permissions.has(permission),
    canAny: (...required) => required.some((permission) => permissions.has(permission)),
    isStaff: isStaffUser(user),
  };
}
