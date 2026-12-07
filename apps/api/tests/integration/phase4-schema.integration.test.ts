import { readFileSync } from 'node:fs';
import request from 'supertest';
import { AuthService } from '../../src/iam/services/auth.service';
import { Client } from 'pg';
import { generateSync } from 'otplib';
import { assignInitialAdmin } from '../../scripts/assign-initial-admin.mjs';
import { MfaService } from '../../src/iam/services/mfa.service';
import { InitialAdminService } from '../../src/iam/services/initial-admin.service';
import { MailerService } from '../../src/iam/services/email/mailer.service';
/**
 * Phase 4 Schema & Constraint Integration Tests
 *
 * These tests run against the disposable database prepared by global-setup.ts
 * (all migrations + seed). They verify the pricing and staff-invitation
 * invariants that must hold even for writers that bypass the future services:
 * BIGINT minor units, validity windows, price comparisons, invitation
 * lifecycle, normalized emails, and one pending invitation per address.
 */

import { randomBytes, randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { PrismaService } from '../../src/database/prisma.service';
import { createTestApp, createTestUser, type TestUser } from './helpers';

const runId = randomUUID();
const emailPrefix = `phase4-${runId}`;
const testMarketCode = 'Q4';
const testCurrencyCode = 'Q4R';

function tokenHash(): string {
  return randomBytes(32).toString('hex');
}

describe('Phase 4 pricing and staff-invitation schema (integration)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let inviter: TestUser;
  let brandId: string;
  let categoryId: string;
  let productId: string;
  let variantId: string;
  let adminTotpSecret: string;
  it('invites staff as an MFA-authenticated bootstrap administrator', async () => {
    const auth = app.get(AuthService);
    const challenge = await auth.login(inviter.email, inviter.password, {});
    if (challenge.outcome !== 'mfa_required') throw Error('Expected MFA challenge.');
    const session = await auth.completeMfaLogin(
      challenge.challengeToken,
      generateSync({ secret: adminTotpSecret }),
      {},
    );
    if (session.outcome !== 'authenticated') throw Error('Expected authenticated admin.');
    const server = app.getHttpServer();
    const mail = emailPrefix + '-staff@example.test';
    const invite = '/api/v1/admin/staff/invitations';
    const accept = '/api/v1/staff/invitations/accept';
    const send = (path: string) =>
      request(server).post(path).set('origin', 'http://localhost:3000');
    const admin = { type: 'bearer' as const };
    await send(invite)
      .send({ email: mail, roleIds: ['CATALOG_MANAGER'] })
      .expect(401);
    await send(invite)
      .auth(session.accessToken, admin)
      .send({ email: mail, roleIds: ['SUPER_ADMIN'] })
      .expect(400);
    const priorInvitation = await prisma.staffInvitation.create({
      data: {
        email: mail,
        invitedByUserId: inviter.id,
        tokenHash: tokenHash(),
        createdAt: new Date(Date.now() - 7200000),
        expiresAt: new Date(Date.now() - 3600000),
        roles: { create: [{ roleId: 'CATALOG_MANAGER' }] },
      },
    });
    const created = await send(invite)
      .auth(session.accessToken, admin)
      .send({ email: mail, roleIds: ['CATALOG_MANAGER'] })
      .expect(201);
    expect(created.body.data.emailDispatched).toBe(true);
    expect(created.body.data.emailDelivery).toBe('local-mail-file');
    expect(created.body.data.tokenHash).toBeUndefined();
    const readInvitation = (id: string) =>
      request(server)
        .get(invite + '/' + id)
        .auth(session.accessToken, admin)
        .expect(200);
    expect((await readInvitation(created.body.data.id)).body.data.emailDelivery).toBe(
      'local-mail-file',
    );

    const failure = vi.spyOn(app.get(MailerService), 'sendStaffInvitationEmail');
    failure.mockRejectedValueOnce(new Error('fixture relay unavailable'));
    const failed = await send(invite)
      .auth(session.accessToken, admin)
      .send({ email: `${emailPrefix}-mail-retry@example.test`, roleIds: ['CATALOG_MANAGER'] })
      .expect(201);
    failure.mockRestore();
    const failedId = failed.body.data.id;
    expect(failed.body.data).toMatchObject({
      emailDispatched: false,
      emailDelivery: 'retry-required',
    });
    expect((await readInvitation(failedId)).body.data.emailDelivery).toBe('retry-required');
    await prisma.staffInvitation.update({
      where: { id: failedId },
      data: { lastSentAt: new Date(Date.now() - 31000) },
    });
    const retried = await send(invite + '/' + failedId + '/resend')
      .auth(session.accessToken, admin)
      .send({})
      .expect(201);
    expect(retried.body.data.emailDelivery).toBe('local-mail-file');
    expect((await readInvitation(failedId)).body.data.emailDelivery).toBe('local-mail-file');
    expect(
      await prisma.staffInvitation.findUniqueOrThrow({ where: { id: priorInvitation.id } }),
    ).toMatchObject({ revokedAt: expect.any(Date) });
    expect(
      await prisma.auditEvent.count({
        where: { resourceId: priorInvitation.id, action: 'STAFF_INVITATION_RETIRED' },
      }),
    ).toBe(1);
    const entry = readFileSync(process.env.DEV_MAIL_SINK_PATH!, 'utf8')
      .trim()
      .split('\n')
      .map((line) => JSON.parse(line))
      .find((record) => record.to === mail && record.templateId === 'staff_invitation');
    const url = new URL(entry.payload.url);
    expect(url.search).toBe('');
    const payload = {
      token: new URLSearchParams(url.hash.slice(1)).get('token'),
      firstName: 'Catalogue',
      lastName: 'Fixture',
      password: 'FixturePassword-627',
    };
    const accepted = await send(accept).send(payload).expect(201);
    await send(accept).send(payload).expect(400);
    const staffPath = '/api/v1/admin/staff/' + accepted.body.data.userId;
    const member = await request(server)
      .get(staffPath)
      .auth(session.accessToken, admin)
      .expect(200);
    expect(member.body.data).toMatchObject({
      email: mail,
      isEmailVerified: true,
      mfaEnabled: false,
      roles: [{ id: 'CATALOG_MANAGER' }],
    });
    await request(server)
      .put(staffPath + '/roles')
      .auth(session.accessToken, admin)
      .set('origin', 'http://localhost:3000')
      .send({ roleIds: ['INVENTORY_MANAGER'] })
      .expect(200);
    expect(
      await prisma.auditEvent.count({
        where: { resourceId: accepted.body.data.userId, action: 'STAFF_ROLES_UPDATED' },
      }),
    ).toBe(1);
  });

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    inviter = await createTestUser(app);
    const mfa = app.get(MfaService);
    const enrollment = await mfa.beginEnrollment(inviter);
    const secret = new URL(enrollment.otpauthUrl).searchParams.get('secret')!;
    adminTotpSecret = secret;
    await mfa.completeEnrollment(inviter.id, generateSync({ secret }));
    const auth = app.get(AuthService);
    const challenge = await auth.login(inviter.email, inviter.password, {});
    if (challenge.outcome !== 'mfa_required') throw Error('Expected MFA challenge.');
    const login = await auth.completeMfaLogin(
      challenge.challengeToken,
      generateSync({ secret }),
      {},
    );
    if (login.outcome !== 'authenticated') throw Error('Expected MFA login.');
    const bootstrapPath = '/api/v1/auth/initial-admin';
    const server = app.getHttpServer();
    await request(server).get(bootstrapPath).expect(401);
    await request(server)
      .get(bootstrapPath)
      .auth(login.accessToken, { type: 'bearer' })
      .expect(404);
    await request(server)
      .post(bootstrapPath)
      .auth(login.accessToken, { type: 'bearer' })
      .set('origin', 'http://localhost:3000')
      .send({ key: tokenHash() })
      .expect(404);

    const activeSession = await prisma.userSession.findFirstOrThrow({
      where: { userId: inviter.id, revokedAt: null, mfaVerifiedAt: { not: null } },
      select: { id: true },
    });
    const setup = app.get(InitialAdminService);
    await expect(setup.assign({ ...inviter, sessionId: randomUUID() })).rejects.toThrow(
      'Sign in again with two-factor authentication.',
    );
    const results = await Promise.allSettled(
      Array.from({ length: 2 }, () => setup.assign({ ...inviter, sessionId: activeSession.id })),
    );
    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    expect(await prisma.userSession.count({ where: { userId: inviter.id, revokedAt: null } })).toBe(
      0,
    );
    const client = new Client({ connectionString: process.env['DATABASE_URL'] });
    try {
      await client.connect();
      await expect(assignInitialAdmin(client, inviter.id)).rejects.toThrow(
        'bootstrap already used or administrator already assigned',
      );
      const history = await prisma.auditEvent.findMany({
        where: { action: 'INITIAL_ADMIN_PROVISIONED', resourceId: inviter.id },
      });
      expect(history).toHaveLength(1);
      expect(history[0]).toMatchObject({
        actorId: inviter.id,
        afterState: { role: 'SUPER_ADMIN', source: 'local-operator-browser' },
      });
    } finally {
      await client.end();
    }

    // Isolated reference data keeps this suite independent of pricing fixtures
    // added by later Phase 4 test files.
    await prisma.currency.create({
      data: {
        code: testCurrencyCode,
        name: 'Phase 4 Test Currency',
        symbol: 'Q',
        decimalDigits: 2,
        minorUnitFactor: 100,
      },
    });
    await prisma.market.create({
      data: {
        code: testMarketCode,
        name: 'Phase 4 Test Market',
        defaultCurrencyCode: testCurrencyCode,
        defaultLocale: 'en-Q4',
        timezone: 'UTC',
        isActive: false,
      },
    });

    const brand = await prisma.brand.create({
      data: { name: 'Phase 4 Test Brand', slug: `phase4-brand-${runId}` },
    });
    brandId = brand.id;

    const category = await prisma.category.create({
      data: {
        slug: `phase4-category-${runId}`,
        nameTranslations: { en: 'Phase 4 Test Category' },
        audience: 'UNISEX',
      },
    });
    categoryId = category.id;

    const product = await prisma.product.create({
      data: {
        categoryId: category.id,
        brandId: brand.id,
        slug: `phase4-product-${runId}`,
        titleTranslations: { en: 'Phase 4 Test Product' },
        descriptionTranslations: { en: 'Schema integration fixture' },
        audience: 'UNISEX',
      },
    });
    productId = product.id;

    const variant = await prisma.productVariant.create({
      data: {
        productId: product.id,
        sku: `P4-${runId}`,
        sizeLabel: 'M',
        colorName: 'Black',
      },
    });
    variantId = variant.id;
  });

  afterAll(async () => {
    try {
      // Delete in dependency order. The disposable database is dropped by the
      // global teardown; cleanup keeps this suite independent of file order.
      await prisma.staffInvitation.deleteMany({ where: { email: { startsWith: emailPrefix } } });
      await prisma.priceList.deleteMany({ where: { name: { startsWith: `Phase 4 ${runId}` } } });
      if (variantId) await prisma.productVariant.deleteMany({ where: { id: variantId } });
      if (productId) await prisma.product.deleteMany({ where: { id: productId } });
      if (categoryId) await prisma.category.deleteMany({ where: { id: categoryId } });
      if (brandId) await prisma.brand.deleteMany({ where: { id: brandId } });
      await prisma.market.deleteMany({ where: { code: testMarketCode } });
      await prisma.currency.deleteMany({ where: { code: testCurrencyCode } });
      // The inviter is intentionally not hard-deleted: the append-only stock
      // ledger blocks causal SET NULL updates, and users are soft-deleted in
      // production. The disposable database removes the fixture at teardown.
    } finally {
      await app.close();
    }
  });

  it('creates the Phase 4 tables, checks and partial unique index', async () => {
    const tables = await prisma.$queryRawUnsafe<{ table_name: string }[]>(
      `SELECT table_name FROM information_schema.tables
       WHERE table_schema = 'public' AND table_name IN
       ('price_lists', 'price_list_items', 'staff_invitations', 'staff_invitation_roles')`,
    );
    expect(tables.map((table) => table.table_name).sort()).toEqual([
      'price_list_items',
      'price_lists',
      'staff_invitation_roles',
      'staff_invitations',
    ]);

    const constraints = await prisma.$queryRawUnsafe<{ conname: string }[]>(
      `SELECT conname FROM pg_constraint
       WHERE conname IN (
         'chk_price_lists_validity_window',
         'chk_price_items_amount_non_negative',
         'chk_price_items_compare_at',
         'chk_staff_invitations_email_normalized',
         'chk_staff_invitations_expiry',
         'chk_staff_invitations_terminal_state',
         'chk_staff_invitations_accepted_by'
       )
       ORDER BY conname`,
    );
    expect(constraints.map((constraint) => constraint.conname)).toEqual([
      'chk_price_items_amount_non_negative',
      'chk_price_items_compare_at',
      'chk_price_lists_validity_window',
      'chk_staff_invitations_accepted_by',
      'chk_staff_invitations_email_normalized',
      'chk_staff_invitations_expiry',
      'chk_staff_invitations_terminal_state',
    ]);

    const pendingIndex = await prisma.$queryRawUnsafe<{ indexdef: string }[]>(
      `SELECT indexdef FROM pg_indexes
       WHERE schemaname = 'public' AND indexname = 'uq_staff_invitations_pending_email'`,
    );
    expect(pendingIndex).toHaveLength(1);
    expect(pendingIndex[0]?.indexdef).toContain(
      'WHERE ((accepted_at IS NULL) AND (revoked_at IS NULL))',
    );
  });

  it('stores prices as BIGINT minor units and enforces price invariants', async () => {
    const priceList = await prisma.priceList.create({
      data: {
        marketCode: testMarketCode,
        currencyCode: testCurrencyCode,
        name: `Phase 4 ${runId} PKR list`,
        validFrom: new Date('2026-01-01T00:00:00.000Z'),
        validTo: new Date('2027-01-01T00:00:00.000Z'),
      },
    });

    const item = await prisma.priceListItem.create({
      data: {
        priceListId: priceList.id,
        variantId,
        amountMinorUnits: 129_900n,
        compareAtAmountMinorUnits: 149_900n,
      },
    });
    expect(item.amountMinorUnits).toBe(129_900n);
    expect(item.compareAtAmountMinorUnits).toBe(149_900n);

    // One list per market/currency and one row per variant per list.
    await expect(
      prisma.priceList.create({
        data: {
          marketCode: testMarketCode,
          currencyCode: testCurrencyCode,
          name: `Phase 4 ${runId} duplicate list`,
        },
      }),
    ).rejects.toThrow(/Unique constraint|P2002/);

    await expect(
      prisma.priceListItem.create({
        data: { priceListId: priceList.id, variantId, amountMinorUnits: 100n },
      }),
    ).rejects.toThrow(/Unique constraint|P2002/);

    // Prices cannot be negative; compare-at cannot be below the price.
    await expect(
      prisma.priceListItem.update({
        where: { id: item.id },
        data: { amountMinorUnits: -1n },
      }),
    ).rejects.toThrow(/chk_price_items_amount_non_negative|check constraint/i);

    await expect(
      prisma.priceListItem.update({
        where: { id: item.id },
        data: { compareAtAmountMinorUnits: 100n },
      }),
    ).rejects.toThrow(/chk_price_items_compare_at|check constraint/i);

    // The validity window is half-open and must have a positive duration.
    await expect(
      prisma.priceList.update({
        where: { id: priceList.id },
        data: { validTo: new Date('2025-01-01T00:00:00.000Z') },
      }),
    ).rejects.toThrow(/chk_price_lists_validity_window|check constraint/i);

    // A zero price remains valid; the check is non-negative, not positive.
    const freeItem = await prisma.priceListItem.update({
      where: { id: item.id },
      data: { amountMinorUnits: 0n, compareAtAmountMinorUnits: null },
    });
    expect(freeItem.amountMinorUnits).toBe(0n);
  });

  it('enforces invitation lifecycle, normalized email and pending uniqueness', async () => {
    const first = await prisma.staffInvitation.create({
      data: {
        email: `${emailPrefix}-one@veyora.test`,
        tokenHash: tokenHash(),
        invitedByUserId: inviter.id,
        expiresAt: new Date(Date.now() + 86_400_000),
        roles: { create: [{ roleId: 'CATALOG_MANAGER' }] },
      },
      include: { roles: true },
    });
    expect(first.roles).toHaveLength(1);
    expect(first.roles[0]?.roleId).toBe('CATALOG_MANAGER');

    // Only one pending invitation per normalized email.
    await expect(
      prisma.staffInvitation.create({
        data: {
          email: first.email,
          tokenHash: tokenHash(),
          invitedByUserId: inviter.id,
          expiresAt: new Date(Date.now() + 86_400_000),
        },
      }),
    ).rejects.toThrow(/Unique constraint|P2002|pending_email/);

    // Revoking releases the address for re-invitation.
    await prisma.staffInvitation.update({
      where: { id: first.id },
      data: { revokedAt: new Date() },
    });

    const second = await prisma.staffInvitation.create({
      data: {
        email: first.email,
        tokenHash: tokenHash(),
        invitedByUserId: inviter.id,
        expiresAt: new Date(Date.now() + 172_800_000),
      },
    });

    // An invitation can be accepted or revoked, never both.
    await prisma.staffInvitation.update({
      where: { id: second.id },
      data: { acceptedAt: new Date(), acceptedByUserId: inviter.id },
    });
    await expect(
      prisma.staffInvitation.update({
        where: { id: second.id },
        data: { revokedAt: new Date() },
      }),
    ).rejects.toThrow(/chk_staff_invitations_terminal_state|check constraint/i);

    // Emails are stored normalized (trimmed, lowercase).
    await expect(
      prisma.staffInvitation.create({
        data: {
          email: `${emailPrefix}-Upper@Veyora.Test`,
          tokenHash: tokenHash(),
          invitedByUserId: inviter.id,
          expiresAt: new Date(Date.now() + 86_400_000),
        },
      }),
    ).rejects.toThrow(/chk_staff_invitations_email_normalized|check constraint/i);

    // Expiry must follow creation.
    await expect(
      prisma.staffInvitation.create({
        data: {
          email: `${emailPrefix}-expired@veyora.test`,
          tokenHash: tokenHash(),
          invitedByUserId: inviter.id,
          createdAt: new Date('2026-02-01T00:00:00.000Z'),
          expiresAt: new Date('2026-01-01T00:00:00.000Z'),
        },
      }),
    ).rejects.toThrow(/chk_staff_invitations_expiry|check constraint/i);

    // Acceptance metadata cannot appear without the acceptance timestamp.
    await expect(
      prisma.staffInvitation.create({
        data: {
          email: `${emailPrefix}-accepted-by@veyora.test`,
          tokenHash: tokenHash(),
          invitedByUserId: inviter.id,
          expiresAt: new Date(Date.now() + 86_400_000),
          acceptedByUserId: inviter.id,
        },
      }),
    ).rejects.toThrow(/chk_staff_invitations_accepted_by|check constraint/i);

    // Token hashes are unique across invitations.
    const sharedTokenHash = tokenHash();
    await prisma.staffInvitation.create({
      data: {
        email: `${emailPrefix}-token-a@veyora.test`,
        tokenHash: sharedTokenHash,
        invitedByUserId: inviter.id,
        expiresAt: new Date(Date.now() + 86_400_000),
      },
    });
    await expect(
      prisma.staffInvitation.create({
        data: {
          email: `${emailPrefix}-token-b@veyora.test`,
          tokenHash: sharedTokenHash,
          invitedByUserId: inviter.id,
          expiresAt: new Date(Date.now() + 86_400_000),
        },
      }),
    ).rejects.toThrow(/Unique constraint|P2002/);
  });
});
