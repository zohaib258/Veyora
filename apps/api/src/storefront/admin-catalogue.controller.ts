import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  Get,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min } from 'class-validator';
import type { Request } from 'express';
import { createSuccessResponse } from '@veyora/contracts';
import { Permission } from '@veyora/types';
import { Prisma } from '@veyora/database';
import { z } from 'zod';
import { PrismaService } from '../database/prisma.service';
import { RequirePermissions } from '../iam/decorators/auth.decorators';
import { BrowserWriteGuard } from '../iam/guards/browser-write.guard';

class Page {
  @Type(() => Number) @IsInt() @Min(1) @Max(10000) page = 1;
  @Type(() => Number) @IsInt() @Min(1) @Max(100) limit = 25;
}
class Brands extends Page {
  @IsOptional() @IsIn(['true', 'false']) isActive?: string;
  @IsOptional() @IsString() @MaxLength(100) search?: string;
}
class Charts extends Page {
  @IsOptional() @IsIn(['MEN', 'WOMEN', 'KIDS', 'UNISEX']) audience?: string;
}
class Products extends Page {
  @IsOptional() @IsIn(['ACTIVE', 'DRAFT', 'ARCHIVED']) status?: string;
  @IsOptional() @IsIn(['MEN', 'WOMEN', 'KIDS', 'UNISEX']) audience?: string;
  @IsOptional() @IsUUID() categoryId?: string;
  @IsOptional() @IsUUID() brandId?: string;
  @IsOptional() @IsString() @MaxLength(100) q?: string;
}
const include = {
  category: true,
  brand: true,
  sizeChart: true,
  attributes: { orderBy: { sortOrder: 'asc' } },
  images: { where: { retiredAt: null }, orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] },
  variants: {
    orderBy: { sku: 'asc' },
    include: { balances: { select: { onHandQuantity: true } } },
  },
} satisfies Prisma.ProductInclude;
type ProductRecord = Prisma.ProductGetPayload<{ include: typeof include }>;
const categoryRow = <T extends object>(row: T) => ({ ...row, imageUrl: null });
function productRow(row: ProductRecord, inventory: boolean) {
  return {
    ...row,
    category: categoryRow(row.category),
    variants: row.variants.map(({ balances, ...variant }) => ({
      ...variant,
      ...(inventory ? { stockOnHand: balances.reduce((sum, b) => sum + b.onHandQuantity, 0) } : {}),
    })),
  };
}
const localized = (max: number) =>
  z.object({ en: z.string().trim().min(1).max(max), ur: z.string().trim().max(max).optional() });
const productInput = z.object({
  categoryId: z.string().uuid(),
  brandId: z.string().uuid(),
  sizeChartId: z.string().uuid().nullable(),
  slug: z
    .string()
    .trim()
    .max(200)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
    .optional(),
  titleTranslations: localized(200),
  descriptionTranslations: localized(12000),
  audience: z.enum(['MEN', 'WOMEN', 'KIDS', 'UNISEX']),
  season: z.string().trim().max(50).nullable(),
  collection: z.string().trim().max(100).nullable(),
  fabricComposition: z.string().trim().max(200).nullable(),
  fitType: z.string().trim().max(50).nullable(),
  careInstructions: z.string().trim().max(6000).nullable(),
  seoMetadata: z
    .object({
      title: z.string().max(200).optional(),
      description: z.string().max(500).optional(),
      keywords: z.array(z.string().max(100)).max(30).optional(),
      canonicalUrl: z
        .string()
        .url()
        .max(500)
        .refine((url) => url.startsWith('https://'))
        .optional(),
    })
    .nullable(),
  status: z.enum(['DRAFT', 'ACTIVE']).optional(),
});
function pagination<T>(data: T[], total: number, { page, limit }: Page) {
  return { data, page, limit, total, totalPages: Math.ceil(total / limit) };
}

@Controller({ path: 'admin/catalog', version: '1' })
@UseGuards(BrowserWriteGuard)
export class AdminCatalogueController {
  constructor(private readonly db: PrismaService) {}

