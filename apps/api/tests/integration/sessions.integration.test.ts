/**
 * Session Rotation & Revocation Integration Tests (ADR-024)
 * Verifies single-use rotation, family-based reuse detection (including the
 * concurrent case), immediate revocation enforcement on access tokens, and
 * per-device / all-device sign-out.
 */

import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '../../src/database/prisma.service';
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

    await request(server).post('/api/v1/auth/logout').set('Cookie', cookieHeader).expect(200);

    await request(server)
      .get('/api/v1/auth/me')
      .set('authorization', `Bearer ${accessToken}`)
      .expect(401);
  });

  it('lists devices and revokes all other sessions', async () => {
    const user = await createTestUser(app);
    const deviceA = await request(server)
      .post('/api/v1/auth/login')
      .send({ email: user.email, password: user.password })
      .expect(200);
    const deviceB = await request(server)
      .post('/api/v1/auth/login')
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
