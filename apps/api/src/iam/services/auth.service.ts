/**
 * Veyora Authentication Service (Phase 3, ADR-024)
 * Registration, login (lockout + MFA challenge), refresh rotation with reuse
 * detection, logout, email verification, forgot/reset/change password.
 * All security-sensitive actions are audited; tokens are never logged.
 */

import {
  Injectable,
  UnauthorizedException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { isStaffRoleId } from '@veyora/types';
import { PrismaService } from '../../database/prisma.service';
import { RequestContextService } from '../context/request-context.service';
import { AuditService } from './audit.service';
import { IamCryptoService } from './crypto.service';
import { MailerService } from './email/mailer.service';
import { MfaService } from './mfa.service';
import { PasswordService } from './password.service';
import { SessionService, type RotationResult } from './session.service';
import { TokenService } from './token.service';
import {
  IAM_TOKEN_CONSTANTS,
  LOCKOUT_POLICY,
  SESSION_REVOCATION_REASONS,
  USER_TOKEN_TYPES,
} from '../iam.constants';

export interface RegisterInput {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  phoneNumber?: string;
}

export interface LoginMeta {
  ipAddress?: string;
  userAgent?: string;
}

export type LoginResult =
  | {
      outcome: 'authenticated';
      accessToken: string;
      refreshToken: string;
      sessionId: string;
      user: SafeUser;
    }
  | { outcome: 'mfa_required'; challengeToken: string };

export interface SafeUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  phoneNumber: string | null;
  isEmailVerified: boolean;
  mfaEnabled: boolean;
  roles: string[];
}

