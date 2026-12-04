/**
 * Veyora IAM Guards (Phase 3)
 * JwtAuthGuard        - global guard; @Public routes opt out. Verifies the
 *                       access JWT and checks the bound session is still
 *                       active (revocation is enforced immediately, ADR-024).
 * PermissionsGuard    - @RequireRoles / @RequirePermissions evaluated from the
 *                       DB permission matrix; staff without MFA are limited to
 *                       MFA-exempt permissions (ADR-023, NFR-SEC-04).
 * RateLimitGuard      - Redis fixed-window limiter with 429 on exhaustion.
 */

import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { PrismaService } from '../../database/prisma.service';
import { RedisService } from '../../redis/redis.service';
import { RequestContextService } from '../context/request-context.service';
import {
  IS_PUBLIC_KEY,
  PERMISSIONS_KEY,
  RATE_LIMIT_KEY,
  ROLES_KEY,
  type RateLimitOptions,
} from '../decorators/auth.decorators';
import { MFA_EXEMPT_PERMISSIONS } from '../iam.constants';
import { TokenService } from '../services/token.service';

export interface AuthenticatedUser {
  id: string;
  email: string;
  roles: string[];
  mfaEnabled: boolean;
  isEmailVerified: boolean;
  isActive: boolean;
  sessionId: string;
  sessionMfaVerified: boolean;
}

declare module 'express' {
  interface Request {
    user?: AuthenticatedUser;
  }
}

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly tokens: TokenService,
    private readonly prisma: PrismaService,
    private readonly requestContext: RequestContextService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      return true;
    }

    const request = context.switchToHttp().getRequest<Request>();
    const header = request.headers.authorization;
    if (!header?.startsWith('Bearer ')) {
      throw new UnauthorizedException('Authentication is required.');
    }
    const accessToken = header.slice('Bearer '.length).trim();
    if (!accessToken) {
      throw new UnauthorizedException('Authentication is required.');
    }

    let payload;
    try {
      payload = this.tokens.verifyAccessToken(accessToken);
    } catch {
      throw new UnauthorizedException('Access token is invalid or has expired.');
    }

    // Revocation is enforced on every request: a revoked or expired session
    // invalidates even an unexpired access token (ADR-024).
    const session = await this.prisma.userSession.findUnique({ where: { id: payload.sid } });
    if (!session || session.userId !== payload.sub) {
      throw new UnauthorizedException('Session is no longer valid.');
    }
    if (session.revokedAt) {
      throw new UnauthorizedException('Session has been revoked. Please sign in again.');
    }
    if (session.expiresAt.getTime() <= Date.now()) {
      throw new UnauthorizedException('Session has expired. Please sign in again.');
    }

    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      select: {
        id: true,
        email: true,
        isActive: true,
        isEmailVerified: true,
        mfaEnabled: true,
        deletedAt: true,
        roles: { include: { role: true } },
      },
    });
    if (!user || user.deletedAt || !user.isActive) {
      throw new UnauthorizedException('Account is not available.');
    }

    const authenticated: AuthenticatedUser = {
      id: user.id,
      email: user.email,
      roles: user.roles.map((ur) => ur.role.id),
      mfaEnabled: user.mfaEnabled,
      isEmailVerified: user.isEmailVerified,
      isActive: user.isActive,
      sessionId: session.id,
      sessionMfaVerified: session.mfaVerifiedAt !== null,
    };
    request.user = authenticated;
    this.requestContext.setActor(user.id, authenticated.roles);
    const ctx = this.requestContext.get();
    if (ctx) {
      ctx.sessionId = session.id;
    }
    return true;
  }
}

@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const requiredRoles = this.reflector.getAllAndOverride<string[] | undefined>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    const requiredPermissions = this.reflector.getAllAndOverride<string[] | undefined>(
      PERMISSIONS_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (!requiredRoles?.length && !requiredPermissions?.length) {
      return true;
    }

    const request = context.switchToHttp().getRequest<Request>();
    const user = request.user;
    if (!user) {
      throw new UnauthorizedException('Authentication is required.');
    }

    // Role-membership gate.
    if (requiredRoles?.length && !requiredRoles.some((role) => user.roles.includes(role))) {
      throw new ForbiddenException('You do not have the required role for this operation.');
    }

    const isStaff = user.roles.some((role) => role !== 'CUSTOMER');
    const needsMfa =
      requiredRoles?.some((role) => role !== 'CUSTOMER') ||
      requiredPermissions?.some((permission) => !MFA_EXEMPT_PERMISSIONS.has(permission));
    if (isStaff && needsMfa && !(user.mfaEnabled && user.sessionMfaVerified)) {
      throw new ForbiddenException(
        'Sign in with multi-factor authentication to use staff features.',
      );
    }

    // Permission gate: evaluated against the DB role_permissions matrix
    // (ADR-023), never from a stale JWT claim.
    if (requiredPermissions?.length) {
      const granted = await this.resolvePermissions(user.roles);
      for (const permission of requiredPermissions) {
        if (!granted.has(permission)) {
          throw new ForbiddenException('You do not have permission to perform this operation.');
        }
      }
    }

    return true;
  }

  private async resolvePermissions(roleIds: string[]): Promise<Set<string>> {
    if (roleIds.length === 0) {
      return new Set();
    }
    const assignments = await this.prisma.rolePermission.findMany({
      where: { roleId: { in: roleIds } },
      select: { permissionId: true },
    });
    return new Set(assignments.map((a) => a.permissionId));
  }
}

@Injectable()
export class RateLimitGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly redis: RedisService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const options = this.reflector.getAllAndOverride<RateLimitOptions | undefined>(RATE_LIMIT_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!options) {
      return true;
    }

    const request = context.switchToHttp().getRequest<Request>();
    const ip = request.ip || 'unknown';
    const bucket = `${request.baseUrl || ''}${request.route?.path ?? request.path}`;
    const key = `veyora:rl:${options.scope ?? 'default'}:${ip}:${bucket}`;
    const windowSeconds = options.windowSeconds;

    const client = this.redis.getClient();
    const count = await client.incr(key);
    if (count === 1) {
      await client.expire(key, windowSeconds);
    }
    if (count > options.limit) {
      throw new HttpException(
        'Too many requests. Please try again later.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    return true;
  }
}
