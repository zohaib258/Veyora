/**
 * Veyora Session Service (ADR-024)
 * One row per issued refresh token; only SHA-256 hashes are persisted.
 * Rotation and reuse detection are transactional:
 *  - Rotate: conditionally consume the current row (revoked_at guard), link
 *    `replaced_by_id` to the successor, insert the successor — all in ONE tx.
 *  - Reuse: presenting an already-revoked token revokes the entire family.
 */

import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../../database/prisma.service';
import { AuditService } from './audit.service';
import { IamCryptoService } from './crypto.service';
import { IAM_TOKEN_CONSTANTS, SESSION_REVOCATION_REASONS } from '../iam.constants';

export interface SessionCreateInput {
  mfaVerifiedAt?: Date;
  userId: string;
  ipAddress?: string;
  userAgent?: string;
}

export interface SessionRecord {
  id: string;
  userId: string;
  familyId: string;
  expiresAt: Date;
  createdAt: Date;
  lastUsedAt: Date | null;
  revokedAt: Date | null;
  revokedReason: string | null;
  replacedById: string | null;
  ipAddress: string | null;
  userAgent: string | null;
}

export type RotationResult =
  | { outcome: 'rotated'; session: SessionRecord; rawToken: string }
  | { outcome: 'reuse_detected'; familyId: string }
  | { outcome: 'invalid' }
  | { outcome: 'expired' };