  private async inventory(req: Request) {
    const user = req.user;
    if (!user?.sessionMfaVerified) return false;
    return Boolean(
      await this.db.rolePermission.findFirst({
        where: { roleId: { in: user.roles }, permissionId: Permission.INVENTORY_READ },
        select: { roleId: true },
      }),
    );
  }
  @Get('categories')
  @RequirePermissions(Permission.CATALOG_READ)
  async categories() {
    const rows = await this.db.category.findMany({
      orderBy: [{ displayOrder: 'asc' }, { slug: 'asc' }],
    });
    return createSuccessResponse(rows.map(categoryRow));
  }
  @Get('categories/:id')
  @RequirePermissions(Permission.CATALOG_READ)
  async category(@Param('id', ParseUUIDPipe) id: string) {
    const row = await this.db.category.findUnique({ where: { id } });
    if (!row) throw new NotFoundException('Category unavailable.');
    return createSuccessResponse(categoryRow(row));
  }
  @Get('size-charts')
  @RequirePermissions(Permission.CATALOG_READ)
  async charts(@Query() q: Charts) {
    const where = { audience: q.audience };
    const [total, rows] = await this.db.$transaction(
      [
        this.db.sizeChart.count({ where }),
        this.db.sizeChart.findMany({
          where,
          skip: (q.page - 1) * q.limit,
          take: q.limit,
          orderBy: [{ name: 'asc' }, { id: 'asc' }],
        }),
      ],
      { isolationLevel: 'RepeatableRead' },
    );
    return createSuccessResponse(pagination(rows, total, q));
  }
  @Get('brands')
  @RequirePermissions(Permission.CATALOG_READ)
  async brands(@Query() q: Brands) {
    const where: Prisma.BrandWhereInput = {
      isActive: q.isActive === undefined ? undefined : q.isActive === 'true',
      name: { contains: q.search?.trim(), mode: 'insensitive' },
    };
    const [total, rows] = await this.db.$transaction(
      [
        this.db.brand.count({ where }),
        this.db.brand.findMany({
          where,
          skip: (q.page - 1) * q.limit,
          take: q.limit,
          orderBy: [{ name: 'asc' }, { id: 'asc' }],
        }),
      ],
      { isolationLevel: 'RepeatableRead' },
    );
    return createSuccessResponse(pagination(rows, total, q));
  }
  @Get('products')
  @RequirePermissions(Permission.CATALOG_READ)
  async products(@Req() req: Request, @Query() { q, ...filter }: Products) {
    const { status, audience, categoryId, brandId, page, limit } = filter;
    const term = q?.trim();
    const where: Prisma.ProductWhereInput = {
      status,
      audience,
      categoryId,
      brandId,
      ...(term
        ? {
            OR: [
              { slug: { contains: term, mode: 'insensitive' } },
              { titleTranslations: { path: ['en'], string_contains: term, mode: 'insensitive' } },
              { variants: { some: { sku: { contains: term, mode: 'insensitive' } } } },
            ],
          }
        : {}),
    };
    const [total, rows] = await this.db.$transaction(
      [
        this.db.product.count({ where }),
        this.db.product.findMany({
          where,
          include,
          skip: (page - 1) * limit,
          take: limit,
          orderBy: [{ updatedAt: 'desc' }, { id: 'asc' }],
        }),
      ],
      { isolationLevel: 'RepeatableRead' },
    );
    const inventory = await this.inventory(req);
    return createSuccessResponse(
      pagination(
        rows.map((row) => productRow(row, inventory)),
        total,
        filter,
      ),
    );
  }
  @Get('products/:id')
  @RequirePermissions(Permission.CATALOG_READ)
  async getProduct(@Req() req: Request, @Param('id', ParseUUIDPipe) id: string) {
    const row = await this.db.product.findUnique({ where: { id }, include });
    if (!row) throw new NotFoundException('Product unavailable.');
    return createSuccessResponse(productRow(row, await this.inventory(req)));
  }
  @Post('products')
  @RequirePermissions(Permission.CATALOG_WRITE)
  async create(@Req() req: Request, @Body() body: unknown) {
    return createSuccessResponse(await this.save(req, body), 'Draft created.', 201);
  }
  @Patch('products/:id')
  @RequirePermissions(Permission.CATALOG_WRITE)
  async edit(@Req() req: Request, @Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    return createSuccessResponse(await this.save(req, body, id));
  }
  private async save(req: Request, body: unknown, id?: string) {
    const parsed = productInput.safeParse(body);
    if (!parsed.success)
      throw new BadRequestException(
        parsed.error.issues.map((issue) => issue.path.join('.') + ' ' + issue.message),
      );
    const { status, slug, seoMetadata, ...input } = parsed.data;
    const product = await this.db.$transaction(async (tx) => {
      if (id) await tx.$queryRaw`SELECT id FROM products WHERE id=${id}::uuid FOR UPDATE`;
      const current = id
        ? await tx.product.findUnique({
            where: { id },
            select: { slug: true, archivedAt: true, status: true },
          })
        : null;
      if (id && !current) throw new NotFoundException('Product unavailable.');
      if (current?.archivedAt) throw new ConflictException('Archived products are read-only.');
      const nextStatus = id ? (status ?? current?.status) : 'DRAFT';
      if (id && nextStatus === 'ACTIVE') {
        await this.verifyPublication(tx, id, input.categoryId, input.brandId);
      }
      const productSlug =
        slug ??
        current?.slug ??
        input.titleTranslations.en
          .normalize('NFKD')
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '');
      if (!productSlug) throw new BadRequestException('Enter a URL slug for this product.');
      const chart = input.sizeChartId
        ? await tx.sizeChart.findUnique({
            where: { id: input.sizeChartId },
            select: { audience: true },
          })
        : null;
      if (input.sizeChartId && (!chart || chart.audience !== input.audience))
        throw new BadRequestException('Choose a size chart for this audience.');
      const data = {
        ...input,
        status: nextStatus,
        slug: productSlug,
        seoMetadata: seoMetadata ?? Prisma.DbNull,
      };
      const row = id
        ? await tx.product.update({ where: { id }, data, include })
        : await tx.product.create({ data, include });
      await tx.auditEvent.create({
        data: {
          actorId: req.user!.id,
          actorType: 'USER',
          action:
            nextStatus === 'ACTIVE' && current?.status !== 'ACTIVE'
              ? 'CATALOG_PRODUCT_PUBLISHED'
              : id
                ? 'CATALOG_PRODUCT_UPDATED'
                : 'CATALOG_PRODUCT_CREATED',
          resourceType: 'PRODUCT',
          resourceId: row.id,
          correlationId: req.correlationId ?? row.id,
          afterState: { status: row.status, slug: row.slug },
        },
      });
      return row;
    });
    return productRow(product, await this.inventory(req));
  }
  private async verifyPublication(
    tx: Prisma.TransactionClient,
    id: string,
    categoryId: string,
    brandId: string,
  ) {
    const [visibility] = await tx.$queryRaw<{ eligible: boolean }[]>`
      WITH RECURSIVE visible(id) AS (
        SELECT id FROM categories WHERE parent_id IS NULL AND is_active
        UNION ALL SELECT c.id FROM categories c JOIN visible v ON c.parent_id=v.id WHERE c.is_active
      )
      SELECT EXISTS (SELECT 1 FROM visible WHERE id=${categoryId}::uuid)
        AND EXISTS (SELECT 1 FROM brands WHERE id=${brandId}::uuid AND is_active) AS eligible
    `;
    if (!visibility?.eligible)
      throw new ConflictException('Choose an active brand and visible category before publishing.');
    const variants = await tx.productVariant.findMany({
      where: { productId: id, isActive: true },
      select: {
        id: true,
        sku: true,
        colorName: true,
        images: { where: { productId: id, retiredAt: null }, select: { url: true } },
      },
    });
    if (!variants.length) throw new ConflictException('Add an active variant before publishing.');
    const galleries = new Map<string, Set<string>>();
    const imageColours = new Map<string, string>();
    for (const variant of variants) {
      const colour = variant.colorName.toLowerCase();
      const gallery = galleries.get(colour) ?? new Set<string>();
      for (const image of variant.images) {
        const usedBy = imageColours.get(image.url);
        if (usedBy && usedBy !== colour)
          throw new ConflictException('Different colours must use different photographs.');
        imageColours.set(image.url, colour);
        gallery.add(image.url);
      }
      galleries.set(colour, gallery);
    }
    if ([...galleries.values()].some((gallery) => gallery.size < 2))
      throw new ConflictException(
        'Attach two photographs to each active colour before publishing.',
      );
    const markets = await tx.market.findMany({
      where: { isActive: true, defaultCurrency: { isActive: true } },
      select: { code: true, defaultCurrencyCode: true },
    });
    if (!markets.length)
      throw new ConflictException('Configure an active market before publishing.');
    const now = new Date();
    for (const market of markets) {
      const priced = await tx.priceListItem.count({
        where: {
          variantId: { in: variants.map((variant) => variant.id) },
          priceList: {
            marketCode: market.code,
            currencyCode: market.defaultCurrencyCode,
            isActive: true,
            validFrom: { lte: now },
            OR: [{ validTo: null }, { validTo: { gt: now } }],
          },
        },
      });
      if (priced !== variants.length)
        throw new ConflictException(
          'Set a current price for every active SKU in ' + market.code + '.',
        );
    }
  }
  @Delete('products/:id')
  @RequirePermissions(Permission.CATALOG_DELETE)
  async archive(@Req() req: Request, @Param('id', ParseUUIDPipe) id: string) {
    const row = await this.db.$transaction(async (tx) => {
      const changed = await tx.product.updateMany({
        where: { id, archivedAt: null },
        data: { archivedAt: new Date(), status: 'ARCHIVED' },
      });
      const product = await tx.product.findUnique({ where: { id }, include });
      if (!product) throw new NotFoundException('Product unavailable.');
      if (changed.count)
        await tx.auditEvent.create({
          data: {
            actorId: req.user!.id,
            actorType: 'USER',
            action: 'CATALOG_PRODUCT_ARCHIVED',
            resourceType: 'PRODUCT',
            resourceId: id,
            correlationId: req.correlationId ?? id,
            afterState: { status: product.status },
          },
        });
      return product;
    });
    return createSuccessResponse(productRow(row, await this.inventory(req)), 'Product archived.');
  }

  @Post('products/:id/restore')
  @RequirePermissions(Permission.CATALOG_WRITE)
  async restore(@Req() req: Request, @Param('id', ParseUUIDPipe) id: string) {
    const row = await this.db.$transaction(async (tx) => {
      const changed = await tx.product.updateMany({
        where: { id, status: 'ARCHIVED' },
        data: { status: 'DRAFT', archivedAt: null },
      });
      const product = await tx.product.findUnique({ where: { id }, include });
      if (!product) throw new NotFoundException('Product unavailable.');
      if (!changed.count && product.status !== 'DRAFT')
        throw new ConflictException('Only archived products can be restored.');
      if (changed.count)
        await tx.auditEvent.create({
          data: {
            actorId: req.user!.id,
            actorType: 'USER',
            action: 'CATALOG_PRODUCT_RESTORED',
            resourceType: 'PRODUCT',
            resourceId: id,
            correlationId: req.correlationId ?? id,
            beforeState: { status: 'ARCHIVED' },
            afterState: { status: 'DRAFT' },
          },
        });
      return product;
    });
    return createSuccessResponse(
      productRow(row, await this.inventory(req)),
      'Product restored to draft.',
    );
  }
}
