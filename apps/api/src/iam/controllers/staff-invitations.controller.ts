import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import { z } from 'zod';
import { createSuccessResponse } from '@veyora/contracts';
import type { Prisma } from '@veyora/database';
import { Permission, STAFF_ROLE_IDS, type TransactionalEmailDelivery } from '@veyora/types';
import { PrismaService } from '../../database/prisma.service';
import { RateLimit, RequirePermissions, RequirePublic } from '../decorators/auth.decorators';
import { BrowserWriteGuard } from '../guards/browser-write.guard';
import { IamCryptoService } from '../services/crypto.service';
import { MailerService } from '../services/email/mailer.service';
import { PasswordService, validatePasswordPolicy } from '../services/password.service';

const states = ['PENDING', 'EXPIRED', 'ACCEPTED', 'REVOKED'] as const;
const deliveryAction = 'STAFF_INVITATION_DELIVERY_RECORDED';
const hours = z.number().int().min(1).max(168).default(48);
const invitation = z.object({
  email: z.string().trim().toLowerCase().email().max(255),
  roleIds: z
    .array(
      z
        .enum(STAFF_ROLE_IDS)
        .refine(
          (role) => role !== 'SUPER_ADMIN',
          'Super Admin is assigned through the operator workflow.',
        ),
    )
    .min(1)
    .max(STAFF_ROLE_IDS.length)
    .refine((ids) => new Set(ids).size === ids.length),
  expiresInHours: hours,
});
const registration = z.object({
  token: z.string().min(32).max(150),
  firstName: z.string().trim().min(1).max(100),
  lastName: z.string().trim().min(1).max(100),
  password: z.string().max(128),
  phoneNumber: z
    .string()
    .trim()
    .regex(/^[+0-9 ()-]{7,30}$/)
    .optional(),
});
const filter = z.object({
  page: z.coerce.number().int().min(1).max(10000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  status: z.enum(states).optional(),
  roleId: z.enum(STAFF_ROLE_IDS).optional(),
  email: z.string().trim().max(255).optional(),
});
const userRef = { id: true, email: true, firstName: true, lastName: true } as const;
const fields = {
  id: true,
  email: true,
  expiresAt: true,
  acceptedAt: true,
  revokedAt: true,
  lastSentAt: true,
  createdAt: true,
  updatedAt: true,
  invitedBy: { select: userRef },
  acceptedBy: { select: userRef },
  roles: { select: { role: { select: { id: true, name: true, description: true } } } },
} satisfies Prisma.StaffInvitationSelect;
type Record = Prisma.StaffInvitationGetPayload<{ select: typeof fields }>;
function parse<T>(schema: z.ZodType<T, z.ZodTypeDef, unknown>, raw: unknown): T {
  const result = schema.safeParse(raw);
  if (!result.success)
    throw new BadRequestException(
      result.error.issues.map((issue) => issue.path.join('.') + ' ' + issue.message),
    );
  return result.data;
}
function view(row: Record) {
  return {
    ...row,
    roles: row.roles.map(({ role }) => role),
    status: row.acceptedAt
      ? 'ACCEPTED'
      : row.revokedAt
        ? 'REVOKED'
        : row.expiresAt <= new Date()
          ? 'EXPIRED'
          : 'PENDING',
  };
}

@Controller({ version: '1' })
@UseGuards(BrowserWriteGuard)
export class StaffInvitationsController {
  constructor(
    private readonly db: PrismaService,
    private readonly crypto: IamCryptoService,
    private readonly passwords: PasswordService,
    private readonly mailer: MailerService,
  ) {}

  @Get('admin/staff/roles')
  @RequirePermissions(Permission.USERS_MANAGE)
  async roles() {
    return createSuccessResponse(
      await this.db.role.findMany({
        where: { id: { in: STAFF_ROLE_IDS.filter((role) => role !== 'SUPER_ADMIN') } },
        select: { id: true, name: true, description: true },
        orderBy: { name: 'asc' },
      }),
    );
  }
  @Get('admin/staff/invitations')
  @RequirePermissions(Permission.USERS_MANAGE)
  async list(@Query() query: unknown) {
    const { page, limit, status, roleId, email } = parse(filter, query);
    const now = new Date();
    const dateFilter: Prisma.StaffInvitationWhereInput =
      status === 'ACCEPTED'
        ? { acceptedAt: { not: null } }
        : status === 'REVOKED'
          ? { revokedAt: { not: null } }
          : status
            ? {
                acceptedAt: null,
                revokedAt: null,
                expiresAt: status === 'EXPIRED' ? { lte: now } : { gt: now },
              }
            : {};
    const where: Prisma.StaffInvitationWhereInput = {
      ...dateFilter,
      ...(email ? { email: { contains: email, mode: 'insensitive' } } : {}),
      ...(roleId ? { roles: { some: { roleId } } } : {}),
    };
    const [total, rows] = await this.db.$transaction(
      [
        this.db.staffInvitation.count({ where }),
        this.db.staffInvitation.findMany({
          where,
          select: fields,
          orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
          skip: (page - 1) * limit,
          take: limit,
        }),
      ],
      { isolationLevel: 'RepeatableRead' },
    );
    return createSuccessResponse({
      data: rows.map(view),
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    });
  }
  @Get('admin/staff/invitations/:id')
  @RequirePermissions(Permission.USERS_MANAGE)
  async detail(@Param('id', ParseUUIDPipe) id: string) {
    const row = await this.db.staffInvitation.findUnique({ where: { id }, select: fields });
    if (!row) throw new NotFoundException('Invitation unavailable.');
    const event = await this.db.auditEvent.findFirst({
      where: {
        action: deliveryAction,
        resourceType: 'STAFF_INVITATION',
        resourceId: id,
        afterState: { path: ['attemptAt'], equals: row.lastSentAt.toISOString() },
      },
      select: { afterState: true },
    });
    const state = event?.afterState;
    const delivery =
      state && typeof state === 'object' && 'delivery' in state ? state.delivery : null;
    return createSuccessResponse({ ...view(row), emailDelivery: delivery });
  }
  @Post('admin/staff/invitations')
  @RequirePermissions(Permission.USERS_MANAGE)
  @RateLimit({ limit: 10, windowSeconds: 60, scope: 'staff-invitations' })
  async create(@Body() raw: unknown, @Req() req: Request) {
    const input = parse(invitation, raw);
    const token = this.crypto.generateOpaqueToken();
    const row = await this.db.$transaction(
      async (tx) => {
        const now = new Date();
        if (await tx.user.findUnique({ where: { email: input.email }, select: { id: true } }))
          throw new ConflictException('This email already belongs to an account.');
        const retired = await tx.staffInvitation.updateManyAndReturn({
          where: { email: input.email, acceptedAt: null, revokedAt: null, expiresAt: { lte: now } },
          data: { revokedAt: now },
          select: { id: true },
        });
        if (retired.length) {
          await tx.auditEvent.createMany({
            data: retired.map(({ id }) => this.auditFields(req, id, 'STAFF_INVITATION_RETIRED')),
          });
        }
        const created = await tx.staffInvitation.create({
          data: {
            email: input.email,
            tokenHash: this.crypto.hashToken(token),
            invitedByUserId: req.user!.id,
            expiresAt: new Date(now.getTime() + input.expiresInHours * 3600000),
            roles: { create: input.roleIds.map((roleId) => ({ roleId })) },
          },
          select: fields,
        });
        await this.audit(tx, req, created.id, 'STAFF_INVITATION_CREATED');
        return created;
      },
      { timeout: 10000 },
    );
    const emailDelivery = await this.deliver(row, token, req);
    return createSuccessResponse(
      { ...view(row), emailDispatched: emailDelivery !== 'retry-required', emailDelivery },
      'Invitation saved.',
      201,
    );
  }
  @Post('admin/staff/invitations/:id/resend')
  @RequirePermissions(Permission.USERS_MANAGE)
  @RateLimit({ limit: 10, windowSeconds: 60, scope: 'staff-invitation-resend' })
  async resend(@Param('id', ParseUUIDPipe) id: string, @Body() raw: unknown, @Req() req: Request) {
    const { expiresInHours } = parse(z.object({ expiresInHours: hours }), raw);
    const token = this.crypto.generateOpaqueToken();
    const row = await this.db.$transaction(async (tx) => {
      const now = new Date();
      const result = await tx.staffInvitation.updateMany({
        where: {
          id,
          acceptedAt: null,
          revokedAt: null,
          lastSentAt: { lt: new Date(now.getTime() - 30000) },
        },
        data: {
          tokenHash: this.crypto.hashToken(token),
          expiresAt: new Date(now.getTime() + expiresInHours * 3600000),
          lastSentAt: now,
        },
      });
      if (!result.count)
        throw new ConflictException(
          'Invitation is unavailable or was sent in the last 30 seconds.',
        );
      await this.audit(tx, req, id, 'STAFF_INVITATION_RESENT');
      return tx.staffInvitation.findUniqueOrThrow({ where: { id }, select: fields });
    });
    const emailDelivery = await this.deliver(row, token, req);
    return createSuccessResponse(
      { ...view(row), emailDispatched: emailDelivery !== 'retry-required', emailDelivery },
      'Invitation updated.',
      201,
    );
  }
  @Post('admin/staff/invitations/:id/revoke')
  @RequirePermissions(Permission.USERS_MANAGE)
  async revoke(@Param('id', ParseUUIDPipe) id: string, @Req() req: Request) {
    const row = await this.db.$transaction(async (tx) => {
      const change = await tx.staffInvitation.updateMany({
        where: { id, acceptedAt: null, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      if (!change.count) throw new ConflictException('Invitation cannot be revoked.');
      await this.audit(tx, req, id, 'STAFF_INVITATION_REVOKED');
      return tx.staffInvitation.findUniqueOrThrow({ where: { id }, select: fields });
    });
    return createSuccessResponse(view(row), 'Invitation revoked.', 201);
  }
  @Post('staff/invitations/accept')
  @RequirePublic()
  @RateLimit({ limit: 8, windowSeconds: 60, scope: 'staff-invitation-accept' })
  async accept(@Body() raw: unknown, @Req() req: Request) {
    const { token, password, ...profile } = parse(registration, raw);
    const policy = validatePasswordPolicy(password);
    if (!policy.valid) throw new BadRequestException(policy.violations);
    const tokenHash = this.crypto.hashToken(token);
    const passwordHash = await this.passwords.hash(password);
    const result = await this.db.$transaction(async (tx) => {
      const row = await tx.staffInvitation.findUnique({ where: { tokenHash }, select: fields });
      if (
        !row ||
        !row.roles.length ||
        row.roles.some(
          ({ role }) => role.id === 'SUPER_ADMIN' || !STAFF_ROLE_IDS.some((id) => id === role.id),
        )
      )
        throw new BadRequestException('Invitation is invalid or expired.');
      const now = new Date();
      if (row.acceptedAt || row.revokedAt || row.expiresAt <= now)
        throw new BadRequestException('Invitation is invalid or expired.');
      const user = await tx.user.create({
        data: {
          ...profile,
          email: row.email,
          passwordHash,
          isEmailVerified: true,
          roles: { create: row.roles.map(({ role }) => ({ roleId: role.id })) },
        },
        select: { id: true, email: true },
      });
      const consumed = await tx.staffInvitation.updateMany({
        where: { id: row.id, tokenHash, acceptedAt: null, revokedAt: null, expiresAt: { gt: now } },
        data: { acceptedAt: now, acceptedByUserId: user.id },
      });
      if (!consumed.count) throw new BadRequestException('Invitation is invalid or expired.');
      await this.audit(tx, req, row.id, 'STAFF_INVITATION_ACCEPTED', user.id);
      return {
        userId: user.id,
        email: user.email,
        roles: row.roles.map(({ role }) => role),
        mfaRequired: true,
        requiresLogin: true,
      };
    });
    return createSuccessResponse(result, 'Staff account created. Sign in and enroll MFA.', 201);
  }
  private audit(
    tx: Prisma.TransactionClient,
    req: Request,
    id: string,
    action: string,
    actorId = req.user!.id,
  ) {
    return tx.auditEvent.create({ data: this.auditFields(req, id, action, actorId) });
  }
  private auditFields(req: Request, id: string, action: string, actorId = req.user!.id) {
    return {
      actorId,
      actorType: 'USER',
      action,
      resourceType: 'STAFF_INVITATION',
      resourceId: id,
      correlationId: req.correlationId ?? id,
    };
  }
  private async deliver(
    row: Record,
    token: string,
    req: Request,
  ): Promise<TransactionalEmailDelivery> {
    let delivery: TransactionalEmailDelivery;
    try {
      await this.mailer.sendStaffInvitationEmail(row.email, token);
      delivery = this.mailer.getAdapter().name === 'smtp' ? 'smtp-accepted' : 'local-mail-file';
    } catch {
      delivery = 'retry-required';
    }
    await this.db.auditEvent.create({
      data: {
        ...this.auditFields(req, row.id, deliveryAction),
        afterState: { attemptAt: row.lastSentAt.toISOString(), delivery },
      },
    });
    return delivery;
  }
}