@Injectable()
export class SessionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly crypto: IamCryptoService,
    private readonly audit: AuditService,
  ) {}

  /** Issues a new refresh-token family root and returns the raw token once. */
  async createSession(
    input: SessionCreateInput,
  ): Promise<{ session: SessionRecord; rawToken: string }> {
    const rawToken = this.crypto.generateOpaqueToken();
    const tokenHash = this.crypto.hashToken(rawToken);
    const sessionId = randomUUID();
    // family_id equals the family root's own id (single insert, no self-FK).
    const session = await this.prisma.userSession.create({
      data: {
        id: sessionId,
        userId: input.userId,
        familyId: sessionId,
        mfaVerifiedAt: input.mfaVerifiedAt,
        tokenHash,
        expiresAt: new Date(Date.now() + IAM_TOKEN_CONSTANTS.REFRESH_TOKEN_TTL_MS),
        ipAddress: input.ipAddress,
        userAgent: input.userAgent,
      },
    });
    return { session, rawToken };
  }

  /**
   * Validates and rotates the presented refresh token inside one transaction.
   * Concurrency-safe: the consume step is a conditional update guarded by
   * `revoked_at IS NULL`; a losing concurrent caller triggers reuse handling.
   */
  async rotate(
    rawToken: string,
    meta: { ipAddress?: string; userAgent?: string },
  ): Promise<RotationResult> {
    const tokenHash = this.crypto.hashToken(rawToken);

    const existing = await this.prisma.userSession.findUnique({ where: { tokenHash } });
    if (!existing) {
      return { outcome: 'invalid' };
    }
    if (existing.revokedAt) {
      // Reuse of a rotated/revoked token: burn the whole family.
      await this.revokeFamily(existing.familyId, SESSION_REVOCATION_REASONS.REUSE_DETECTED);
      return { outcome: 'reuse_detected', familyId: existing.familyId };
    }
    if (existing.expiresAt.getTime() <= Date.now()) {
      await this.prisma.userSession.update({
        where: { id: existing.id },
        data: { revokedAt: new Date(), revokedReason: SESSION_REVOCATION_REASONS.EXPIRED },
      });
      return { outcome: 'expired' };
    }

    const rawSuccessor = this.crypto.generateOpaqueToken();
    const successorHash = this.crypto.hashToken(rawSuccessor);
    const now = new Date();

    const successor = await this.prisma.$transaction(async (tx) => {
      // Conditional single-use consume: only one concurrent caller wins.
      const consumed = await tx.userSession.updateMany({
        where: { id: existing.id, revokedAt: null },
        data: { revokedAt: now, revokedReason: SESSION_REVOCATION_REASONS.ROTATED },
      });
      if (consumed.count !== 1) {
        return null; // Lost the race: caller is attempting reuse of a consumed token.
      }
      return tx.userSession.create({
        data: {
          userId: existing.userId,
          familyId: existing.familyId,
          mfaVerifiedAt: existing.mfaVerifiedAt,
          tokenHash: successorHash,
          expiresAt: new Date(Date.now() + IAM_TOKEN_CONSTANTS.REFRESH_TOKEN_TTL_MS),
          lastUsedAt: now,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        },
      });
    });

    if (!successor) {
      await this.revokeFamily(existing.familyId, SESSION_REVOCATION_REASONS.REUSE_DETECTED);
      return { outcome: 'reuse_detected', familyId: existing.familyId };
    }

    await this.prisma.userSession.update({
      where: { id: existing.id },
      data: { replacedById: successor.id, lastUsedAt: now },
    });

    return { outcome: 'rotated', session: successor, rawToken: rawSuccessor };
  }

  /**
   * Acknowledges a successful rotation only while the successor is still active.
   * The conditional update serializes with `revokeFamily`: if another request
   * already burned the family, this returns false and the refresh must fail
   * rather than report a misleading success.
   */
  async touchIfActive(sessionId: string): Promise<boolean> {
    const result = await this.prisma.userSession.updateMany({
      where: { id: sessionId, revokedAt: null, expiresAt: { gt: new Date() } },
      data: { lastUsedAt: new Date() },
    });
    return result.count === 1;
  }

  /** Revokes one session if it is still active. Returns true when this call revoked it. */
  async revoke(sessionId: string, reason: string): Promise<boolean> {
    const result = await this.prisma.userSession.updateMany({
      where: { id: sessionId, revokedAt: null },
      data: { revokedAt: new Date(), revokedReason: reason },
    });
    return result.count === 1;
  }

  /** Revokes every active session in a family (reuse containment). */
  async revokeFamily(familyId: string, reason: string): Promise<number> {
    const result = await this.prisma.userSession.updateMany({
      where: { familyId, revokedAt: null },
      data: { revokedAt: new Date(), revokedReason: reason },
    });
    // Only record a reuse event when this call actually contained a live
    // family. Replaying an already-dead cookie is still rejected, but it must
    // not generate a fresh "reuse detected" audit row on every page load.
    if (reason === SESSION_REVOCATION_REASONS.REUSE_DETECTED && result.count > 0) {
      await this.audit.record({
        actorType: 'SYSTEM',
        action: 'REFRESH_TOKEN_REUSE_DETECTED',
        resourceType: 'USER_SESSION_FAMILY',
        resourceId: familyId,
        afterState: { action: 'family_revoked', revokedSessions: result.count },
      });
    }
    return result.count;
  }

  /** Revokes all active sessions of a user except `exceptSessionId`. */
  async revokeAllForUser(
    userId: string,
    reason: string,
    exceptSessionId?: string,
  ): Promise<number> {
    const result = await this.prisma.userSession.updateMany({
      where: {
        userId,
        revokedAt: null,
        ...(exceptSessionId ? { id: { not: exceptSessionId } } : {}),
      },
      data: { revokedAt: new Date(), revokedReason: reason },
    });
    return result.count;
  }

  /** Lists active (non-revoked, non-expired) sessions of a user. */
  async listActiveForUser(userId: string): Promise<SessionRecord[]> {
    const now = new Date();
    const sessions = await this.prisma.userSession.findMany({
      where: { userId, revokedAt: null, expiresAt: { gt: now } },
      orderBy: { createdAt: 'desc' },
    });
    return sessions;
  }

  findSessionByHash(tokenHash: string) {
    return this.prisma.userSession.findUnique({ where: { tokenHash } });
  }
}
