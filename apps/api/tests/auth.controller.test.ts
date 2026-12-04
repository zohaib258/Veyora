/**
 * AuthController refresh cookie lifecycle (ADR-024)
 * Authentication failures clear the presented cookies; unrelated server
 * errors leave them intact so the client can retry safely.
 */

import { InternalServerErrorException, UnauthorizedException } from '@nestjs/common';
import type { Request, Response } from 'express';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthController } from '../src/iam/controllers/auth.controller';

function createRequest(withCookie = true): Request {
  return {
    cookies: withCookie ? { veyora_refresh: 'dummy-refresh-token' } : {},
    ip: '127.0.0.1',
    headers: { 'user-agent': 'vitest' },
  } as unknown as Request;
}

describe('AuthController refresh cookie lifecycle', () => {
  const refresh = vi.fn();
  const findMany = vi.fn().mockResolvedValue([{ permissionId: 'profile:read-own' }]);
  let controller: AuthController;
  let response: { cookie: ReturnType<typeof vi.fn>; clearCookie: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    refresh.mockReset();
    controller = new AuthController(
      { refresh } as never,
      {} as never,
      { rolePermission: { findMany } } as never,
    );
    response = { cookie: vi.fn(), clearCookie: vi.fn() };
  });

  it('clears the refresh, CSRF and session-hint cookies on an authentication 401', async () => {
    refresh.mockRejectedValue(
      new UnauthorizedException('Session is no longer valid. Please sign in again.'),
    );

    await expect(
      controller.refresh(createRequest(), response as unknown as Response),
    ).rejects.toBeInstanceOf(UnauthorizedException);

    expect(response.clearCookie).toHaveBeenCalledWith('veyora_refresh', {
      path: '/api/v1/auth',
    });
    expect(response.clearCookie).toHaveBeenCalledWith('veyora_csrf_v2', {
      path: '/',
    });
    expect(response.clearCookie).toHaveBeenCalledWith('veyora_has_session', {
      path: '/',
    });
    expect(response.cookie).not.toHaveBeenCalled();
  });

  it('does not clear cookies on an unrelated server error', async () => {
    refresh.mockRejectedValue(new InternalServerErrorException('temporary failure'));

    await expect(
      controller.refresh(createRequest(), response as unknown as Response),
    ).rejects.toBeInstanceOf(InternalServerErrorException);

    expect(response.clearCookie).not.toHaveBeenCalled();
    expect(response.cookie).not.toHaveBeenCalled();
  });

  it('clears cookies when no refresh token is presented', async () => {
    await expect(
      controller.refresh(createRequest(false), response as unknown as Response),
    ).rejects.toBeInstanceOf(UnauthorizedException);

    expect(refresh).not.toHaveBeenCalled();
    expect(response.clearCookie).toHaveBeenCalledTimes(3);
  });

  it('sets all three cookies on a successful rotation', async () => {
    refresh.mockResolvedValue({
      accessToken: 'access-token',
      refreshToken: 'refresh-token',
      sessionId: 'session-id',
      user: {
        id: 'user-id',
        email: 'user@example.test',
        firstName: 'Test',
        lastName: 'User',
        phoneNumber: null,
        isEmailVerified: true,
        mfaEnabled: false,
        roles: ['CUSTOMER'],
      },
    });

    const result = await controller.refresh(createRequest(), response as unknown as Response);

    expect(result.data.user.permissions).toEqual(['profile:read-own']);
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { roleId: { in: ['CUSTOMER'] } } }),
    );
    expect(result.data.accessToken).toBe('access-token');
    expect(response.cookie).toHaveBeenCalledTimes(3);
    expect(response.cookie).toHaveBeenCalledWith(
      'veyora_refresh',
      'refresh-token',
      expect.objectContaining({ httpOnly: true, path: '/api/v1/auth' }),
    );
    expect(response.cookie).toHaveBeenCalledWith(
      'veyora_has_session',
      '1',
      expect.objectContaining({ httpOnly: false, path: '/' }),
    );
    expect(response.clearCookie).not.toHaveBeenCalled();
  });
});
