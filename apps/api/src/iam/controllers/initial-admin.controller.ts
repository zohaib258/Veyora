import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  NotFoundException,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { createSuccessResponse } from '@veyora/contracts';
import { Permission, Role } from '@veyora/types';
import { Matches } from 'class-validator';
import type { Request, Response } from 'express';
import { timingSafeEqual } from 'node:crypto';
import { PrismaService } from '../../database/prisma.service';
import { clearRefreshCookies } from '../auth-cookies';
import { RateLimit, RequirePermissions } from '../decorators/auth.decorators';
import { BrowserWriteGuard } from '../guards/browser-write.guard';
import { bootstrapAction, InitialAdminService } from '../services/initial-admin.service';

const setupKeyFormat = /^[a-f0-9]{64}(?![\s\S])/;

class InitialAdminDto {
  @Matches(setupKeyFormat, { message: 'Enter the 64-character setup key.' })
  key!: string;
}

function isLocalDatabase(value: string | undefined): boolean {
  if (!value) return false;
  const url = URL.parse(value);
  return (
    url?.protocol === 'postgresql:' &&
    url.hostname === 'localhost' &&
    url.port === '5433' &&
    url.pathname === '/veyora_dev' &&
    url.search === '?schema=public'
  );
}

function operatorSetupKey(email: string | undefined): string | undefined {
  if (
    process.env.NODE_ENV !== 'development' ||
    !isLocalDatabase(process.env.DATABASE_URL) ||
    !isLocalDatabase(process.env.DIRECT_URL) ||
    !email ||
    email !== process.env.VEYORA_INITIAL_ADMIN_EMAIL?.trim().toLowerCase()
  )
    return undefined;
  const key = process.env.VEYORA_INITIAL_ADMIN_SETUP_KEY;
  return key && setupKeyFormat.test(key) ? key : undefined;
}

@Controller({ path: 'auth/initial-admin', version: '1' })
@UseGuards(BrowserWriteGuard)
@RequirePermissions(Permission.PROFILE_READ_OWN)
export class InitialAdminController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly initialAdmin: InitialAdminService,
  ) {}

  @Get()
  @RateLimit({ limit: 30, windowSeconds: 60, scope: 'initial-admin-status' })
  async status(@Req() request: Request) {
    if (!operatorSetupKey(request.user?.email)) throw new NotFoundException();
    const audit = await this.prisma.auditEvent.findFirst({
      where: { action: bootstrapAction },
      select: { id: true },
    });
    const assignment = await this.prisma.userRole.findFirst({
      where: { roleId: Role.SUPER_ADMIN },
      select: { userId: true },
    });
    return createSuccessResponse({ available: !audit && !assignment }, 'Setup status.');
  }

  @Post()
  @HttpCode(200)
  @RateLimit({ limit: 5, windowSeconds: 900, scope: 'initial-admin-setup' })
  async assign(
    @Req() request: Request,
    @Body() input: InitialAdminDto,
    @Res({ passthrough: true }) response: Response,
  ) {
    const user = request.user;
    const key = operatorSetupKey(user?.email);
    if (!user || !key) throw new NotFoundException();
    if (!user.isEmailVerified || !user.mfaEnabled || !user.sessionMfaVerified) {
      throw new ForbiddenException('Verify your email and sign in with two-factor authentication.');
    }
    if (
      !setupKeyFormat.test(input.key) ||
      !timingSafeEqual(Buffer.from(key), Buffer.from(input.key))
    ) {
      throw new ForbiddenException('The setup key is invalid.');
    }

    await this.initialAdmin.assign(user);
    clearRefreshCookies(response);
    return createSuccessResponse({ assigned: true }, 'Super Admin assigned. Sign in again.');
  }
}
