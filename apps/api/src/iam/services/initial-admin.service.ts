import { ConflictException, ForbiddenException, Injectable } from '@nestjs/common';
import { Role } from '@veyora/types';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../../database/prisma.service';
import { RequestContextService } from '../context/request-context.service';
import type { AuthenticatedUser } from '../guards/auth.guards';

export const bootstrapAction = 'INITIAL_ADMIN_PROVISIONED';

@Injectable()
export class InitialAdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly requestContext: RequestContextService,
  ) {}

  async assign(user: Pick<AuthenticatedUser, 'id' | 'email' | 'sessionId'>): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      // The operator CLI takes this same lock and checks the same audit event.
      const roles = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM public.roles WHERE id = ${Role.SUPER_ADMIN} FOR UPDATE
      `;
      if (roles.length !== 1) throw new ConflictException('Administrator setup is unavailable.');
      if (
        (await tx.auditEvent.findFirst({
          where: { action: bootstrapAction },
          select: { id: true },
        })) ||
        (await tx.userRole.findFirst({
          where: { roleId: Role.SUPER_ADMIN },
          select: { userId: true },
        }))
      )
        throw new ConflictException('Initial administrator setup has already been completed.');

      const accounts = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM public.users
        WHERE id = ${user.id}::uuid AND email = ${user.email}
          AND is_active AND is_email_verified AND mfa_enabled
          AND mfa_secret IS NOT NULL AND deleted_at IS NULL
        FOR UPDATE
      `;
      const sessions = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM public.user_sessions
        WHERE id = ${user.sessionId}::uuid AND user_id = ${user.id}::uuid
          AND revoked_at IS NULL AND expires_at > now() AND mfa_verified_at IS NOT NULL
        FOR UPDATE
      `;
      if (accounts.length !== 1 || sessions.length !== 1) {
        throw new ForbiddenException('Sign in again with two-factor authentication.');
      }

      await tx.userRole.create({ data: { userId: user.id, roleId: Role.SUPER_ADMIN } });
      await tx.userSession.updateMany({
        where: { userId: user.id, revokedAt: null },
        data: { revokedAt: new Date(), revokedReason: 'ROLE_CHANGED' },
      });
      await tx.auditEvent.create({
        data: {
          actorId: user.id,
          actorType: 'USER',
          action: bootstrapAction,
          resourceType: 'USER',
          resourceId: user.id,
          correlationId: this.requestContext.get()?.correlationId ?? randomUUID(),
          afterState: { role: Role.SUPER_ADMIN, source: 'local-operator-browser' },
        },
      });
    });
  }
}
