/**
 * Veyora Auth Controller (Phase 3, docs/API.md §3.1)
 * Registration, login (with MFA challenge branch), refresh rotation with
 * reuse detection, logout, MFA lifecycle, email verification and password
 * flows. Refresh tokens travel only in an HttpOnly cookie (ADR-024).
 */

import {
  UseGuards,
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  Res,
  UnauthorizedException,
} from '@nestjs/common';
import { BrowserWriteGuard, RefreshCsrfGuard } from '../guards/browser-write.guard';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { createSuccessResponse } from '@veyora/contracts';
import { Permission } from '@veyora/types';
import { PrismaService } from '../../database/prisma.service';
import { clearRefreshCookies, readRefreshCookie, setRefreshCookies } from '../auth-cookies';
import {
  ChangePasswordDto,
  ForgotPasswordDto,
  LoginDto,
  MfaChallengeDto,
  MfaVerifyDto,
  RegisterDto,
  ResendVerificationDto,
  ResetPasswordDto,
  VerifyEmailDto,
} from '../dto/auth.dto';
import { RateLimit, RequirePermissions, RequirePublic } from '../decorators/auth.decorators';
import type { AuthenticatedUser } from '../guards/auth.guards';
import { AuthService, type SafeUser } from '../services/auth.service';
import { MfaService } from '../services/mfa.service';

