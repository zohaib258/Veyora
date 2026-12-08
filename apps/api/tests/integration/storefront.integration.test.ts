import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { PrismaService } from '../../src/database/prisma.service';
import { createTestApp, createTestUser } from './helpers';
import { generateSync } from 'otplib';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { AuthService } from '../../src/iam/services/auth.service';
import { MfaService } from '../../src/iam/services/mfa.service';

describe('Public catalogue', () => {
  let app: INestApplication;
  let db: PrismaService;
  let parentId: string;
  const slug = 'test-brushed-cotton-shirt';
  const fixturePhoto = '/images/catalogue/oxford-pocket/navy-front.jpg';
  it('publishes, archives and restores a complete product through the protected catalogue API', async () => {
    const server = app.getHttpServer();
    const path = '/api/v1/admin/catalog/products';
    await request(server).get(path).expect(401);
    const manager = await createTestUser(app, { roles: ['CATALOG_MANAGER'] });
    const auth = app.get(AuthService);
    const mfa = app.get(MfaService);
    const enrollment = await mfa.beginEnrollment(manager);
    const secret = new URL(enrollment.otpauthUrl).searchParams.get('secret')!;
    const code = generateSync({ secret });
    await mfa.completeEnrollment(manager.id, code);
    const challenge = await auth.login(manager.email, manager.password, {});
    if (challenge.outcome !== 'mfa_required') throw Error('Missing MFA challenge');
    const login = await auth.completeMfaLogin(challenge.challengeToken, code, {});
    if (login.outcome !== 'authenticated') throw Error('MFA login failed');
    const brand = await db.brand.findUniqueOrThrow({ where: { slug: 'veyora' } });
    const body = {
      categoryId: parentId,
      brandId: brand.id,
      sizeChartId: null,
      titleTranslations: { en: 'Draft Chore Coat' },
      descriptionTranslations: { en: 'A sample draft.' },
      audience: 'MEN',
      season: null,
      collection: null,
      fabricComposition: null,
      fitType: null,
      careInstructions: null,
      seoMetadata: null,
    };
    const origin = 'http://localhost:3000';
    const saved = await request(server)
      .post(path)
      .auth(login.accessToken, { type: 'bearer' })
      .set('origin', origin)
      .send(body)
      .expect(201);
    expect(saved.body.data).toMatchObject({ status: 'DRAFT', slug: 'draft-chore-coat' });
    const product = path + '/' + saved.body.data.id;
    await request(server)
      .patch(product)
      .auth(login.accessToken, { type: 'bearer' })
      .set('origin', origin)
      .send({ ...body, status: 'ACTIVE' })
      .expect(409);
    await request(server)
      .patch(product)
      .auth(login.accessToken, { type: 'bearer' })
      .set('origin', origin)
      .send({ ...body, collection: 'Test collection' })
      .expect(200);
    const authenticated = { type: 'bearer' as const };
    const variantInput = {
      sku: 'TEST-CHORE-NAVY-M',
      barcode: null,
      sizeLabel: 'M',
      colorName: 'Navy',
      colorHex: '#23334B',
      weightGrams: 630,
      isActive: true,
    };
    const createVariant = () =>
      request(server)
        .post(product + '/variants')
        .auth(login.accessToken, authenticated)
        .set('origin', origin);
    const variant = await createVariant()
      .send({ ...variantInput, stockOnHand: 999 })
      .expect(201);
    const variantId = variant.body.data.id;
    await createVariant()
      .send({ ...variantInput, sku: 'TEST-CHORE-OTHER', sizeLabel: 'm', colorName: 'navy' })
      .expect(409);
    const balances = await db.inventoryBalance.findMany({ where: { variantId } });
    expect(balances.length).toBeGreaterThan(0);
    expect(balances.every((balance) => balance.onHandQuantity === 0)).toBe(true);
    const publish = () =>
      request(server)
        .patch(product)
        .auth(login.accessToken, authenticated)
        .set('origin', origin)
        .send({ ...body, status: 'ACTIVE', collection: 'Test collection' });
    await publish().expect(409);
    for (const view of ['front', 'back']) {
      await request(server)
        .post(product + '/images')
        .auth(login.accessToken, authenticated)
        .set('origin', origin)
        .send({
          variantId,
          url: '/images/catalogue/oxford-pocket/navy-' + view + '.jpg',
          altText: 'Navy fixture, ' + view,
        })
        .expect(201);
    }
    const upload = () =>
      request(server)
        .post('/api/v1/admin/catalog/uploads')
        .auth(login.accessToken, authenticated)
        .set('origin', origin)
        .type('application/octet-stream');
    await upload().send(Buffer.from('not an image')).expect(400);
    await upload()
      .send(Buffer.alloc(3 * 1024 * 1024 + 1))
      .expect(413);
    const original = readFileSync('../web/public/images/catalogue/oxford-pocket/navy-front.jpg');
    const uploaded = await upload().send(original).expect(201);
    expect((await upload().send(original).expect(201)).body.data.url).toBe(uploaded.body.data.url);
    await request(server)
      .get(uploaded.body.data.url)
      .expect('content-type', /image\/webp/)
      .expect(200);
    const previous = await db.productImage.findFirstOrThrow({
      where: { variantId, url: { endsWith: 'navy-front.jpg' } },
    });
    const linked = await request(server)
      .post(product + '/images')
      .auth(login.accessToken, authenticated)
      .set('origin', origin)
      .send({
        variantId,
        url: uploaded.body.data.url,
        altText: 'Navy front',
        replacesId: previous.id,
      })
      .expect(201);
    expect(
      (await db.productImage.findUniqueOrThrow({ where: { id: previous.id } })).retiredAt,
    ).toBeInstanceOf(Date);
    const retiredUpload = await upload()
      .send(readFileSync('../web/public/images/catalogue/oxford-pocket/navy-back.jpg'))
      .expect(201);
    const retiredAttachment = await request(server)
      .post(product + '/images')
      .auth(login.accessToken, authenticated)
      .set('origin', origin)
      .send({ url: retiredUpload.body.data.url, altText: 'Retirement fixture' })
      .expect(201);
    const attachmentPath = product + '/images/' + retiredAttachment.body.data.id;
    for (let attempt = 0; attempt < 2; attempt++) {
      await request(server)
        .delete(attachmentPath)
        .auth(login.accessToken, authenticated)
        .set('origin', origin)
        .type('json')
        .expect(200);
    }
    await request(server).get(retiredUpload.body.data.url).expect(200);
    const attributes = await request(server)
      .put(product + '/attributes')
      .auth(login.accessToken, authenticated)
      .set('origin', origin)
      .send({ attributes: [{ name: 'Closure', value: 'Coroso buttons', sortOrder: 0 }] })
      .expect(200);
    await request(server)
      .put(product + '/attributes')
      .auth(login.accessToken, authenticated)
      .set('origin', origin)
      .send({ attributes: [{ ...attributes.body.data[0], value: 'Corozo buttons' }] })
      .expect(200);
    const chart = await request(server)
      .put(product + '/measurements')
      .auth(login.accessToken, authenticated)
      .set('origin', origin)
      .send({
        columns: ['Chest'],
        rows: [{ size: 'M', values: [105] }],
        notes: 'Measure around the garment chest.',
      })
      .expect(200);
    expect(chart.body.data.dimensionsMatrix.columns[0]).toMatchObject({
      label: { en: 'Chest' },
      unit: 'CM',
    });
    await publish().expect(409);
    const pk = await db.priceList.findUniqueOrThrow({
      where: { marketCode_currencyCode: { marketCode: 'PK', currencyCode: 'PKR' } },
    });
    await request(server)
      .post('/api/v1/pricing/admin/price-lists/' + pk.id + '/items/bulk-upsert')
      .auth(login.accessToken, authenticated)
      .set('origin', origin)
      .send({ items: [{ variantId, amountMinorUnits: '900000' }] })
      .expect(201);
    await publish().expect(200);
    const publicProduct = await request(server)
      .get('/api/v1/storefront/products/draft-chore-coat')
      .expect(200);
    expect(publicProduct.body.data.product.variants[0].images).toHaveLength(2);
    expect(publicProduct.body.data.product.images).toEqual([]);
    expect(
      publicProduct.body.data.product.variants[0].images.map((image: { url: string }) => image.url),
    ).toContain(linked.body.data.url);
    await createVariant()
      .send({ ...variantInput, sku: 'TEST-CHORE-NAVY-L', sizeLabel: 'L' })
      .expect(409);
    await request(server)
      .delete(product)
      .auth(login.accessToken, { type: 'bearer' })
      .set('origin', origin)
      .type('json')
      .expect(200);
    const list = await request(server)
      .get(path)
      .query({ status: 'ARCHIVED', q: 'chore' })
      .auth(login.accessToken, { type: 'bearer' })
      .expect(200);
    expect(list.body.data).toMatchObject({
      total: 1,
      data: [{ status: 'ARCHIVED', collection: 'Test collection' }],
    });
    expect(await db.auditEvent.count({ where: { resourceId: saved.body.data.id } })).toBe(13);
    const restore = () =>
      request(server)
        .post(product + '/restore')
        .auth(login.accessToken, { type: 'bearer' })
        .set('origin', origin)
        .send({});
    await request(server)
      .post(product + '/restore')
      .send({})
      .expect(401);
    const restored = await restore().expect(201);
    expect(restored.body.data).toMatchObject({
      status: 'DRAFT',
      archivedAt: null,
      variants: [{ id: variantId }],
    });
    await request(server).get('/api/v1/storefront/products/draft-chore-coat').expect(404);
    await restore().expect(201);
    expect(
      await db.auditEvent.count({
        where: { resourceId: saved.body.data.id, action: 'CATALOG_PRODUCT_RESTORED' },
      }),
    ).toBe(1);
    const pricing = '/api/v1/pricing/admin/price-lists';
    const bearer = { type: 'bearer' as const };
    const listResponse = await request(server)
      .post(pricing)
      .auth(login.accessToken, bearer)
      .set('origin', origin)
      .send({ marketCode: 'GB', currencyCode: 'GBP', name: 'Test GBP' })
      .expect(201);
    const listId = listResponse.body.data.id;
    const sku = await db.productVariant.findUniqueOrThrow({ where: { sku: 'TEST-COTTON-NAVY-M' } });
    const item = {
      variantId: sku.id,
      amountMinorUnits: '9007199254740993',
      compareAtAmountMinorUnits: '9007199254740994',
    };
    const bulk = () =>
      request(server)
        .post(pricing + '/' + listId + '/items/bulk-upsert')
        .auth(login.accessToken, bearer)
        .set('origin', origin);
    await bulk()
      .send({ items: [item, item] })
      .expect(400);
    await bulk()
      .send({ items: [item] })
      .expect(201);
    const prices = await request(server)
      .get(pricing + '/' + listId + '/items')
      .auth(login.accessToken, bearer)
      .expect(200);
    expect(prices.body.data).toMatchObject({
      total: 1,
      data: [
        {
          amountMinorUnits: item.amountMinorUnits,
          compareAtAmountMinorUnits: item.compareAtAmountMinorUnits,
        },
      ],
    });
    await request(server)
      .patch(pricing + '/' + listId)
      .auth(login.accessToken, bearer)
      .set('origin', origin)
      .send({ isActive: false })
      .expect(200);
  });
  beforeAll(async () => {
    app = await createTestApp();
    db = app.get(PrismaService);
    const parent = await db.category.create({
      data: { slug: 'test-men', nameTranslations: { en: 'Men' }, audience: 'MEN' },
    });
    parentId = parent.id;
    const category = await db.category.create({
      data: { slug: 'test-shirts', parentId, nameTranslations: { en: 'Shirts' }, audience: 'MEN' },
    });
    const brand = await db.brand.findUniqueOrThrow({ where: { slug: 'veyora' } });
    const warehouse = await db.warehouse.findFirstOrThrow({ where: { isActive: true } });
    await db.product.create({
      data: {
        slug,
        brandId: brand.id,
        categoryId: category.id,
        status: 'ACTIVE',
        audience: 'MEN',
        titleTranslations: { en: 'Brushed Cotton Shirt' },
        descriptionTranslations: { en: 'A brushed cotton shirt.' },
        season: 'Autumn and winter',
        attributes: { create: { name: 'Occasion', value: 'Smart casual', sortOrder: 0 } },
        variants: {
          create: {
            sku: 'TEST-COTTON-NAVY-M',
            sizeLabel: 'M',
            colorName: 'Navy',
            balances: {
              create: { warehouseId: warehouse.id, onHandQuantity: 8, reservedQuantity: 3 },
            },
            priceListItems: {
              create: {
                amountMinorUnits: 790000n,
                priceList: { create: { marketCode: 'PK', currencyCode: 'PKR', name: 'Test PK' } },
              },
            },
          },
        },
      },
    });
    const photoVariant = await db.productVariant.findUniqueOrThrow({
      where: { sku: 'TEST-COTTON-NAVY-M' },
    });
    await db.productImage.create({
      data: { productId: photoVariant.productId, variantId: photoVariant.id, url: fixturePhoto },
    });
  });
  afterAll(async () => {
    await app?.close();
  });

  it('returns active markets and filters priced SKUs through visible ancestors', async () => {
    const server = app.getHttpServer();
    const markets = await request(server).get('/api/v1/storefront/markets').expect(200);
    expect(markets.body.data).toEqual([
      expect.objectContaining({
        code: 'PK',
        defaultCurrency: expect.objectContaining({ code: 'PKR' }),
      }),
    ]);
    const page = await request(server)
      .get('/api/v1/storefront/products')
      .query({ category: 'test-men', q: 'cotton', color: 'Navy', size: 'M' })
      .expect(200);
    expect(page.body.data).toMatchObject({
      total: 1,
      currency: 'PKR',
      products: [{ slug, variants: [{ inStock: true, amountMinorUnits: '790000' }] }],
    });
    const winter = await request(server)
      .get('/api/v1/storefront/products')
      .query({ category: 'test-men', season: 'Winter', occasion: 'Smart casual' })
      .expect(200);
    expect(winter.body.data).toMatchObject({ total: 1, products: [{ slug }] });
    const shirts = await request(server)
      .get('/api/v1/storefront/products')
      .query({ category: 'test-men', family: 'shirts' })
      .expect(200);
    expect(shirts.body.data).toMatchObject({ total: 1, products: [{ slug }] });
    const summer = await request(server)
      .get('/api/v1/storefront/products')
      .query({ category: 'test-men', season: 'Summer' })
      .expect(200);
    expect(summer.body.data.total).toBe(0);
    await request(server).get('/api/v1/storefront/products').query({ market: 'GB' }).expect(404);
    await request(server).get('/api/v1/storefront/products').query({ limit: 1000 }).expect(400);
    await request(server)
      .get('/api/v1/storefront/products/' + slug)
      .expect(200);
    await db.category.update({ where: { id: parentId }, data: { isActive: false } });
    await request(server)
      .get('/api/v1/storefront/products/' + slug)
      .expect(404);
  });
  it('persists owner-scoped addresses, wishlist and guest and customer bags', async () => {
    await db.category.update({ where: { id: parentId }, data: { isActive: true } });
    const user = await createTestUser(app);
    const other = await createTestUser(app);
    const auth = app.get(AuthService);
    const owner = await auth.login(user.email, user.password, {});
    const outsider = await auth.login(other.email, other.password, {});
    if (owner.outcome !== 'authenticated' || outsider.outcome !== 'authenticated')
      throw Error('Login failed');
    const server = app.getHttpServer();
    const origin = 'http://localhost:3000';
    const address = {
      fullName: 'Fixture Recipient',
      phoneNumber: '+923001234567',
      addressLine1: 'Unit 2',
      city: 'Lahore',
      countryCode: 'PK',
      isDefault: false,
    };
    const addr = await request(server)
      .post('/api/v1/customer/addresses')
      .auth(owner.accessToken, { type: 'bearer' })
      .set('origin', origin)
      .send(address)
      .expect(201);
    expect(addr.body.data.isDefault).toBe(true);
    await request(server)
      .put('/api/v1/customer/addresses/' + addr.body.data.id)
      .auth(outsider.accessToken, { type: 'bearer' })
      .set('origin', origin)
      .send(address)
      .expect(404);
    const sku = await db.productVariant.findUniqueOrThrow({ where: { sku: 'TEST-COTTON-NAVY-M' } });
    await request(server)
      .put('/api/v1/customer/wishlist/' + sku.productId)
      .auth(owner.accessToken, { type: 'bearer' })
      .set('origin', origin)
      .send({ saved: true })
      .expect(200);
    const otherList = await request(server)
      .get('/api/v1/customer/wishlist')
      .auth(outsider.accessToken, { type: 'bearer' })
      .expect(200);
    expect(otherList.body.data).toEqual([]);
    const ownerList = await request(server)
      .get('/api/v1/customer/wishlist')
      .auth(owner.accessToken, { type: 'bearer' })
      .expect(200);
    expect(ownerList.body.data).toEqual([
      expect.objectContaining({ id: sku.productId, imageUrl: fixturePhoto }),
    ]);
    const agent = request.agent(server);
    await agent
      .put('/api/v1/guest/bag/' + sku.id)
      .set('origin', origin)
      .send({ market: 'PK', quantity: 2 })
      .expect(200);
    const guest = await agent.get('/api/v1/guest/bag').expect(200);
    expect(guest.body.data).toMatchObject({
      subtotal: '1580000',
      lines: [{ quantity: 2, sku: sku.sku, imageUrl: fixturePhoto }],
    });
    await agent
      .put('/api/v1/guest/bag/' + sku.id)
      .set('origin', origin)
      .send({ market: 'PK', quantity: 6 })
      .expect(409);
    const account = await request(server)
      .get('/api/v1/customer/bag')
      .auth(owner.accessToken, { type: 'bearer' })
      .expect(200);
    expect(account.body.data.lines).toEqual([]);
    await request(server)
      .put('/api/v1/customer/bag/' + sku.id)
      .auth(owner.accessToken, { type: 'bearer' })
      .set('origin', origin)
      .send({ market: 'PK', quantity: 1 })
      .expect(200);
    const foreign = await request(server)
      .get('/api/v1/customer/bag')
      .auth(outsider.accessToken, { type: 'bearer' })
      .expect(200);
    expect(foreign.body.data.lines).toEqual([]);
    await agent
      .put('/api/v1/guest/bag/' + sku.id)
      .set('origin', origin)
      .send({ market: 'PK', quantity: 0 })
      .expect(200);
    expect((await agent.get('/api/v1/guest/bag')).body.data.lines).toEqual([]);
  });

  it('requires session MFA and records stock changes exactly once', async () => {
    const manager = await createTestUser(app, { roles: ['INVENTORY_MANAGER'] });
    const auth = app.get(AuthService);
    const initial = await auth.login(manager.email, manager.password, {});
    if (initial.outcome !== 'authenticated') throw Error('Initial login failed');
    const server = app.getHttpServer();
    await request(server).get('/api/v1/admin/inventory/summary').expect(401);
    const mfa = app.get(MfaService);
    const setup = await mfa.beginEnrollment(manager);
    const secret = new URL(setup.otpauthUrl).searchParams.get('secret')!;
    const code = generateSync({ secret });
    await mfa.completeEnrollment(manager.id, code);
    await expect(mfa.beginEnrollment(manager)).rejects.toThrow();
    await request(server)
      .get('/api/v1/admin/inventory/summary')
      .auth(initial.accessToken, { type: 'bearer' })
      .expect(403);
    const challenge = await auth.login(manager.email, manager.password, {});
    if (challenge.outcome !== 'mfa_required') throw Error('Missing MFA challenge');
    const session = await auth.completeMfaLogin(challenge.challengeToken, code, {});
    if (session.outcome !== 'authenticated') throw Error('MFA login failed');
    const balances = await request(server)
      .get('/api/v1/admin/inventory?sku=TEST-COTTON-NAVY-M')
      .auth(session.accessToken, { type: 'bearer' })
      .expect(200);
    const balance = balances.body.data.rows[0];
    const path = '/api/v1/admin/inventory/' + balance.id + '/adjustments';
    const body = { delta: 4, reason: 'Fixture count', requestId: randomUUID() };
    const adjust = (input: typeof body) =>
      request(server)
        .post(path)
        .auth(session.accessToken, { type: 'bearer' })
        .set('origin', 'http://localhost:3000')
        .send(input);
    const [a, b] = await Promise.all([adjust(body), adjust(body)]);
    expect(a.status).toBe(201);
    expect(b.status).toBe(201);
    expect(a.body.data).toEqual(b.body.data);
    expect(a.body.data.balanceAfter).toBe(12);
    await adjust({ ...body, delta: 5 }).expect(409);
    await adjust({ ...body, requestId: randomUUID(), delta: -11 }).expect(409);
    expect(await db.stockMovement.count({ where: { referenceId: body.requestId } })).toBe(1);
    expect(
      await db.auditEvent.count({
        where: { resourceId: balance.id, action: 'INVENTORY_ADJUSTED' },
      }),
    ).toBe(1);
    const movements = '/api/v1/admin/inventory/' + balance.id + '/movements';
    await request(server).get(movements).expect(401);
    await request(server).get(movements).auth(initial.accessToken, { type: 'bearer' }).expect(403);
    const history = await request(server)
      .get(movements)
      .auth(session.accessToken, { type: 'bearer' })
      .expect(200);
    expect(history.body.data).toMatchObject({ page: 1, limit: 25 });
    expect(history.body.data.rows).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          quantityDelta: 4,
          balanceAfter: 12,
          referenceId: body.requestId,
          performedByUserId: manager.id,
        }),
      ]),
    );
    await request(server)
      .get(movements + '?page=0')
      .auth(session.accessToken, { type: 'bearer' })
      .expect(400);
  });
  it('retries an unpaid checkout once, snapshots PKR prices and releases reservations on cancellation', async () => {
    const sku = await db.productVariant.findUniqueOrThrow({ where: { sku: 'TEST-COTTON-NAVY-M' } });
    const agent = request.agent(app.getHttpServer());
    const origin = 'http://localhost:3000';
    const bag = await agent
      .put('/api/v1/guest/bag/' + sku.id)
      .set('origin', origin)
      .send({ market: 'PK', quantity: 2 })
      .expect(200);
    const data = {
      requestId: randomUUID(),
      revision: bag.body.data.revision,
      market: 'PK',
      recipient: 'Fixture',
      phone: '+923001234567',
      street: 'Unit 2',
      street2: 'Second floor',
      city: 'Lahore',
      postalCode: '54000',
    };
    const checkout = (input: typeof data) =>
      agent.post('/api/v1/guest/orders').set('origin', origin).send(input);
    await checkout({ ...data, revision: '0'.repeat(64) }).expect(409);
    const [first, second] = await Promise.all([checkout(data), checkout(data)]);
    expect(first.status).toBe(201);
    expect(second.body.data.id).toBe(first.body.data.id);
    expect(first.body.data).toMatchObject({
      paymentStatus: 'UNPAID',
      totalMinorUnits: '1580000',
      currencyCode: 'PKR',
      shippingAddress: { street2: 'Second floor', postalCode: '54000' },
      items: [{ quantity: 2, unitMinorUnits: '790000' }],
    });
    const id = first.body.data.id;
    await checkout({ ...data, city: 'Other' }).expect(409);
    await request(app.getHttpServer())
      .get('/api/v1/guest/orders/' + id)
      .expect(404);
    expect(await db.stockReservation.count({ where: { orderId: id, status: 'CONFIRMED' } })).toBe(
      1,
    );
    const path = '/api/v1/guest/orders/' + id + '/cancel';
    for (let i = 0; i < 2; i++)
      await agent.post(path).set('origin', origin).type('json').expect(201);
    expect(await db.stockReservation.count({ where: { orderId: id, status: 'RELEASED' } })).toBe(1);
    expect(
      await db.auditEvent.count({
        where: { resourceId: id, action: 'DEVELOPMENT_ORDER_CANCELLED' },
      }),
    ).toBe(1);
    expect((await agent.get('/api/v1/guest/orders/' + id)).body.data.status).toBe('CANCELLED');
  });

  it('lets authorized staff cancel an unpaid development order and releases its reservation once', async () => {
    const server = app.getHttpServer();
    const guest = request.agent(server);
    const origin = 'http://localhost:3000';
    const variant = await db.productVariant.findUniqueOrThrow({
      where: { sku: 'TEST-COTTON-NAVY-M' },
    });
    const bag = await guest
      .put('/api/v1/guest/bag/' + variant.id)
      .set('origin', origin)
      .send({ market: 'PK', quantity: 1 })
      .expect(200);
    const order = await guest
      .post('/api/v1/guest/orders')
      .set('origin', origin)
      .send({
        requestId: randomUUID(),
        revision: bag.body.data.revision,
        market: 'PK',
        recipient: 'Fixture',
        phone: '+923001234567',
        street: 'Unit 2',
        city: 'Lahore',
      })
      .expect(201);
    const id = order.body.data.id;
    const path = '/api/v1/admin/orders/' + id + '/cancel';
    const cancel = (reason = 'Duplicate order') =>
      request(server).post(path).set('origin', origin).send({ reason });
    await cancel().expect(401);

    const customer = await createTestUser(app);
    const manager = await createTestUser(app, { roles: ['ORDER_MANAGER'] });
    const auth = app.get(AuthService);
    for (const account of [customer, manager]) {
      const login = await auth.login(account.email, account.password, {});
      if (login.outcome !== 'authenticated') throw Error('Expected password-only login');
      await cancel().auth(login.accessToken, { type: 'bearer' }).expect(403);
    }

    const mfa = app.get(MfaService);
    const enrollment = await mfa.beginEnrollment(manager);
    const secret = new URL(enrollment.otpauthUrl).searchParams.get('secret')!;
    const code = generateSync({ secret });
    await mfa.completeEnrollment(manager.id, code);
    const challenge = await auth.login(manager.email, manager.password, {});
    if (challenge.outcome !== 'mfa_required') throw Error('Expected MFA challenge');
    const login = await auth.completeMfaLogin(challenge.challengeToken, code, {});
    if (login.outcome !== 'authenticated') throw Error('Expected MFA login');
    const authorize = (operation: ReturnType<typeof cancel>) =>
      operation.auth(login.accessToken, { type: 'bearer' });
    await authorize(cancel(' ')).expect(400);
    await authorize(cancel()).set('origin', 'http://localhost:3999').expect(403);
    await db.commerceOrder.update({ where: { id }, data: { paymentStatus: 'PAID' } });
    await authorize(cancel()).expect(409);
    expect(await db.stockReservation.count({ where: { orderId: id, status: 'CONFIRMED' } })).toBe(
      1,
    );
    await db.commerceOrder.update({ where: { id }, data: { paymentStatus: 'UNPAID' } });
    const results = await Promise.all([
      authorize(cancel()).expect(200),
      authorize(cancel()).expect(200),
    ]);
    for (const result of results) expect(result.body.data).toEqual({ id, status: 'CANCELLED' });
    expect(await db.stockReservation.count({ where: { orderId: id, status: 'RELEASED' } })).toBe(1);
    const events = await db.auditEvent.findMany({
      where: { resourceId: id, action: 'DEVELOPMENT_ORDER_CANCELLED' },
    });
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      actorId: manager.id,
      afterState: { status: 'CANCELLED', source: 'STAFF', reason: 'Duplicate order' },
    });
    const warehouse = await db.warehouse.findFirstOrThrow({ where: { isActive: true } });
    vi.stubEnv('CHECKOUT_PICKUP_ADDRESS', 'Fixture pickup counter');
    vi.stubEnv('CHECKOUT_PICKUP_WAREHOUSE_CODE', warehouse.code);
    try {
      const emptyCounter = await db.warehouse.create({
        data: {
          code: 'TEST-PICKUP-EMPTY',
          name: 'Empty pickup counter',
          countryCode: 'PK',
          city: 'Lahore',
          addressLine: 'Fixture counter without stock',
        },
      });
      vi.stubEnv('CHECKOUT_PICKUP_WAREHOUSE_CODE', emptyCounter.code);
      const productAtEmptyCounter = await request(server)
        .get('/api/v1/storefront/products?market=PK')
        .expect(200);
      expect(
        productAtEmptyCounter.body.data.products.flatMap(
          (entry: { variants: { id: string; inStock: boolean }[] }) => entry.variants,
        ),
      ).toEqual(
        expect.arrayContaining([expect.objectContaining({ id: variant.id, inStock: false })]),
      );
      await guest
        .put('/api/v1/guest/bag/' + variant.id)
        .set('origin', origin)
        .send({ market: 'PK', quantity: 1 })
        .expect(409);
      const availableAtEmptyCounter = await request(server)
        .get('/api/v1/storefront/products?market=PK&inStock=true')
        .expect(200);
      expect(availableAtEmptyCounter.body.data).toMatchObject({ total: 0, products: [] });
      vi.stubEnv('CHECKOUT_PICKUP_WAREHOUSE_CODE', warehouse.code);

      const options = await request(server)
        .get('/api/v1/storefront/checkout-options?market=PK')
        .expect(200);
      expect(options.body.data).toEqual({
        mode: 'pay-at-pickup',
        pickupAddress: 'Fixture pickup counter',
      });
      const before = await db.inventoryBalance.findFirstOrThrow({
        where: { variantId: variant.id, warehouseId: warehouse.id },
      });
      const quote = await guest
        .put('/api/v1/guest/bag/' + variant.id)
        .set('origin', origin)
        .send({ market: 'PK', quantity: 1 })
        .expect(200);
      const pickup = await guest
        .post('/api/v1/guest/orders')
        .set('origin', origin)
        .send({
          requestId: randomUUID(),
          revision: quote.body.data.revision,
          market: 'PK',
          recipient: 'Fixture',
          phone: '+923001234567',
        })
        .expect(201);
      expect(pickup.body.data).toMatchObject({
        paymentStatus: 'UNPAID',
        paymentMethod: 'PAY_AT_PICKUP',
        deliveryMethod: 'STORE_PICKUP',
        shippingAddress: { street: 'Fixture pickup counter' },
      });
      const pickupId = pickup.body.data.id;
      const complete = (amount: string) =>
        request(server)
          .post('/api/v1/admin/orders/' + pickupId + '/complete-pickup')
          .set('origin', origin)
          .send({ paidMinorUnits: amount });
      await complete('790000').expect(401);
      await authorize(complete('1')).expect(409);
      const confirmed = await Promise.all([
        authorize(complete('790000')).expect(200),
        authorize(complete('790000')).expect(200),
      ]);
      for (const result of confirmed)
        expect(result.body.data).toEqual({
          id: pickupId,
          status: 'FULFILLED',
          paymentStatus: 'PAID',
        });
      const movements = await db.stockMovement.findMany({ where: { referenceId: pickupId } });
      expect(movements).toHaveLength(1);
      expect(movements[0]).toMatchObject({ quantityDelta: -1, performedByUserId: manager.id });
      expect(
        await db.inventoryBalance.findUniqueOrThrow({ where: { id: before.id } }),
      ).toMatchObject({
        onHandQuantity: before.onHandQuantity - 1,
        reservedQuantity: before.reservedQuantity,
      });
      expect(
        await db.auditEvent.count({
          where: { resourceId: pickupId, action: 'PICKUP_ORDER_FULFILLED' },
        }),
      ).toBe(1);
    } finally {
      vi.unstubAllEnvs();
    }
  });
});
