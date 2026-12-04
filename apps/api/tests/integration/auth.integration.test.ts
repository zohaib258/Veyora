/**
 * Authentication Integration Tests (Phase 3)
 * Runs the real Nest application + guards + services against the disposable
 * PostgreSQL database created by global-setup.ts.
 */

import type { INestApplication } from '@nestjs/common';
import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { generateSync } from 'otplib';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { PrismaService } from '../../src/database/prisma.service';
import { RedisService } from '../../src/redis/redis.service';
import { AuthService } from '../../src/iam/services/auth.service';
import { MfaService } from '../../src/iam/services/mfa.service';
import { MailerService } from '../../src/iam/services/email/mailer.service';
import { createTestApp, createTestUser, readLatestEmail } from './helpers';

describe('Authentication (integration)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let auth: AuthService;
  let mfa: MfaService;
  let server: Parameters<typeof request>[0];

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    auth = app.get(AuthService);
    mfa = app.get(MfaService);
    server = app.getHttpServer() as Parameters<typeof request>[0];
  });

  afterAll(async () => {
    await app.close();
  });

  describe('registration', () => {
    it('creates a CUSTOMER account with an Argon2id hash and an audit event', async () => {
      const email = `register-${Date.now()}@veyora.test`;
      const response = await request(server)
        .post('/api/v1/auth/register')
        .set('origin', 'http://localhost:3000')
        .type('json')
        .send({
          email,
          password: 'RegisterPass123',
          firstName: 'Nadia',
          lastName: 'Khan',
          phoneNumber: '+923001234567',
        })
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.data.requiresEmailVerification).toBe(true);
      expect(response.body.data.verificationDelivery).toBe('local-mail-file');

      const user = await prisma.user.findUniqueOrThrow({
        where: { email },
        include: { roles: true },
      });
      expect(user.passwordHash).toMatch(/^\$argon2id\$/);
      expect(user.passwordHash).not.toContain('RegisterPass123');
      expect(user.isEmailVerified).toBe(false);
      expect(user.roles.map((role) => role.roleId)).toEqual(['CUSTOMER']);

      const audit = await prisma.auditEvent.findFirst({
        where: { action: 'USER_REGISTERED', resourceId: user.id },
      });
      expect(audit).not.toBeNull();

      // The verification email went to the guarded dev sink (ADR-026).
      const emailMessage = readLatestEmail(email, 'email_verification');
      expect(emailMessage.payload['verificationToken']).toBeTruthy();
    });

    it('rejects a duplicate email with 409 Conflict', async () => {
      const user = await createTestUser(app);
      const response = await request(server)
        .post('/api/v1/auth/register')
        .set('origin', 'http://localhost:3000')
        .type('json')
        .send({
          email: user.email,
          password: 'RegisterPass123',
          firstName: 'Duplicate',
          lastName: 'Account',
        })
        .expect(409);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('Conflict');
    });

    it('creates the account once and offers a verification retry when the relay is unavailable', async () => {
      const send = vi
        .spyOn(app.get(MailerService), 'sendVerificationEmail')
        .mockRejectedValueOnce(new Error('Test relay unavailable'));
      try {
        const email = randomUUID() + '@example.test';
        const response = await request(server)
          .post('/api/v1/auth/register')
          .set('origin', 'http://localhost:3000')
          .send({ email, firstName: 'Mail', lastName: 'Fixture', password: 'RegisterPass123' })
          .expect(201);
        expect(response.body.data.verificationDelivery).toBe('retry-required');
        const user = await prisma.user.findUniqueOrThrow({ where: { email } });
        expect(user.isEmailVerified).toBe(false);
        await request(server)
          .post('/api/v1/auth/resend-verification')
          .set('origin', 'http://localhost:3000')
          .send({ email })
          .expect(200);
        expect(
          readLatestEmail(email, 'email_verification').payload['verificationToken'],
        ).toBeTruthy();
      } finally {
        send.mockRestore();
      }
    });
  });

  describe('login', () => {
    it('keeps staff sign-in separate and gives new staff only an enrollment session', async () => {
      const customer = await createTestUser(app);
      const manager = await createTestUser(app, { roles: ['ORDER_MANAGER'] });
      const unverified = await createTestUser(app, {
        roles: ['STORE_ADMIN'],
        isEmailVerified: false,
      });
      const signIn = (user: typeof customer) =>
        request(server)
          .post('/api/v1/auth/staff/login')
          .set('origin', 'http://localhost:3000')
          .send({ email: user.email, password: user.password });
      for (const user of [customer, unverified]) {
        const blocked = await signIn(user).expect(403);
        expect(blocked.headers['set-cookie']).toBeUndefined();
      }
      const enrollmentSession = await signIn(manager).expect(200);
      const token = enrollmentSession.body.data.accessToken;
      await request(server).get('/api/v1/auth/me').auth(token, { type: 'bearer' }).expect(200);
      await request(server).get('/api/v1/admin/orders').auth(token, { type: 'bearer' }).expect(403);
    });

    it('issues an access token and an HttpOnly refresh cookie', async () => {
      const user = await createTestUser(app);
      const response = await request(server)
        .post('/api/v1/auth/login')
        .set('origin', 'http://localhost:3000')
        .type('json')
        .send({ email: user.email, password: user.password })
        .expect(200);

      expect(response.body.data.accessToken).toMatch(/^[\w-]+\.[\w-]+\.[\w-]+$/);
      const cookies = (response.headers['set-cookie'] ?? []) as unknown as string[];
      const refresh = cookies.find((cookie) => cookie.startsWith('veyora_refresh='));
      expect(refresh).toBeDefined();
      expect(refresh).toContain('HttpOnly');
      expect(refresh).toContain('SameSite=Strict');

      const hint = cookies.find((cookie) => cookie.startsWith('veyora_has_session='));
      expect(hint).toBeDefined();
      expect(hint).toContain('Path=/');
      expect(hint?.toLowerCase()).not.toContain('httponly');
      expect(hint).not.toContain('veyora_refresh');

      // The refresh token must never appear in the JSON body.
      expect(JSON.stringify(response.body)).not.toContain('veyora_refresh');
    });

    it('rejects a wrong password with 401', async () => {
      const user = await createTestUser(app);
      await request(server)
        .post('/api/v1/auth/login')
        .set('origin', 'http://localhost:3000')
        .type('json')
        .send({ email: user.email, password: 'WrongPassword123' })
        .expect(401);
    });

    it('rejects suspended accounts with 403', async () => {
      const user = await createTestUser(app, { isActive: false });
      const response = await request(server)
        .post('/api/v1/auth/login')
        .set('origin', 'http://localhost:3000')
        .type('json')
        .send({ email: user.email, password: user.password })
        .expect(403);
      expect(response.body.message).toContain('suspended');
    });

    it('locks an account after five failed attempts (SECURITY.md §2)', async () => {
      const user = await createTestUser(app);
      for (let attempt = 0; attempt < 5; attempt += 1) {
        await expect(auth.login(user.email, 'WrongPassword123', {})).rejects.toBeInstanceOf(
          UnauthorizedException,
        );
      }

      const locked = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
      expect(locked.failedLoginAttempts).toBe(5);
      expect(locked.lockedUntil?.getTime()).toBeGreaterThan(Date.now());

      // Even the correct password is refused while locked.
      await expect(auth.login(user.email, user.password, {})).rejects.toBeInstanceOf(
        ForbiddenException,
      );

      // A successful login after the lock window clears the counters.
      await prisma.user.update({
        where: { id: user.id },
        data: { lockedUntil: null },
      });
      const result = await auth.login(user.email, user.password, {});
      expect(result.outcome).toBe('authenticated');
      const unlocked = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
      expect(unlocked.failedLoginAttempts).toBe(0);
    });
  });

  describe('email verification tokens', () => {
    it('consumes the token exactly once', async () => {
      const email = `verify-${Date.now()}@veyora.test`;
      const { userId } = await auth.register({
        email,
        password: 'VerifyPass123',
        firstName: 'Verify',
        lastName: 'User',
      });
      const token = readLatestEmail(email, 'email_verification').payload[
        'verificationToken'
      ] as string;

      await auth.verifyEmail(token);
      const verified = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
      expect(verified.isEmailVerified).toBe(true);

      await expect(auth.verifyEmail(token)).rejects.toBeInstanceOf(UnauthorizedException);
    });

    it('allows exactly one of two concurrent redemptions', async () => {
      const email = `concurrent-${Date.now()}@veyora.test`;
      await auth.register({
        email,
        password: 'ConcurrentPass123',
        firstName: 'Race',
        lastName: 'Condition',
      });
      const token = readLatestEmail(email, 'email_verification').payload[
        'verificationToken'
      ] as string;

      const results = await Promise.allSettled([auth.verifyEmail(token), auth.verifyEmail(token)]);
      const fulfilled = results.filter((result) => result.status === 'fulfilled');
      const rejected = results.filter((result) => result.status === 'rejected');
      expect(fulfilled).toHaveLength(1);
      expect(rejected).toHaveLength(1);
    });

    it('rejects expired tokens', async () => {
      const email = `expired-${Date.now()}@veyora.test`;
      await auth.register({
        email,
        password: 'ExpiredPass123',
        firstName: 'Expired',
        lastName: 'Token',
      });
      const token = readLatestEmail(email, 'email_verification').payload[
        'verificationToken'
      ] as string;

      await prisma.userToken.updateMany({ data: { expiresAt: new Date(Date.now() - 60_000) } });
      await expect(auth.verifyEmail(token)).rejects.toBeInstanceOf(UnauthorizedException);
    });
  });

  describe('password reset', () => {
    it('updates the password, revokes every session and rejects token reuse', async () => {
      const user = await createTestUser(app);
      const original = await auth.login(user.email, user.password, {});
      expect(original.outcome).toBe('authenticated');

      await auth.forgotPassword(user.email);
      const token = readLatestEmail(user.email, 'password_reset').payload['resetToken'] as string;

      await auth.resetPassword(token, 'BrandNewPass123');

      const hashBeforeFailedRetry = (
        await prisma.user.findUniqueOrThrow({ where: { id: user.id } })
      ).passwordHash;

      // The reset token is single-use; a retry changes nothing.
      await expect(auth.resetPassword(token, 'AnotherPass123')).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
      const afterRetry = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
      expect(afterRetry.passwordHash).toBe(hashBeforeFailedRetry);

      // Every session was revoked atomically with the password change.
      const activeSessions = await prisma.userSession.count({
        where: { userId: user.id, revokedAt: null },
      });
      expect(activeSessions).toBe(0);

      await expect(auth.login(user.email, user.password, {})).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
      const relogin = await auth.login(user.email, 'BrandNewPass123', {});
      expect(relogin.outcome).toBe('authenticated');
    });
  });

  describe('MFA (TOTP)', () => {
    it('stores an encrypted secret and requires a code after enrollment', async () => {
      const user = await createTestUser(app);
      const enrollment = await mfa.beginEnrollment({ id: user.id, email: user.email });
      const secret = new URL(enrollment.otpauthUrl).searchParams.get('secret');
      expect(secret).toBeTruthy();
      expect(enrollment.qrDataUrl.startsWith('data:image/png;base64,')).toBe(true);

      const stored = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
      expect(stored.mfaSecret).toMatch(/^v1:/);
      expect(stored.mfaSecret).not.toContain(secret as string);
      expect(stored.mfaEnabled).toBe(false);

      await mfa.completeEnrollment(user.id, generateSync({ secret: secret as string }));
      const enabled = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
      expect(enabled.mfaEnabled).toBe(true);

      const passwordStep = await auth.login(user.email, user.password, {});
      expect(passwordStep.outcome).toBe('mfa_required');
      if (passwordStep.outcome !== 'mfa_required') return;

      await expect(
        auth.completeMfaLogin(passwordStep.challengeToken, '000000', {}),
      ).rejects.toBeInstanceOf(UnauthorizedException);

      const completed = await auth.completeMfaLogin(
        passwordStep.challengeToken,
        generateSync({ secret: secret as string }),
        {},
      );
      expect(completed.outcome).toBe('authenticated');
    });

    it('prevents MFA disable with an invalid code', async () => {
      const user = await createTestUser(app);
      const enrollment = await mfa.beginEnrollment({ id: user.id, email: user.email });
      const secret = new URL(enrollment.otpauthUrl).searchParams.get('secret') as string;
      await mfa.completeEnrollment(user.id, generateSync({ secret }));

      await expect(mfa.disable(user.id, '000000')).rejects.toBeInstanceOf(UnauthorizedException);
      await mfa.disable(user.id, generateSync({ secret }));
      const disabled = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
      expect(disabled.mfaEnabled).toBe(false);
      expect(disabled.mfaSecret).toBeNull();
    });
  });

  describe('HTTP guards', () => {
    it('rejects unauthenticated requests with the standard envelope', async () => {
      const response = await request(server).get('/api/v1/auth/me').expect(401);
      expect(response.body).toMatchObject({ success: false, statusCode: 401 });
    });

    it('rate limits forgot-password attempts (429)', async () => {
      const redis = app.get(RedisService);
      redis.getClient().options.keyPrefix += 'forgot-password-limit:';

      for (let attempt = 0; attempt < 3; attempt += 1) {
        await request(server)
          .post('/api/v1/auth/forgot-password')
          .set('origin', 'http://localhost:3000')
          .type('json')
          .send({ email: `nobody-${attempt}@veyora.test` })
          .expect(200);
      }
      const limited = await request(server)
        .post('/api/v1/auth/forgot-password')
        .set('origin', 'http://localhost:3000')
        .type('json')
        .send({ email: 'nobody-limited@veyora.test' })
        .expect(429);
      expect(limited.body.success).toBe(false);
    });
  });
});
