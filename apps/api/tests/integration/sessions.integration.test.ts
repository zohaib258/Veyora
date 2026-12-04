/**
 * Session Rotation & Revocation Integration Tests (ADR-024)
 * Verifies single-use rotation, family-based reuse detection (including the
 * concurrent case), immediate revocation enforcement on access tokens, and
 * per-device / all-device sign-out.
 */

import { UnauthorizedException, type INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { PrismaService } from '../../src/database/prisma.service';
import { AuthService } from '../../src/iam/services/auth.service';
import { SessionService } from '../../src/iam/services/session.service';
import { createTestApp, createTestUser } from './helpers';

describe('Sessions & refresh-token rotation (integration)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let sessions: SessionService;
  let server: Parameters<typeof request>[0];

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    sessions = app.get(SessionService);
    server = app.getHttpServer() as Parameters<typeof request>[0];
  });

  afterAll(async () => {
    await app.close();
  });

  it('rotates a refresh token once and links the successor to the same family', async () => {
    const user = await createTestUser(app);
    const { session: root, rawToken } = await sessions.createSession({ userId: user.id });
    expect(root.familyId).toBe(root.id);

    const rotation = await sessions.rotate(rawToken, {});
    expect(rotation.outcome).toBe('rotated');
    if (rotation.outcome !== 'rotated') return;

    expect(rotation.session.familyId).toBe(root.familyId);
    expect(rotation.rawToken).not.toBe(rawToken);

    const oldRow = await prisma.userSession.findUniqueOrThrow({ where: { id: root.id } });
    expect(oldRow.revokedAt).not.toBeNull();
    expect(oldRow.revokedReason).toBe('ROTATED');
    expect(oldRow.replacedById).toBe(rotation.session.id);

    // The successor is usable; the old token's hash is never stored raw.
    const rotatedAgain = await sessions.rotate(rotation.rawToken, {});
    expect(rotatedAgain.outcome).toBe('rotated');
  });

  it('detects reuse of a rotated token and revokes the entire family', async () => {
    const user = await createTestUser(app);
    const { rawToken: tokenA } = await sessions.createSession({ userId: user.id });

    const first = await sessions.rotate(tokenA, {});
    expect(first.outcome).toBe('rotated');
    if (first.outcome !== 'rotated') return;

    const reuse = await sessions.rotate(tokenA, {});
    expect(reuse.outcome).toBe('reuse_detected');

    const family = await prisma.userSession.findMany({
      where: { familyId: first.session.familyId },
    });
    expect(family.length).toBeGreaterThanOrEqual(2);
    expect(family.every((row) => row.revokedAt !== null)).toBe(true);
    expect(family.some((row) => row.revokedReason === 'REUSE_DETECTED')).toBe(true);

    // The successor issued before the reuse was detected is dead too.
    const afterBurst = await sessions.rotate(first.rawToken, {});
    expect(afterBurst.outcome).toBe('reuse_detected');

    // A reuse event is recorded in the tamper-evident audit trail.
    const audit = await prisma.auditEvent.findFirst({
      where: { action: 'REFRESH_TOKEN_REUSE_DETECTED' },
      orderBy: { createdAt: 'desc' },
    });
    expect(audit).not.toBeNull();
  });

  it('does not duplicate reuse audits when an already-dead token is replayed', async () => {
    const user = await createTestUser(app);
    const { rawToken, session: root } = await sessions.createSession({ userId: user.id });

    const first = await sessions.rotate(rawToken, {});
    expect(first.outcome).toBe('rotated');

    // The first reuse revokes a live successor and is meaningful evidence.
    const reuse = await sessions.rotate(rawToken, {});
    expect(reuse.outcome).toBe('reuse_detected');

    const auditFilter = {
      action: 'REFRESH_TOKEN_REUSE_DETECTED',
      resourceId: root.familyId,
    } as const;
    expect(await prisma.auditEvent.count({ where: auditFilter })).toBe(1);

    // Replaying the same dead cookie still fails, but must not add audit noise.
    const replay = await sessions.rotate(rawToken, {});
    expect(replay.outcome).toBe('reuse_detected');
    expect(await prisma.auditEvent.count({ where: auditFilter })).toBe(1);
  });

  it('does not record SESSION_REFRESHED for a successor revoked before the audit', async () => {
    const user = await createTestUser(app);
    const { rawToken } = await sessions.createSession({ userId: user.id });
    const auth = app.get(AuthService);

    let successorId: string | undefined;
    const originalRotate = sessions.rotate.bind(sessions);
    const rotateSpy = vi.spyOn(sessions, 'rotate').mockImplementationOnce(async (token, meta) => {
      const result = await originalRotate(token, meta);
      if (result.outcome === 'rotated') {
        successorId = result.session.id;
        await sessions.revoke(result.session.id, 'LOGOUT');
      }
      return result;
    });

    try {
      await expect(auth.refresh(rawToken, {})).rejects.toBeInstanceOf(UnauthorizedException);
    } finally {
      rotateSpy.mockRestore();
    }

    if (!successorId) {
      throw new Error('Expected the rotation to return a successor.');
    }
    const successAudits = await prisma.auditEvent.count({
      where: { action: 'SESSION_REFRESHED', resourceId: successorId },
    });
    expect(successAudits).toBe(0);
  });

  it('keeps rotation single-use under concurrency', async () => {
    const user = await createTestUser(app);
    const { rawToken } = await sessions.createSession({ userId: user.id });

    const [first, second] = await Promise.all([
      sessions.rotate(rawToken, {}),
      sessions.rotate(rawToken, {}),
    ]);
    const outcomes = [first.outcome, second.outcome].sort();
    expect(outcomes).toEqual(['reuse_detected', 'rotated']);

    // The losing request treats the token as reused, so the family is burned.
    const family = await prisma.userSession.findMany({
      where: { userId: user.id, revokedAt: null },
    });
    expect(family).toHaveLength(0);
  });

  it('rejects unsafe browser writes before session rotation', async () => {
    const user = await createTestUser(app);
    const credentials = { email: user.email, password: user.password };
    await request(server).post('/api/v1/auth/login').send(credentials).expect(403);
    await request(server)
      .post('/api/v1/auth/login')
      .set('origin', 'https://outside.test')
      .send(credentials)
      .expect(403);
    await request(server)
      .post('/api/v1/auth/login')
      .set('origin', 'http://localhost:3000')
      .type('form')
      .send(credentials)
      .expect(415);
    const login = await request(server)
      .post('/api/v1/auth/login')
      .set('origin', 'http://localhost:3000')
      .send(credentials)
      .expect(200);
    const cookies = [login.get('set-cookie') ?? []]
      .flat()
      .map((cookie) => cookie.split(';')[0])
      .join('; ');
    const before = await prisma.userSession.findMany({ where: { userId: user.id } });
    for (const token of ['', 'incorrect']) {
      const denied = await request(server)
        .post('/api/v1/auth/refresh')
        .type('json')
        .set('origin', 'http://localhost:3000')
        .set('Cookie', cookies)
        .set('x-csrf-token', token)
        .expect(403);
      expect(denied.get('set-cookie')).toBeUndefined();
    }
    expect(await prisma.userSession.findMany({ where: { userId: user.id } })).toEqual(before);
    expect(
      await prisma.auditEvent.count({
        where: { action: 'REFRESH_TOKEN_REUSE_DETECTED', resourceId: before[0]!.familyId },
      }),
    ).toBe(0);
  });

  it('keeps strict reuse detection for concurrent HTTP refresh requests', async () => {
    const user = await createTestUser(app);
    const login = await request(server)
      .post('/api/v1/auth/login')
      .set('origin', 'http://localhost:3000')
      .type('json')
      .send({ email: user.email, password: user.password })
      .expect(200);
    const cookieHeader = ((login.headers['set-cookie'] as unknown as string[]) ?? [])
      .map((cookie) => cookie.split(';')[0])
      .join('; ');

    const [first, second] = await Promise.all([
      request(server)
        .post('/api/v1/auth/refresh')
        .set('origin', 'http://localhost:3000')
        .type('json')
        .set('Cookie', cookieHeader)
        .set('x-csrf-token', /veyora_csrf_v2=([^;]+)/.exec(cookieHeader)?.[1] ?? ''),
      request(server)
        .post('/api/v1/auth/refresh')
        .set('origin', 'http://localhost:3000')
        .type('json')
        .set('Cookie', cookieHeader)
        .set('x-csrf-token', /veyora_csrf_v2=([^;]+)/.exec(cookieHeader)?.[1] ?? ''),
    ]);

    expect([first.status, second.status].every((status) => status === 200 || status === 401)).toBe(
      true,
    );
    expect([first.status, second.status]).toContain(401);

    const rows = await prisma.userSession.findMany({ where: { userId: user.id } });
    expect(rows.every((row) => row.revokedAt !== null)).toBe(true);
    expect(rows.some((row) => row.revokedReason === 'REUSE_DETECTED')).toBe(true);

    const familyIds = [...new Set(rows.map((row) => row.familyId))];
    expect(familyIds).toHaveLength(1);
    expect(
      await prisma.auditEvent.count({
        where: { action: 'REFRESH_TOKEN_REUSE_DETECTED', resourceId: familyIds[0] },
      }),
    ).toBe(1);
  });

  it('rejects expired refresh tokens', async () => {
    const user = await createTestUser(app);
    const { session, rawToken } = await sessions.createSession({ userId: user.id });
    await prisma.userSession.update({
      where: { id: session.id },
      data: { expiresAt: new Date(Date.now() - 1_000) },
    });

    const result = await sessions.rotate(rawToken, {});
    expect(result.outcome).toBe('expired');
    const row = await prisma.userSession.findUniqueOrThrow({ where: { id: session.id } });
    expect(row.revokedReason).toBe('EXPIRED');
  });

  it('revokes access tokens immediately when the session is revoked', async () => {
    const user = await createTestUser(app);
    const login = await request(server)
      .post('/api/v1/auth/login')
      .set('origin', 'http://localhost:3000')
      .type('json')
      .send({ email: user.email, password: user.password })
      .expect(200);
    const accessToken = login.body.data.accessToken as string;
    const cookieHeader = ((login.headers['set-cookie'] as unknown as string[]) ?? [])
      .map((cookie) => cookie.split(';')[0])
      .join('; ');

    await request(server)
      .get('/api/v1/auth/me')
      .set('authorization', `Bearer ${accessToken}`)
      .expect(200);

    await request(server)
      .post('/api/v1/auth/logout')
      .set('origin', 'http://localhost:3000')
      .type('json')
      .set('Cookie', cookieHeader)
      .set('x-csrf-token', /veyora_csrf_v2=([^;]+)/.exec(cookieHeader)?.[1] ?? '')
      .expect(200);

    await request(server)
      .get('/api/v1/auth/me')
      .set('authorization', `Bearer ${accessToken}`)
      .expect(401);
  });

  it('clears refresh, CSRF and session-hint cookies on a refresh 401', async () => {
    const user = await createTestUser(app);
    const login = await request(server)
      .post('/api/v1/auth/login')
      .set('origin', 'http://localhost:3000')
      .type('json')
      .send({ email: user.email, password: user.password })
      .expect(200);
    const cookies = (login.headers['set-cookie'] as unknown as string[]) ?? [];
    const cookieHeader = cookies.map((cookie) => cookie.split(';')[0]).join('; ');

    // Rotate once so the original token becomes a revoked (replayable) token.
    await request(server)
      .post('/api/v1/auth/refresh')
      .set('origin', 'http://localhost:3000')
      .type('json')
      .set('Cookie', cookieHeader)
      .set('x-csrf-token', /veyora_csrf_v2=([^;]+)/.exec(cookieHeader)?.[1] ?? '')
      .expect(200);

    const replay = await request(server)
      .post('/api/v1/auth/refresh')
      .set('origin', 'http://localhost:3000')
      .type('json')
      .set('Cookie', cookieHeader)
      .set('x-csrf-token', /veyora_csrf_v2=([^;]+)/.exec(cookieHeader)?.[1] ?? '')
      .expect(401);

    const cleared = (replay.headers['set-cookie'] as unknown as string[]) ?? [];
    expect(cleared.some((cookie) => cookie.startsWith('veyora_refresh=;'))).toBe(true);
    expect(cleared.some((cookie) => cookie.startsWith('veyora_csrf_v2=;'))).toBe(true);
    expect(cleared.some((cookie) => cookie.startsWith('veyora_has_session=;'))).toBe(true);
    expect(replay.body.success).toBe(false);
    expect(replay.body.statusCode).toBe(401);
  });

  it('clears the session-hint cookie on logout', async () => {
    const user = await createTestUser(app);
    const login = await request(server)
      .post('/api/v1/auth/login')
      .set('origin', 'http://localhost:3000')
      .type('json')
      .send({ email: user.email, password: user.password })
      .expect(200);
    const cookies = (login.headers['set-cookie'] as unknown as string[]) ?? [];
    const cookieHeader = cookies.map((cookie) => cookie.split(';')[0]).join('; ');

    const logout = await request(server)
      .post('/api/v1/auth/logout')
      .set('origin', 'http://localhost:3000')
      .type('json')
      .set('Cookie', cookieHeader)
      .set('x-csrf-token', /veyora_csrf_v2=([^;]+)/.exec(cookieHeader)?.[1] ?? '')
      .expect(200);

    const cleared = (logout.headers['set-cookie'] as unknown as string[]) ?? [];
    expect(cleared.some((cookie) => cookie.startsWith('veyora_refresh=;'))).toBe(true);
    expect(cleared.some((cookie) => cookie.startsWith('veyora_csrf_v2=;'))).toBe(true);
    expect(cleared.some((cookie) => cookie.startsWith('veyora_has_session=;'))).toBe(true);
  });

  it('lists devices and revokes all other sessions', async () => {
    const user = await createTestUser(app);
    const deviceA = await request(server)
      .post('/api/v1/auth/login')
      .set('origin', 'http://localhost:3000')
      .type('json')
      .send({ email: user.email, password: user.password })
      .expect(200);
    const deviceB = await request(server)
      .post('/api/v1/auth/login')
      .set('origin', 'http://localhost:3000')
      .type('json')
      .send({ email: user.email, password: user.password })
      .expect(200);

    const tokenA = deviceA.body.data.accessToken as string;
    const tokenB = deviceB.body.data.accessToken as string;

    const list = await request(server)
      .get('/api/v1/auth/sessions')
      .set('authorization', `Bearer ${tokenA}`)
      .expect(200);
    expect(list.body.data).toHaveLength(2);

    const revoke = await request(server)
      .post('/api/v1/auth/sessions/revoke-all')
      .set('origin', 'http://localhost:3000')
      .type('json')
      .set('authorization', `Bearer ${tokenA}`)
      .send({ confirm: 'true' })
      .expect(200);
    expect(revoke.body.data.revokedCount).toBe(1);

    // Device A still works; device B's access token is now rejected.
    await request(server)
      .get('/api/v1/auth/me')
      .set('authorization', `Bearer ${tokenA}`)
      .expect(200);
    await request(server)
      .get('/api/v1/auth/me')
      .set('authorization', `Bearer ${tokenB}`)
      .expect(401);
  });
});
