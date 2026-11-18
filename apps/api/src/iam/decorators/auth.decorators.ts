/**
 * Veyora IAM Custom Decorators
 * @Public       - opt out of the global JWT guard
 * @RequireRoles - role-membership gate (orthogonal to permissions, ADR-023)
 * @RequirePermissions - permission gate evaluated against the DB (ADR-023)
 * @RateLimit    - Redis-backed fixed-window rate limit (SECURITY.md §4)
 */

import { SetMetadata, type CustomDecorator } from '@nestjs/common';
import type { Permission } from '@veyora/types';

export const IS_PUBLIC_KEY = 'veyora:isPublic';
export const RequirePublic = (): CustomDecorator<string> => SetMetadata(IS_PUBLIC_KEY, true);

export const ROLES_KEY = 'veyora:roles';
export const RequireRoles = (...roles: string[]): CustomDecorator<string> =>
  SetMetadata(ROLES_KEY, roles);

export const PERMISSIONS_KEY = 'veyora:permissions';
export const RequirePermissions = (
  ...permissions: (Permission | string)[]
): CustomDecorator<string> => SetMetadata(PERMISSIONS_KEY, permissions);

export const RATE_LIMIT_KEY = 'veyora:rateLimit';

export interface RateLimitOptions {
  /** Maximum requests allowed inside the window. */
  limit: number;
  /** Window length in seconds. */
  windowSeconds: number;
  /** Distinguishes buckets when one route has several limits (optional). */
  scope?: string;
}

export const RateLimit = (options: RateLimitOptions): CustomDecorator<string> =>
  SetMetadata(RATE_LIMIT_KEY, options);