@UseGuards(BrowserWriteGuard)
@ApiTags('auth')
@Controller({ path: 'auth', version: '1' })
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly mfa: MfaService,
    private readonly prisma: PrismaService,
  ) {}

  // --- Registration & login --------------------------------------------------

  @Post('register')
  @RequirePublic()
  @HttpCode(HttpStatus.CREATED)
  @RateLimit({ limit: 5, windowSeconds: 3600, scope: 'register' })
  @ApiOperation({ summary: 'Register a customer account (verification email sent)' })
  async register(@Body() dto: RegisterDto) {
    const result = await this.auth.register(dto);
    return createSuccessResponse(
      {
        userId: result.userId,
        requiresEmailVerification: true as const,
        verificationDelivery: result.verificationDelivery,
      },
      result.verificationDelivery === 'retry-required'
        ? 'Account created. Request a new verification link.'
        : 'Account created. Verify your email address.',
      HttpStatus.CREATED,
    );
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  @RequirePublic()
  @RateLimit({ limit: 10, windowSeconds: 300, scope: 'login' })
  @ApiOperation({ summary: 'Password login (returns MFA challenge when enabled)' })
  async login(
    @Body() dto: LoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.signIn(dto, req, res, 'customer');
  }

  @Post('staff/login')
  @HttpCode(HttpStatus.OK)
  @RequirePublic()
  @RateLimit({ limit: 10, windowSeconds: 300, scope: 'login' })
  @ApiOperation({ summary: 'Sign in to the staff portal with a verified staff account' })
  async staffLogin(
    @Body() dto: LoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.signIn(dto, req, res, 'staff');
  }

  private async signIn(dto: LoginDto, req: Request, res: Response, audience: 'customer' | 'staff') {
    const result = await this.auth.login(
      dto.email,
      dto.password,
      { ipAddress: req.ip, userAgent: req.headers['user-agent'] },
      audience,
    );

    if (result.outcome === 'mfa_required') {
      return createSuccessResponse(
        { mfaRequired: true as const, challengeToken: result.challengeToken },
        'Multi-factor authentication code required.',
      );
    }

    setRefreshCookies(res, result.refreshToken, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });
    return createSuccessResponse(
      await this.sessionPayload(result.accessToken, result.user),
      'Signed in.',
    );
  }

  @Post('mfa/challenge')
  @HttpCode(HttpStatus.OK)
  @RequirePublic()
  @RateLimit({ limit: 10, windowSeconds: 300, scope: 'mfa-challenge' })
  @ApiOperation({ summary: 'Complete login with an MFA challenge token + TOTP code' })
  async mfaChallenge(
    @Body() dto: MfaChallengeDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.auth.completeMfaLogin(dto.challengeToken, dto.code, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });
    if (result.outcome !== 'authenticated') {
      throw new UnauthorizedException('MFA challenge could not be completed.');
    }
    setRefreshCookies(res, result.refreshToken, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });
    return createSuccessResponse(
      await this.sessionPayload(result.accessToken, result.user),
      'Signed in.',
    );
  }

  // --- Session lifecycle -------------------------------------------------------

  @Post('refresh')
  @UseGuards(RefreshCsrfGuard)
  @HttpCode(HttpStatus.OK)
  @RequirePublic()
  @RateLimit({ limit: 30, windowSeconds: 60, scope: 'refresh' })
  @ApiOperation({ summary: 'Rotate the refresh token and issue a new access token' })
  async refresh(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const rawToken = readRefreshCookie(req.cookies as Record<string, string> | undefined);
    if (!rawToken) {
      // A browser replaying a stale cookie should stop sending it immediately.
      clearRefreshCookies(res);
      throw new UnauthorizedException('No refresh token presented.');
    }
    try {
      const result = await this.auth.refresh(rawToken, {
        ipAddress: req.ip,
        userAgent: req.headers['user-agent'],
      });
      setRefreshCookies(res, result.refreshToken, {
        ipAddress: req.ip,
        userAgent: req.headers['user-agent'],
      });
      return createSuccessResponse(
        await this.sessionPayload(result.accessToken, result.user),
        'Session refreshed.',
      );
    } catch (error) {
      // Authentication failures invalidate the presented cookie. Infrastructure
      // and unexpected errors must leave cookies untouched for a safe retry.
      if (error instanceof UnauthorizedException) {
        clearRefreshCookies(res);
      }
      throw error;
    }
  }

  @Post('logout')
  @UseGuards(RefreshCsrfGuard)
  @RequirePublic()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Revoke the presented refresh-token session' })
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const rawToken = readRefreshCookie(req.cookies as Record<string, string> | undefined);
    await this.auth.logout(rawToken);
    clearRefreshCookies(res);
    return createSuccessResponse({ loggedOut: true as const }, 'Signed out.');
  }

  // --- Identity -----------------------------------------------------------------

  @Get('me')
  @RequirePermissions(Permission.PROFILE_READ_OWN)
  @ApiOperation({ summary: 'Current authenticated identity' })
  async me(@Req() req: Request) {
    const user = req.user as AuthenticatedUser;
    const profile = await this.prisma.user.findUnique({
      where: { id: user.id },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        phoneNumber: true,
        isEmailVerified: true,
        mfaEnabled: true,
        isActive: true,
        createdAt: true,
      },
    });
    return createSuccessResponse(
      {
        ...profile,
        roles: user.roles,
        sessionMfaVerified: user.sessionMfaVerified,
        permissions: await this.permissions(user.roles),
      },
      'Current identity.',
    );
  }

  // --- MFA lifecycle (ADR-025) ---------------------------------------------------

  @Post('mfa/setup')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(Permission.MFA_MANAGE)
  @ApiOperation({ summary: 'Begin TOTP enrollment (returns otpauth URI + QR)' })
  async mfaSetup(@Req() req: Request) {
    const user = req.user as AuthenticatedUser;
    const profile = await this.prisma.user.findUnique({
      where: { id: user.id },
      select: { id: true, email: true },
    });
    const enrollment = await this.mfa.beginEnrollment(profile!);
    return createSuccessResponse(
      { otpauthUrl: enrollment.otpauthUrl, qrDataUrl: enrollment.qrDataUrl },
      'Scan the QR code with your authenticator app, then verify with a code.',
    );
  }

  @Post('mfa/verify')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(Permission.MFA_MANAGE)
  @ApiOperation({ summary: 'Activate MFA by verifying a TOTP code' })
  async mfaVerify(@Req() req: Request, @Body() dto: MfaVerifyDto) {
    const user = req.user as AuthenticatedUser;
    await this.mfa.completeEnrollment(user.id, dto.code);
    return createSuccessResponse({ mfaEnabled: true as const }, 'MFA is now enabled.');
  }

  @Post('mfa/disable')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(Permission.MFA_MANAGE)
  @ApiOperation({ summary: 'Disable MFA (requires a valid current code)' })
  async mfaDisable(@Req() req: Request, @Body() dto: MfaVerifyDto) {
    const user = req.user as AuthenticatedUser;
    await this.mfa.disable(user.id, dto.code);
    return createSuccessResponse({ mfaEnabled: false as const }, 'MFA is disabled.');
  }

  // --- Email verification ---------------------------------------------------------

  @Post('verify-email')
  @HttpCode(HttpStatus.OK)
  @RequirePublic()
  @RateLimit({ limit: 10, windowSeconds: 300, scope: 'verify-email' })
  @ApiOperation({ summary: 'Consume an email-verification token' })
  async verifyEmail(@Body() dto: VerifyEmailDto) {
    await this.auth.verifyEmail(dto.token);
    return createSuccessResponse({ verified: true as const }, 'Email address verified.');
  }

  @Post('resend-verification')
  @RequirePublic()
  @HttpCode(HttpStatus.OK)
  @RateLimit({ limit: 3, windowSeconds: 600, scope: 'resend-verification' })
  @ApiOperation({ summary: 'Resend the verification email (enumeration-resistant)' })
  async resendVerification(@Body() dto: ResendVerificationDto) {
    await this.auth.resendVerification(dto.email);
    return createSuccessResponse(
      { dispatched: true as const },
      'If the account exists and is unverified, a verification email has been sent.',
    );
  }

  // --- Password flows ----------------------------------------------------------------

  @Post('forgot-password')
  @RequirePublic()
  @HttpCode(HttpStatus.OK)
  @RateLimit({ limit: 3, windowSeconds: 600, scope: 'forgot-password' })
  @ApiOperation({ summary: 'Request a password reset email (enumeration-resistant)' })
  async forgotPassword(@Body() dto: ForgotPasswordDto) {
    await this.auth.forgotPassword(dto.email);
    return createSuccessResponse(
      { dispatched: true as const },
      'If the account exists, a password reset email has been sent.',
    );
  }

  @Post('reset-password')
  @RequirePublic()
  @RateLimit({ limit: 5, windowSeconds: 600, scope: 'reset-password' })
  @ApiOperation({ summary: 'Consume a reset token and set a new password (revokes sessions)' })
  async resetPassword(@Body() dto: ResetPasswordDto) {
    await this.auth.resetPassword(dto.token, dto.newPassword);
    return createSuccessResponse(
      { reset: true as const },
      'Password updated. Please sign in again — all sessions were revoked.',
    );
  }

  @Post('change-password')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(Permission.PROFILE_UPDATE_OWN)
  @ApiOperation({ summary: 'Change password (revokes all other sessions)' })
  async changePassword(@Req() req: Request, @Body() dto: ChangePasswordDto) {
    const user = req.user as AuthenticatedUser;
    await this.auth.changePassword(user.id, dto.currentPassword, dto.newPassword);
    return createSuccessResponse(
      { changed: true as const },
      'Password changed. Other sessions were revoked.',
    );
  }

  // --- Helpers -------------------------------------------------------------------------

  private async permissions(roles: string[]): Promise<string[]> {
    const grants = await this.prisma.rolePermission.findMany({
      where: { roleId: { in: roles } },
      select: { permissionId: true },
      distinct: ['permissionId'],
      orderBy: { permissionId: 'asc' },
    });
    return grants.map((grant) => grant.permissionId);
  }

  private async sessionPayload(accessToken: string, user: SafeUser) {
    return {
      accessToken,
      tokenType: 'Bearer' as const,
      expiresIn: 15 * 60, // seconds; mirrors the access-token TTL
      mfaRequired: false as const,
      user: {
        id: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        isEmailVerified: user.isEmailVerified,
        mfaEnabled: user.mfaEnabled,
        roles: user.roles,
        permissions: await this.permissions(user.roles),
      },
    };
  }
}
