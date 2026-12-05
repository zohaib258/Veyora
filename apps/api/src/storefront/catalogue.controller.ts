import { Controller, Get, NotFoundException, Param, Query } from '@nestjs/common';
import { Type } from 'class-transformer';
import { IsEnum, IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { createSuccessResponse } from '@veyora/contracts';
import { Prisma } from '@veyora/database';
import { MarketCode } from '@veyora/types';
import { PrismaService } from '../database/prisma.service';
import { RequirePublic, RateLimit } from '../iam/decorators/auth.decorators';
import { checkoutMode } from '../customer/checkout-mode';

class MarketQuery {
  @IsEnum(MarketCode) market: MarketCode = MarketCode.PK;
}

const garmentCategories = {
  suits: ['suits', 'blazers'],
  shirts: ['shirts', 'tops', 'blouses'],
  pants: ['pants', 'trousers', 'chinos', 'joggers'],
  jeans: ['jeans'],
  shorts: ['shorts'],
  dresses: ['dresses', 'skirts'],
  layers: ['jackets', 'coats', 'knitwear', 'sweatshirts', 'layers'],
};

class BrowseQuery extends MarketQuery {
  @Type(() => Number) @IsInt() @Min(1) @Max(10000) page = 1;
  @Type(() => Number) @IsInt() @Min(1) @Max(60) limit = 24;
  @IsOptional() @IsString() @MaxLength(100) q?: string;
  @IsOptional() @IsString() @MaxLength(150) category?: string;
  @IsOptional() @IsString() @MaxLength(50) color?: string;
  @IsOptional() @IsString() @MaxLength(30) size?: string;
  @IsOptional() @IsIn(['Winter', 'Summer']) season?: 'Winter' | 'Summer';
  @IsOptional() @IsIn(['true']) inStock?: 'true';
  @IsOptional() @IsIn(['Formal', 'Smart casual', 'Casual']) occasion?:
    'Formal' | 'Smart casual' | 'Casual';
  @IsOptional() @IsIn(Object.keys(garmentCategories)) family?: keyof typeof garmentCategories;
}

@Controller({ path: 'storefront', version: '1' })
@RequirePublic()
@RateLimit({ limit: 180, windowSeconds: 60, scope: 'storefront' })
export class StorefrontController {
  constructor(private readonly db: PrismaService) {}

  @Get('markets')
  async markets() {
    const markets = await this.db.market.findMany({
      where: { isActive: true, defaultCurrency: { isActive: true } },
      select: {
        code: true,
        name: true,
        defaultLocale: true,
        defaultCurrency: { select: { code: true, name: true, symbol: true, decimalDigits: true } },
      },
      orderBy: { code: 'asc' },
    });
    return createSuccessResponse(markets);
  }

  @Get('products')
  async products(@Query() query: BrowseQuery) {
    return createSuccessResponse(await this.browse(query));
  }

  @Get('checkout-options')
  async checkoutOptions(@Query() query: MarketQuery) {
    const option = checkoutMode(query.market);
    if (option.mode !== 'pay-at-pickup') return createSuccessResponse({ mode: option.mode });
    const warehouse = await this.db.warehouse.findFirst({
      where: { code: option.warehouseCode, isActive: true },
      select: { id: true },
    });
    return createSuccessResponse(
      warehouse
        ? { mode: option.mode, pickupAddress: option.pickupAddress }
        : { mode: 'unavailable' },
    );
  }

  @Get('products/:slug')
  async detail(@Param('slug') slug: string, @Query() query: MarketQuery) {
    const result = await this.browse({ ...query, page: 1, limit: 1 }, slug);
    if (!result.products[0]) throw new NotFoundException('Product unavailable.');
    return createSuccessResponse({
      market: query.market,
      currency: result.currency,
      product: result.products[0],
    });
  }

  private async browse(query: BrowseQuery, slug?: string) {
    return this.db.$transaction(
      async (tx) => {
        const market = await tx.market.findFirst({
          where: { code: query.market, isActive: true, defaultCurrency: { isActive: true } },
          select: { defaultCurrencyCode: true },
        });
        if (!market) throw new NotFoundException('Market unavailable.');
        const checkout = checkoutMode(query.market);
        const pickupWarehouse =
          checkout.mode === 'pay-at-pickup' ? checkout.warehouseCode : undefined;
        const now = new Date();
        const list = {
          marketCode: query.market,
          currencyCode: market.defaultCurrencyCode,
          isActive: true,
          validFrom: { lte: now },
          OR: [{ validTo: null }, { validTo: { gt: now } }],
        };
        const categories = await tx.$queryRaw<{ id: string; slug: string }[]>(Prisma.sql`
        WITH RECURSIVE visible(id, slug, matched) AS (
          SELECT id, slug, (slug = ${query.category ?? ''} OR
            (${query.category === 'accessories'} AND slug IN ('bags', 'footwear')))
          FROM categories WHERE parent_id IS NULL AND is_active
          UNION ALL SELECT c.id, c.slug, v.matched OR c.slug = ${query.category ?? ''} FROM categories c
          JOIN visible v ON c.parent_id = v.id WHERE c.is_active
        ) SELECT id, slug FROM visible WHERE ${!query.category} OR matched
      `);
        const family = query.family ? garmentCategories[query.family] : undefined;
        const categoryIds = categories
          .filter(
            ({ slug: category }) =>
              !family || family.some((part) => category === part || category.endsWith('-' + part)),
          )
          .map(({ id }) => id);
        const variant: Prisma.ProductVariantWhereInput = {
          isActive: true,
          colorName: query.color,
          sizeLabel: query.size,
          priceListItems: { some: { priceList: list } },
          ...(query.inStock
            ? {
                balances: {
                  some: {
                    onHandQuantity: { gt: tx.inventoryBalance.fields.reservedQuantity },
                    warehouse: { isActive: true, code: pickupWarehouse },
                  },
                },
              }
            : {}),
        };
        const where: Prisma.ProductWhereInput = {
          slug,
          status: 'ACTIVE',
          archivedAt: null,
          brand: { isActive: true },
          categoryId: { in: categoryIds },
          ...(query.season ? { season: { contains: query.season, mode: 'insensitive' } } : {}),
          ...(query.occasion
            ? {
                attributes: {
                  some: {
                    name: { equals: 'Occasion', mode: 'insensitive' },
                    value: { equals: query.occasion, mode: 'insensitive' },
                  },
                },
              }
            : {}),
          variants: { some: variant },
          ...(query.q
            ? {
                OR: [
                  { slug: { contains: query.q.trim().toLowerCase().replace(/\s+/g, '-') } },
                  {
                    titleTranslations: {
                      path: ['en'],
                      string_contains: query.q.trim(),
                      mode: 'insensitive',
                    },
                  },
                ],
              }
            : {}),
        };
        const total = await tx.product.count({ where });
        const products = await tx.product.findMany({
          where,
          skip: (query.page - 1) * query.limit,
          take: query.limit,
          orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
          select: {
            id: true,
            slug: true,
            titleTranslations: true,
            descriptionTranslations: true,
            collection: true,
            season: true,
            fabricComposition: true,
            fitType: true,
            careInstructions: true,
            seoMetadata: true,
            attributes: { select: { name: true, value: true }, orderBy: { sortOrder: 'asc' } },
            brand: { select: { name: true, slug: true } },
            category: { select: { slug: true, nameTranslations: true } },
            sizeChart: {
              select: { audience: true, name: true, unit: true, dimensionsMatrix: true },
            },
            images: {
              where: { variantId: null, retiredAt: null },
              orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }, { id: 'asc' }],
              select: { url: true, altText: true, sortOrder: true },
            },
            variants: {
              where: variant,
              orderBy: { sku: 'asc' },
              select: {
                id: true,
                sku: true,
                colorName: true,
                colorHex: true,
                sizeLabel: true,
                images: {
                  where: { retiredAt: null },
                  orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
                  select: { url: true, altText: true, sortOrder: true },
                },
                balances: {
                  where: { warehouse: { isActive: true, code: pickupWarehouse } },
                  select: { onHandQuantity: true, reservedQuantity: true },
                },
                priceListItems: {
                  where: { priceList: list },
                  select: { amountMinorUnits: true, compareAtAmountMinorUnits: true },
                },
              },
            },
          },
        });
        return {
          market: query.market,
          currency: market.defaultCurrencyCode,
          page: query.page,
          limit: query.limit,
          total,
          products: products.map((product) => ({
            ...product,
            variants: product.variants.map(({ balances, priceListItems, ...sku }) => ({
              ...sku,
              inStock: balances.some((b) => b.onHandQuantity > b.reservedQuantity),
              amountMinorUnits: priceListItems[0]!.amountMinorUnits.toString(),
              compareAtAmountMinorUnits:
                priceListItems[0]!.compareAtAmountMinorUnits?.toString() ?? null,
            })),
          })),
        };
      },
      { isolationLevel: 'RepeatableRead' },
    );
  }
}
