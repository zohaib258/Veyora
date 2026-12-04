/**
 * Veyora Sessions Controller (Phase 3, ADR-024)
 * Device/session management for the authenticated user (session:manage-own).
 */

import {
  UseGuards,
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
} from '@nestjs/common';
import { BrowserWriteGuard } from '../guards/browser-write.guard';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { createSuccessResponse } from '@veyora/contracts';
import { Permission } from '@veyora/types';
import { PrismaService } from '../../database/prisma.service';
import { RequirePermissions } from '../decorators/auth.decorators';
import type { AuthenticatedUser } from '../guards/auth.guards';
import { SESSION_REVOCATION_REASONS } from '../iam.constants';
import { SessionService } from '../services/session.service';
import { RevokeSessionDto } from '../dto/auth.dto';

@UseGuards(BrowserWriteGuard)
@ApiTags('auth')
@Controller({ path: 'auth/sessions', version: '1' })
export class SessionsController {
  constructor(
    private readonly sessions: SessionService,
    private readonly prisma: PrismaService,
  ) {}

  @Get()
  @RequirePermissions(Permission.SESSION_MANAGE_OWN)
  @ApiOperation({ summary: 'List own active sessions/devices' })
  async list(@Req() req: Request) {
    const user = req.user as AuthenticatedUser;
    const sessions = await this.sessions.listActiveForUser(user.id);
    return createSuccessResponse(
      sessions.map((session) => ({
        id: session.id,
        ipAddress: session.ipAddress,
        userAgent: session.userAgent,
        createdAt: session.createdAt,
        lastUsedAt: session.lastUsedAt,
        expiresAt: session.expiresAt,
        isCurrent: session.id === user.sessionId,
      })),
      'Active sessions.',
    );
  }

  @Delete(':id')
  @RequirePermissions(Permission.SESSION_MANAGE_OWN)
  @ApiOperation({ summary: 'Revoke one own session (device sign-out)' })
  async revoke(@Req() req: Request, @Param('id', new ParseUUIDPipe()) sessionId: string) {
    const user = req.user as AuthenticatedUser;
    const target = await this.prisma.userSession.findUnique({
      where: { id: sessionId },
      select: { userId: true, revokedAt: true },
    });
    if (!target) {
      throw new NotFoundException('Session not found.');
    }
    if (target.userId !== user.id) {
      throw new ForbiddenException('You can only revoke your own sessions.');
    }
    const revoked = await this.sessions.revoke(sessionId, SESSION_REVOCATION_REASONS.USER_REVOKED);
    return createSuccessResponse(
      { revoked },
      revoked ? 'Session revoked.' : 'Session was already revoked.',
    );
  }

  @Post('revoke-all')
  @RequirePermissions(Permission.SESSION_MANAGE_OWN)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Revoke all own sessions except the current one' })
  async revokeAll(@Req() req: Request, @Body() _dto: RevokeSessionDto) {
    const user = req.user as AuthenticatedUser;
    const revokedCount = await this.sessions.revokeAllForUser(
      user.id,
      SESSION_REVOCATION_REASONS.USER_REVOKED,
      user.sessionId,
    );
    return createSuccessResponse(
      { revokedCount },
      revokedCount > 0
        ? `${revokedCount} other session(s) revoked.`
        : 'No other active sessions found.',
    );
  }
}