/** Full internal user shape used by the auth flows. */
export type AuthUser = SafeUser & {
  passwordHash: string;
  isActive: boolean;
  deletedAt: Date | null;
  lockedUntil: Date | null;
  failedLoginAttempts: number;
};

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sessions: SessionService,
    private readonly tokens: TokenService,
    private readonly passwords: PasswordService,
    private readonly crypto: IamCryptoService,
    private readonly mailer: MailerService,
    private readonly mfa: MfaService,
    private readonly audit: AuditService,
    private readonly requestContext: RequestContextService,
  ) {}

  // --- Registration ----------------------------------------------------------

  async register(input: RegisterInput): Promise<{
    userId: string;
    requiresEmailVerification: true;
    verificationDelivery: 'smtp-accepted' | 'local-mail-file' | 'retry-required';
  }> {
    const email = input.email.trim().toLowerCase();
    const existing = await this.prisma.user.findUnique({ where: { email }, select: { id: true } });
    if (existing) {
      throw new ConflictException('An account with this email already exists.');
    }

    const passwordHash = await this.passwords.hash(input.password);
    const user = await this.prisma.user.create({
      data: {
        email,
        passwordHash,
        firstName: input.firstName.trim(),
        lastName: input.lastName.trim(),
        phoneNumber: input.phoneNumber,
        roles: { create: [{ roleId: 'CUSTOMER' }] },
      },
    });

    await this.audit.record({
      actorType: 'USER',
      actorId: user.id,
      action: 'USER_REGISTERED',
      resourceType: 'USER',
      resourceId: user.id,
      afterState: { email, roles: ['CUSTOMER'] },
    });

    const registration = { userId: user.id, requiresEmailVerification: true as const };
    const delivered = await this.issueEmailVerification(user.id, user.email);
    if (!delivered) return { ...registration, verificationDelivery: 'retry-required' };
    return {
      ...registration,
      verificationDelivery:
        this.mailer.getAdapter().name === 'smtp' ? 'smtp-accepted' : 'local-mail-file',
    };
  }

  // --- Login ------------------------------------------------------------------

  async login(
    email: string,
    password: string,
    meta: LoginMeta,
    audience: 'customer' | 'staff' = 'customer',
  ): Promise<LoginResult> {
    const normalizedEmail = email.trim().toLowerCase();
    const record = await this.prisma.user.findUnique({
      where: { email: normalizedEmail },
      include: { roles: { include: { role: true } } },
    });
    const user = record
      ? ({ ...record, roles: record.roles.map((ur) => ur.role.id) } as AuthUser)
      : undefined;

    // Equalize timing for unknown accounts (enumeration resistance).
    const passwordHash =
      user?.passwordHash ??
      (
        await this.prisma.user.findFirst({
          select: { passwordHash: true },
          where: { id: '00000000-0000-0000-0000-000000000000' },
        })
      )?.passwordHash ??
      '$argon2id$invalid-placeholder$';
    const passwordValid = await this.passwords.verify(passwordHash, password);

    if (!user || !passwordValid) {
      if (user) {
        await this.registerFailedAttempt(user.id, user.failedLoginAttempts);
      }
      throw new UnauthorizedException('Invalid email or password.');
    }

    if (user.deletedAt) {
      throw new UnauthorizedException('Invalid email or password.');
    }
    if (!user.isActive) {
      throw new ForbiddenException(
        'This account has been suspended. Contact support for assistance.',
      );
    }
    if (user.lockedUntil && user.lockedUntil.getTime() > Date.now()) {
      throw new ForbiddenException(
        'This account is temporarily locked due to repeated failed sign-in attempts.',
      );
    }

    if (audience === 'staff' && (!user.isEmailVerified || !user.roles.some(isStaffRoleId))) {
      throw new ForbiddenException('A verified staff invitation or staff role is required.');
    }

    if (user.failedLoginAttempts > 0) {
      await this.prisma.user.update({
        where: { id: user.id },
        data: { failedLoginAttempts: 0, lockedUntil: null },
      });
    }

    await this.audit.record({
      actorType: 'USER',
      actorId: user.id,
      action: 'LOGIN_PASSWORD_VERIFIED',
      resourceType: 'USER',
      resourceId: user.id,
    });

    if (user.mfaEnabled) {
      // Short-lived challenge token: proves password knowledge only; grants
      // nothing until a valid TOTP code is presented (ADR-025).
      return {
        outcome: 'mfa_required',
        challengeToken: this.tokens.signMfaChallengeToken(user.id),
      };
    }

    return this.issueTokensForUser(user, meta);
  }

  async completeMfaLogin(
    challengeToken: string,
    code: string,
    meta: LoginMeta,
  ): Promise<LoginResult> {
    let payload;
    try {
      payload = this.tokens.verifyMfaChallengeToken(challengeToken);
    } catch {
      throw new UnauthorizedException('MFA challenge expired. Please sign in again.');
    }
    const valid = await this.mfa.verifyCode(payload.sub, code);
    if (!valid) {
      await this.audit.record({
        actorType: 'USER',
        actorId: payload.sub,
        action: 'LOGIN_MFA_FAILED',
        resourceType: 'USER',
        resourceId: payload.sub,
      });
      throw new UnauthorizedException('Invalid MFA code.');
    }
    const user = await this.loadUserWithRoles(payload.sub);
    if (!user || user.deletedAt || !user.isActive) {
      throw new UnauthorizedException('Account is not available.');
    }
    await this.audit.record({
      actorType: 'USER',
      actorId: user.id,
      action: 'LOGIN_MFA_SUCCESS',
      resourceType: 'USER',
      resourceId: user.id,
    });
    return this.issueTokensForUser(user, meta, new Date());
  }

  // --- Refresh / logout ---------------------------------------------------------

  async refresh(
    rawToken: string,
    meta: LoginMeta,
  ): Promise<{ accessToken: string; refreshToken: string; sessionId: string; user: SafeUser }> {
    const rotation: RotationResult = await this.sessions.rotate(rawToken, meta);

    if (rotation.outcome === 'reuse_detected') {
      // SessionService already revoked the family and recorded the audit event.
      throw new UnauthorizedException('Session is no longer valid. Please sign in again.');
    }
    if (rotation.outcome === 'invalid') {
      throw new UnauthorizedException('Session is no longer valid. Please sign in again.');
    }
    if (rotation.outcome === 'expired') {
      throw new UnauthorizedException('Session expired. Please sign in again.');
    }

    const user = await this.loadUserWithRoles(rotation.session.userId);
    if (!user || user.deletedAt || !user.isActive) {
      await this.sessions.revoke(rotation.session.id, SESSION_REVOCATION_REASONS.USER_REVOKED);
      throw new UnauthorizedException('Account is not available.');
    }

    // A concurrent reuse detection may have burned the family after the
    // rotation transaction committed. Do not sign a token or record a
    // successful refresh for a successor that is already revoked.
    const successorActive = await this.sessions.touchIfActive(rotation.session.id);
    if (!successorActive) {
      throw new UnauthorizedException('Session is no longer valid. Please sign in again.');
    }

    const accessToken = this.tokens.signAccessToken({
      sub: user.id,
      sid: rotation.session.id,
      roles: user.roles,
    });

    await this.audit.record({
      actorType: 'SYSTEM',
      action: 'SESSION_REFRESHED',
      resourceType: 'USER_SESSION',
      resourceId: rotation.session.id,
    });

    return { accessToken, refreshToken: rotation.rawToken, sessionId: rotation.session.id, user };
  }

  async logout(rawToken: string | undefined): Promise<void> {
    if (!rawToken) return;
    const tokenHash = this.crypto.hashToken(rawToken);
    const session = await this.sessions.findSessionByHash(tokenHash);
    if (session && !session.revokedAt) {
      await this.sessions.revoke(session.id, SESSION_REVOCATION_REASONS.LOGOUT);
      await this.audit.record({
        actorType: 'USER',
        actorId: session.userId,
        action: 'SESSION_LOGOUT',
        resourceType: 'USER_SESSION',
        resourceId: session.id,
      });
    }
  }

  // --- Email verification ------------------------------------------------------

  async issueEmailVerification(userId: string, email: string): Promise<boolean> {
    const rawToken = await this.createOneTimeToken(
      userId,
      USER_TOKEN_TYPES.EMAIL_VERIFICATION,
      IAM_TOKEN_CONSTANTS.EMAIL_VERIFICATION_TTL_MS,
    );
    try {
      await this.mailer.sendVerificationEmail(email, rawToken);
      return true;
    } catch {
      await this.audit.record({
        actorType: 'SYSTEM',
        action: 'EMAIL_VERIFICATION_DELIVERY_FAILED',
        resourceType: 'USER',
        resourceId: userId,
      });
      return false;
    }
  }

  async resendVerification(email: string): Promise<void> {
    // Enumeration-resistant: identical response whether or not the account exists.
    const user = await this.prisma.user.findUnique({
      where: { email: email.trim().toLowerCase() },
    });
    if (user && !user.deletedAt && user.isActive && !user.isEmailVerified) {
      if (!(await this.issueEmailVerification(user.id, user.email))) return;
      await this.audit.record({
        actorType: 'USER',
        actorId: user.id,
        action: 'EMAIL_VERIFICATION_RESENT',
        resourceType: 'USER',
        resourceId: user.id,
      });
    }
  }

  async verifyEmail(rawToken: string): Promise<void> {
    const record = await this.consumeOneTimeToken(rawToken, USER_TOKEN_TYPES.EMAIL_VERIFICATION);
    if (!record) {
      throw new UnauthorizedException('This verification link is invalid or has expired.');
    }
    await this.prisma.user.update({
      where: { id: record.userId },
      data: { isEmailVerified: true },
    });
    await this.audit.record({
      actorType: 'USER',
      actorId: record.userId,
      action: 'EMAIL_VERIFIED',
      resourceType: 'USER',
      resourceId: record.userId,
    });
  }

  // --- Password reset / change -------------------------------------------------

  async forgotPassword(email: string): Promise<void> {
    // Enumeration-resistant: constant response regardless of account existence.
    const user = await this.prisma.user.findUnique({
      where: { email: email.trim().toLowerCase() },
    });
    if (user && !user.deletedAt && user.isActive) {
      const rawToken = await this.createOneTimeToken(
        user.id,
        USER_TOKEN_TYPES.PASSWORD_RESET,
        IAM_TOKEN_CONSTANTS.PASSWORD_RESET_TTL_MS,
      );
      try {
        await this.mailer.sendPasswordResetEmail(user.email, rawToken);
      } catch {
        await this.audit.record({
          actorType: 'SYSTEM',
          action: 'PASSWORD_RESET_DELIVERY_FAILED',
          resourceType: 'USER',
          resourceId: user.id,
        });
        return;
      }
      await this.audit.record({
        actorType: 'USER',
        actorId: user.id,
        action: 'PASSWORD_RESET_REQUESTED',
        resourceType: 'USER',
        resourceId: user.id,
      });
    }
  }

  async resetPassword(rawToken: string, newPassword: string): Promise<void> {
    const record = await this.consumeOneTimeToken(rawToken, USER_TOKEN_TYPES.PASSWORD_RESET);
    if (!record) {
      throw new UnauthorizedException('This password reset link is invalid or has expired.');
    }
    const passwordHash = await this.passwords.hash(newPassword);
    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: record.userId },
        data: { passwordHash, failedLoginAttempts: 0, lockedUntil: null },
      }),
      // Session revocation joins the same transaction as the credential change.
      this.prisma.userSession.updateMany({
        where: { userId: record.userId, revokedAt: null },
        data: { revokedAt: new Date(), revokedReason: SESSION_REVOCATION_REASONS.PASSWORD_CHANGED },
      }),
    ]);
    await this.audit.record({
      actorType: 'USER',
      actorId: record.userId,
      action: 'PASSWORD_RESET_COMPLETED',
      resourceType: 'USER',
      resourceId: record.userId,
      afterState: { sessionsRevoked: 'all' },
    });
  }

  async changePassword(
    userId: string,
    currentPassword: string,
    newPassword: string,
  ): Promise<void> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || user.deletedAt) {
      throw new UnauthorizedException('Account is not available.');
    }
    const valid = await this.passwords.verify(user.passwordHash, currentPassword);
    if (!valid) {
      throw new UnauthorizedException('Current password is incorrect.');
    }
    const passwordHash = await this.passwords.hash(newPassword);
    const ctx = this.requestContext.get();
    await this.prisma.$transaction([
      this.prisma.user.update({ where: { id: userId }, data: { passwordHash } }),
      this.prisma.userSession.updateMany({
        where: {
          userId,
          revokedAt: null,
          ...(ctx?.sessionId ? { id: { not: ctx.sessionId } } : {}),
        },
        data: { revokedAt: new Date(), revokedReason: SESSION_REVOCATION_REASONS.PASSWORD_CHANGED },
      }),
    ]);
    await this.audit.record({
      actorType: 'USER',
      actorId: userId,
      action: 'PASSWORD_CHANGED',
      resourceType: 'USER',
      resourceId: userId,
      afterState: { sessionsRevoked: 'all-others' },
    });
  }

  // --- Lockout -------------------------------------------------------------------

  private async registerFailedAttempt(userId: string, currentAttempts: number): Promise<void> {
    const attempts = currentAttempts + 1;
    const shouldLock = attempts >= LOCKOUT_POLICY.MAX_FAILED_ATTEMPTS;
    await this.prisma.user.update({
      where: { id: userId },
      data: {
        failedLoginAttempts: attempts,
        ...(shouldLock
          ? { lockedUntil: new Date(Date.now() + LOCKOUT_POLICY.LOCK_MINUTES * 60 * 1000) }
          : {}),
      },
    });
    await this.audit.record({
      actorType: 'SYSTEM',
      actorId: userId,
      action: shouldLock ? 'ACCOUNT_LOCKED' : 'LOGIN_FAILED',
      resourceType: 'USER',
      resourceId: userId,
      afterState: { attempts, locked: shouldLock },
    });
  }

  // --- One-time token helpers ------------------------------------------------------

  private async createOneTimeToken(userId: string, type: string, ttlMs: number): Promise<string> {
    const rawToken = this.crypto.generateOpaqueToken();
    const tokenHash = this.crypto.hashToken(rawToken);
    const now = new Date();
    await this.prisma.$transaction([
      // Invalidate previous unconsumed tokens of the same type for this user.
      this.prisma.userToken.updateMany({
        where: { userId, type, consumedAt: null, invalidatedAt: null },
        data: { invalidatedAt: now },
      }),
      this.prisma.userToken.create({
        data: { userId, type, tokenHash, expiresAt: new Date(Date.now() + ttlMs) },
      }),
    ]);
    return rawToken;
  }

  /**
   * One-time consumption inside a transaction: only the first caller marking
   * `consumed_at` wins; concurrent use of the same token is rejected.
   */
  private async consumeOneTimeToken(
    rawToken: string,
    type: string,
  ): Promise<{ userId: string; id: string } | null> {
    const tokenHash = this.crypto.hashToken(rawToken);
    return this.prisma.$transaction(async (tx) => {
      const record = await tx.userToken.findUnique({ where: { tokenHash } });
      if (!record || record.type !== type) return null;
      const now = new Date();
      if (
        record.consumedAt ||
        record.invalidatedAt ||
        record.expiresAt.getTime() <= now.getTime()
      ) {
        return null;
      }
      const consumed = await tx.userToken.updateMany({
        where: { id: record.id, consumedAt: null, invalidatedAt: null },
        data: { consumedAt: now },
      });
      if (consumed.count !== 1) return null;
      return { userId: record.userId, id: record.id };
    });
  }

  // --- Helpers ---------------------------------------------------------------------

  private async issueTokensForUser(
    user: AuthUser,
    meta: LoginMeta,
    mfaVerifiedAt?: Date,
  ): Promise<LoginResult> {
    const { session, rawToken } = await this.sessions.createSession({
      mfaVerifiedAt,
      userId: user.id,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });
    const accessToken = this.tokens.signAccessToken({
      sub: user.id,
      sid: session.id,
      roles: user.roles,
    });
    return {
      outcome: 'authenticated',
      accessToken,
      refreshToken: rawToken,
      sessionId: session.id,
      user,
    };
  }

  private async loadUserWithRoles(userId: string): Promise<AuthUser | null> {
    const record = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { roles: { include: { role: true } } },
    });
    if (!record) return null;
    const { roles: userRoles, ...rest } = record;
    void userRoles;
    return {
      ...rest,
      roles: userRoles.map((ur) => ur.role.id),
    } as AuthUser;
  }
}
