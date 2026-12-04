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
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { createSuccessResponse } from '@veyora/contracts';
import type { Prisma } from '@veyora/database';
import { Permission, STAFF_ROLE_IDS } from '@veyora/types';
import type { Request } from 'express';
import { z } from 'zod';
import { PrismaService } from '../../database/prisma.service';
import { RequirePermissions } from '../decorators/auth.decorators';
import { BrowserWriteGuard } from '../guards/browser-write.guard';

const staffIds = [...STAFF_ROLE_IDS];
const staffScope = { deletedAt: null, roles: { some: { roleId: { in: staffIds } } } };
const flag = z
  .enum(['true', 'false'])
  .transform((value) => value === 'true')
  .optional();
const listInput = z.object({
  page: z.coerce.number().int().min(1).max(10000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  roleId: z.enum(STAFF_ROLE_IDS).optional(),
  isActive: flag,
  mfaEnabled: flag,
  q: z.string().trim().max(100).optional(),
});
const roleInput = z.object({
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
});
function selection() {
  return {
    id: true,
    email: true,
    firstName: true,
    lastName: true,
    phoneNumber: true,
    isActive: true,
    isEmailVerified: true,
    mfaEnabled: true,
    lastLoginAt: true,
    createdAt: true,
    updatedAt: true,
    roles: { select: { role: { select: { id: true, name: true, description: true } } } },
    _count: { select: { sessions: { where: { revokedAt: null, expiresAt: { gt: new Date() } } } } },
  } satisfies Prisma.UserSelect;
}
type StaffRecord = Prisma.UserGetPayload<{ select: ReturnType<typeof selection> }>;
function view({ _count, roles, ...record }: StaffRecord) {
  return { ...record, roles: roles.map(({ role }) => role), activeSessionCount: _count.sessions };
}

@Controller({ path: 'admin/staff', version: '1' })
@RequirePermissions(Permission.USERS_MANAGE)
@UseGuards(BrowserWriteGuard)
export class StaffController {
  constructor(private readonly db: PrismaService) {}

  @Get()
  async list(@Query() query: unknown) {
    const parsed = listInput.safeParse(query);
    if (!parsed.success) throw new BadRequestException('Invalid staff filters.');
    const { page, limit, roleId, isActive, mfaEnabled, q } = parsed.data;
    const search = { contains: q, mode: 'insensitive' as const };
    const where: Prisma.UserWhereInput = {
      ...staffScope,
      isActive,
      mfaEnabled,
      ...(roleId ? { roles: { some: { roleId } } } : {}),
      ...(q ? { OR: [{ email: search }, { firstName: search }, { lastName: search }] } : {}),
    };
    const [total, rows] = await this.db.$transaction(
      [
        this.db.user.count({ where }),
        this.db.user.findMany({
          where,
          select: selection(),
          orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
          skip: (page - 1) * limit,
          take: limit,
        }),
      ],
      { isolationLevel: 'RepeatableRead' },
    );
    return createSuccessResponse({
      data: rows.map(view),
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    });
  }

  @Get(':id')
  async get(@Param('id', ParseUUIDPipe) id: string) {
    const row = await this.db.user.findFirst({ where: { id, ...staffScope }, select: selection() });
    if (!row) throw new NotFoundException('Staff member unavailable.');
    return createSuccessResponse(view(row));
  }

  @Put(':id/roles')
  async roles(@Param('id', ParseUUIDPipe) id: string, @Body() body: unknown, @Req() req: Request) {
    const parsed = roleInput.safeParse(body);
    if (!parsed.success) throw new BadRequestException('Supply distinct assignable staff roles.');
    const roles = parsed.data.roleIds;
    return createSuccessResponse(
      await this.change(id, req, 'STAFF_ROLES_UPDATED', async (tx) => {
        await tx.userRole.deleteMany({
          where: { userId: id, roleId: { in: [...STAFF_ROLE_IDS], notIn: roles } },
        });
        await tx.userRole.createMany({
          data: roles.map((roleId) => ({ userId: id, roleId })),
          skipDuplicates: true,
        });
        return { roleIds: roles };
      }),
    );
  }
  @Post(':id/activate')
  activate(@Param('id', ParseUUIDPipe) id: string, @Req() req: Request) {
    return this.setActive(id, req, true);
  }
  @Post(':id/suspend')
  suspend(@Param('id', ParseUUIDPipe) id: string, @Req() req: Request) {
    return this.setActive(id, req, false);
  }
  @Post(':id/revoke-sessions')
  async revoke(@Param('id', ParseUUIDPipe) id: string, @Req() req: Request) {
    const result = await this.change(id, req, 'STAFF_SESSIONS_REVOKED', async () => ({}));
    return createSuccessResponse(
      { revokedCount: result.revokedCount },
      'Staff sessions revoked.',
      201,
    );
  }

  private async setActive(id: string, req: Request, isActive: boolean) {
    return createSuccessResponse(
      await this.change(id, req, isActive ? 'STAFF_ACTIVATED' : 'STAFF_SUSPENDED', async (tx) => {
        await tx.user.update({ where: { id }, data: { isActive } });
        return { isActive };
      }),
      'Staff account updated.',
      201,
    );
  }
  private async change(
    id: string,
    req: Request,
    action: string,
    apply: (tx: Prisma.TransactionClient) => Promise<Prisma.InputJsonObject>,
  ) {
    const actorId = req.user!.id;
    return this.db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM users WHERE id=${id}::uuid FOR UPDATE`;
      const current = await tx.user.findFirst({
        where: { id, ...staffScope },
        select: selection(),
      });
      if (!current) throw new NotFoundException('Staff member unavailable.');
      if (id === actorId || current.roles.some(({ role }) => role.id === 'SUPER_ADMIN'))
        throw new ConflictException('Use the account or operator workflow for this administrator.');
      const afterState = await apply(tx);
      const revoked = await tx.userSession.updateMany({
        where: { userId: id, revokedAt: null },
        data: { revokedAt: new Date(), revokedReason: action },
      });
      await tx.auditEvent.create({
        data: {
          actorId,
          actorType: 'USER',
          resourceType: 'USER',
          resourceId: id,
          action,
          correlationId: req.correlationId ?? id,
          beforeState: {
            isActive: current.isActive,
            roleIds: current.roles.map(({ role }) => role.id),
          },
          afterState: { ...afterState, revokedCount: revoked.count },
        },
      });
      const row = await tx.user.findUniqueOrThrow({ where: { id }, select: selection() });
      return { ...view(row), revokedCount: revoked.count };
    });
  }
}
