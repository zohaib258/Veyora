import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parse } from 'dotenv';
import { PrismaClient, createPgAdapter } from '../dist/index.js';

const root = new URL('../../../', import.meta.url);
const directory = new URL('./', import.meta.url);
const manifests = readdirSync(directory)
  .filter((name) => /^v\d+\.json$/.test(name))
  .sort((a, b) => Number(a.slice(1, -5)) - Number(b.slice(1, -5)))
  .map((name) => {
    const manifest = JSON.parse(readFileSync(new URL(name, directory), 'utf8'));
    assert.equal(
      manifest.version,
      Number(name.slice(1, -5)),
      'Manifest version must match ' + name,
    );
    assert(Array.isArray(manifest.products), 'Products missing in ' + name);
    return manifest;
  });
const markets = { PKR: 'PK', GBP: 'GB', USD: 'US', AED: 'AE', SAR: 'SA', EUR: 'DE' };
const targets = {
  men: 250,
  women: 300,
  kids: 150,
  footwear: 100,
  accessories: 100,
  bags: 50,
  lifestyle: 50,
};
const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const seen = new Set();
function unique(key) {
  assert(!seen.has(key), 'Duplicate catalogue key: ' + key);
  seen.add(key);
}
function uuid(key) {
  const bytes = createHash('sha256')
    .update('veyora:dev-catalogue:' + key)
    .digest();
  bytes[6] = (bytes[6] & 15) | 80;
  bytes[8] = (bytes[8] & 63) | 128;
  return bytes
    .subarray(0, 16)
    .toString('hex')
    .replace(/^(........)(....)(....)(....)(............)$/, '$1-$2-$3-$4-$5');
}
function photoPath(p, photo) {
  return '/images/catalogue/' + p.assetFolder + '/' + photo + '.jpg';
}
function measurements(p) {
  if (p.measurements === null) return null;
  const specification = p.measurements ?? {
    columns: [
      { key: 'chest', label: 'Chest circumference', values: p.chest },
      { key: 'length', label: 'Back length', values: p.length },
    ],
    instructions:
      'Lay the garment flat. Double the measurement across the chest beneath the armholes. Measure the length from the base of the back collar to the hem.',
  };
  assert(
    specification.instructions?.trim() &&
      specification.columns.length > 0 &&
      specification.columns.length <= 12,
    'Measurement instructions and columns required',
  );
  const columns = specification.columns;
  assert.equal(
    new Set(columns.map((c) => c.key)).size,
    columns.length,
    'Duplicate measurement column',
  );
  for (const col of columns) {
    assert(slugPattern.test(col.key) && col.label?.trim(), 'Invalid measurement column');
    assert(
      col.values.length === p.sizes.length &&
        col.values.every((value) => Number.isFinite(value) && value > 0 && value <= 1000),
      'Invalid measurement values',
    );
  }
  return {
    columns: columns.map((c) => ({ key: c.key, label: { en: c.label }, unit: 'CM' })),
    rows: p.sizes.map((size, i) => ({
      size,
      values: Object.fromEntries(columns.map((col) => [col.key, col.values[i]])),
    })),
    notes: { en: specification.instructions },
  };
}
function attributes(p) {
  const entries = { 'Product type': p.type, 'Short description': p.short, ...p.attributes };
  assert(
    Object.entries(entries).every(
      ([name, value]) =>
        name.trim() &&
        name.length <= 50 &&
        typeof value === 'string' &&
        value.trim() &&
        value.length <= 255,
    ),
  );
  return Object.entries(entries).map(([name, value], sortOrder) => ({ name, value, sortOrder }));
}
function validate(p) {
  for (const key of ['slug', 'assetFolder', 'department', 'category'])
    assert(slugPattern.test(p[key]));
  unique('product:' + p.slug);
  unique('title:' + p.title.trim().toLowerCase());
  unique('description:' + p.description.trim().toLowerCase());
  assert(Object.hasOwn(targets, p.cohort ?? p.department), 'Unknown catalogue cohort');
  assert(p.sizes.length && new Set(p.sizes).size === p.sizes.length);
  for (const field of [
    'title',
    'description',
    'short',
    'audience',
    'type',
    'collection',
    'season',
    'fabric',
    'fit',
    'care',
    'seoTitle',
    'seoDescription',
  ])
    assert(p[field]?.trim());
  assert(p.fit.length <= 50, 'Fit exceeds the 50-character catalogue limit');
  assert(p.fabric.length <= 200, 'Fabric exceeds the 200-character catalogue limit');
  measurements(p);
  attributes(p);
  assert.deepEqual(Object.keys(p.prices).sort(), Object.keys(markets).sort());
  for (const amount of Object.values(p.prices)) assert(Number.isSafeInteger(amount) && amount > 0);
  assert(p.colors.length);
  const digest = createHash('sha256').update(JSON.stringify(p));
  for (const color of p.colors) {
    unique(p.slug + ':' + color.name.trim().toLowerCase());
    assert(/^#[a-f0-9]{6}$/i.test(color.hex));
    assert(
      color.stock.length === p.sizes.length &&
        color.stock.every((v) => Number.isSafeInteger(v) && v >= 0),
    );
    for (const size of p.sizes) {
      const sku = (p.skuPrefix + '-' + color.code + '-' + size).toUpperCase();
      assert(/^[A-Z0-9_-]{1,64}$/.test(sku), 'SKU contains unsupported characters');
      unique('sku:' + sku);
    }
    assert(color.photos.length >= 2);
    for (const photo of color.photos) {
      assert(slugPattern.test(photo));
      unique('photo:' + photoPath(p, photo));
      const image = readFileSync(new URL('apps/web/public' + photoPath(p, photo), root));
      assert(
        image.length > 1024 &&
          image.length <= 3 * 1024 * 1024 &&
          image.readUInt16BE(0) === 0xffd8 &&
          image.readUInt16BE(image.length - 2) === 0xffd9,
      );
      unique('photo-content:' + createHash('sha256').update(image).digest('hex'));
      digest.update(image);
    }
  }
  return digest.digest('hex');
}
async function category(tx, slug, audience, parentId) {
  const existing = await tx.category.findUnique({ where: { slug } });
  if (existing) {
    assert(
      existing.parentId === parentId && existing.audience === audience && existing.isActive,
      'Conflicting category: ' + slug,
    );
    return existing;
  }
  return tx.category.create({
    data: {
      id: uuid('category:' + slug),
      slug,
      parentId,
      audience,
      nameTranslations: { en: slug.replaceAll('-', ' ') },
    },
  });
}
async function importProduct(tx, p, checksum, version) {
  const id = uuid('product:' + p.slug);
  const action = 'DEV_CATALOGUE_IMPORTED';
  const prior = await tx.auditEvent.findFirst({ where: { action, resourceId: id } });
  if (prior) {
    assert.equal(prior.afterState.checksum, checksum, 'Manifest changed after import');
    assert(await tx.product.findUnique({ where: { id } }), 'Previously imported product missing');
    return 'already imported';
  }
  const brand = await tx.brand.findUniqueOrThrow({ where: { slug: 'veyora' } });
  const warehouse = await tx.warehouse.findUniqueOrThrow({ where: { code: 'LHR-WH-01' } });
  assert(brand.isActive && warehouse.isActive);
  const parent = await category(tx, p.department, p.audience, null);
  const child = await category(tx, p.category, p.audience, parent.id);
  const matrix = measurements(p);
  const chart = matrix
    ? await tx.sizeChart.create({
        data: {
          id: uuid('chart:' + p.slug),
          name: p.title + ' measurements',
          categoryId: child.id,
          audience: p.audience,
          unit: 'CM',
          dimensionsMatrix: matrix,
        },
      })
    : null;
  await tx.product.create({
    data: {
      id,
      slug: p.slug,
      brandId: brand.id,
      categoryId: child.id,
      sizeChartId: chart?.id,
      titleTranslations: { en: p.title },
      descriptionTranslations: { en: p.description },
      audience: p.audience,
      collection: p.collection,
      season: p.season,
      fabricComposition: p.fabric,
      fitType: p.fit,
      careInstructions: p.care,
      status: 'ACTIVE',
      seoMetadata: { title: p.seoTitle, description: p.seoDescription },
      attributes: {
        create: attributes(p),
      },
    },
  });
  const lists = [];
  for (const [currencyCode, marketCode] of Object.entries(markets)) {
    const market = await tx.market.findUniqueOrThrow({ where: { code: marketCode } });
    assert.equal(market.defaultCurrencyCode, currencyCode);
    const listId = uuid('price-list:' + marketCode);
    const existing = await tx.priceList.findUnique({
      where: { marketCode_currencyCode: { marketCode, currencyCode } },
    });
    if (existing) assert.equal(existing.id, listId, 'An existing price list needs operator review');
    const list =
      existing ??
      (await tx.priceList.create({
        data: {
          id: listId,
          name: 'Development catalogue ' + marketCode,
          marketCode,
          currencyCode,
          validFrom: new Date('2026-01-01T00:00:00Z'),
        },
      }));
    lists.push({ priceListId: list.id, amountMinorUnits: BigInt(p.prices[currencyCode]) });
    if (market.isActive) {
      const now = new Date();
      const currency = await tx.currency.findUniqueOrThrow({ where: { code: currencyCode } });
      assert(
        currency.isActive &&
          list.isActive &&
          list.validFrom <= now &&
          (!list.validTo || list.validTo > now),
        'Current active-market price list required for ' + marketCode,
      );
    }
  }
  for (const color of p.colors) {
    for (const [i, sizeLabel] of p.sizes.entries()) {
      const sku = (p.skuPrefix + '-' + color.code + '-' + sizeLabel).toUpperCase();
      const variantId = uuid('variant:' + sku);
      const qty = color.stock[i];
      await tx.productVariant.create({
        data: {
          id: variantId,
          productId: id,
          sku,
          sizeLabel,
          colorName: color.name,
          colorHex: color.hex,
          balances: { create: { warehouseId: warehouse.id, onHandQuantity: qty } },
          priceListItems: { create: lists },
        },
      });
      await tx.productImage.createMany({
        data: color.photos.map((photo, index) => ({
          productId: id,
          variantId,
          url: photoPath(p, photo),
          sortOrder: index,
          altText:
            p.title +
            ' in ' +
            color.name +
            ', ' +
            (p.photoViews?.[index] ?? photo.split('-').at(-1) + ' view'),
        })),
      });
      if (qty)
        await tx.stockMovement.create({
          data: {
            variantId,
            warehouseId: warehouse.id,
            movementType: 'PURCHASE_RECEIPT',
            quantityDelta: qty,
            balanceAfter: qty,
            referenceType: 'DEV_OPENING_STOCK',
            referenceId: sku,
            notes: 'Development catalogue opening inventory',
          },
        });
    }
  }
  await tx.auditEvent.create({
    data: {
      actorType: 'SYSTEM',
      action,
      resourceType: 'PRODUCT',
      resourceId: id,
      correlationId: id,
      afterState: { version, checksum },
    },
  });
  return 'imported';
}

async function main() {
  const args = process.argv.slice(2);
  const apply = args.includes('--apply');
  assert(
    !(apply && args.includes('--dry-run')) &&
      args.every(
        (arg) =>
          ['--apply', '--dry-run', '--require-target'].includes(arg) ||
          /^--(?:start-after|limit)=.+$/.test(arg),
      ),
    'Invalid import flags',
  );
  const entries = manifests.flatMap(({ products, version }) =>
    products.map((p) => {
      try {
        return { p, version, checksum: validate(p) };
      } catch (error) {
        throw new Error('Invalid product ' + (p.slug ?? '(missing slug)') + ': ' + error.message);
      }
    }),
  );
  const counts = Object.fromEntries(Object.keys(targets).map((group) => [group, 0]));
  let skus = 0,
    images = 0,
    stock = 0;
  for (const { p } of entries) {
    counts[p.cohort ?? p.department]++;
    for (const colour of p.colors) {
      skus += p.sizes.length;
      images += colour.photos.length;
      stock += colour.stock.reduce((sum, n) => sum + n, 0);
    }
  }
  const deficits = Object.fromEntries(
    Object.entries(targets).map(([group, target]) => [group, Math.max(0, target - counts[group])]),
  );
  console.log(
    JSON.stringify(
      {
        products: entries.length,
        skus,
        files: images,
        marketPrices: skus * Object.keys(markets).length,
        physicalStock: stock,
        distribution: counts,
        deficits,
      },
      null,
      2,
    ),
  );
  if (args.includes('--require-target'))
    assert(
      Object.values(deficits).every((n) => n === 0) && stock >= 1000,
      'Catalogue acceptance targets are still open.',
    );
  const after = args.find((arg) => arg.startsWith('--start-after='))?.split('=')[1];
  const cursor = after ? entries.findIndex((row) => row.p.slug === after) : -1;
  if (after) assert(cursor >= 0, 'Unknown resume slug');
  const limit = Number(
    args.find((arg) => arg.startsWith('--limit='))?.split('=')[1] ?? entries.length,
  );
  assert(Number.isSafeInteger(limit) && limit > 0, 'Use a positive batch limit');
  const batch = entries.slice(cursor + 1, cursor + 1 + limit);
  if (!apply) return;
  const env = parse(readFileSync(fileURLToPath(new URL('.env', root))));
  for (const key of ['DATABASE_URL', 'DIRECT_URL']) {
    const u = new URL(process.env[key] ?? env[key]);
    assert(
      u.protocol === 'postgresql:' &&
        u.hostname === 'localhost' &&
        u.port === '5433' &&
        u.pathname === '/veyora_dev' &&
        u.search === '?schema=public',
      'Unexpected database target',
    );
  }
  const db = new PrismaClient({
    adapter: createPgAdapter(process.env.DIRECT_URL ?? env.DIRECT_URL),
  });
  try {
    const outcomes = { imported: 0, skipped: 0, lastProcessed: null };
    for (const { p, checksum, version } of batch) {
      const result = await db.$transaction((tx) => importProduct(tx, p, checksum, version), {
        isolationLevel: 'Serializable',
        timeout: 60000,
      });
      console.log(p.slug + ' ' + result);
      outcomes[result === 'imported' ? 'imported' : 'skipped']++;
      outcomes.lastProcessed = p.slug;
    }
    console.log(JSON.stringify(outcomes));
  } finally {
    await db.$disconnect();
  }
}
main().catch((error) => {
  console.error(
    'Catalogue import failed:',
    error instanceof assert.AssertionError || error.message.startsWith('Invalid product ')
      ? error.message
      : (error.code ?? error.name),
  );
  process.exitCode = 1;
});
