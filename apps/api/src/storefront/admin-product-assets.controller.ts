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
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { createSuccessResponse } from '@veyora/contracts';
import type { Prisma } from '@veyora/database';
import { Permission } from '@veyora/types';
import type { Request } from 'express';
import { z } from 'zod';
import { PrismaService } from '../database/prisma.service';
import { RequirePermissions } from '../iam/decorators/auth.decorators';
import { BrowserWriteGuard } from '../iam/guards/browser-write.guard';
import { managedMediaPath } from './catalogue-media.controller';

const skuInput = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9][A-Z0-9_-]{0,63}$/);
const variantInput = z.object({
  sku: skuInput,
  barcode: z.string().trim().max(64).nullable(),
  sizeLabel: z.string().trim().min(1).max(30),
  colorName: z.string().trim().min(1).max(50),
  colorHex: z
    .string()
    .trim()
    .regex(/^#[0-9a-f]{6}$/i)
    .nullable(),
  weightGrams: z.number().int().min(0).max(100000),
  isActive: z.boolean(),
});
const assetPath = /^\/images\/[a-z0-9_-]+(?:\/[a-z0-9_-]+)*\.(?:jpe?g|png|webp|avif)$/i;
const mediaInput = z.object({
  url: z
    .string()
    .max(500)
    .refine(
      (url) =>
        assetPath.test(url) || new RegExp('^' + managedMediaPath + '[a-f0-9]{64}$').test(url),
      'Use an uploaded image or a local path under /images/.',
    ),
  variantId: z.string().uuid().nullable().optional(),
  altText: z.string().trim().min(1).max(255),
  isPrimary: z.boolean().default(false),
  replacesId: z.string().uuid().optional(),
});
const imageChange = z.object({ isPrimary: z.literal(true) });
const imageOrder = z.object({ imageIds: z.array(z.string().uuid()).min(1).max(500) });
const attributeInput = z.object({
  attributes: z
    .array(
      z.object({
        id: z.string().uuid().optional(),
        name: z.string().trim().min(1).max(50),
        value: z.string().trim().min(1).max(255),
        sortOrder: z.number().int().min(0).max(99),
      }),
    )
    .max(100),
});
const measurementInput = z.object({
  notes: z.string().trim().min(1).max(1500),
  columns: z.array(z.string().trim().min(1).max(40)).min(1).max(12),
  rows: z
    .array(
      z.object({
        size: z.string().trim().min(1).max(30),
        values: z.array(z.number().positive().max(1000)).min(1).max(12),
      }),
    )
    .min(1)
    .max(60),
});

function parse<T>(schema: z.ZodType<T, z.ZodTypeDef, unknown>, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success)
    throw new BadRequestException(
      result.error.issues.map((issue) => issue.path.join('.') + ' ' + issue.message),
    );
  return result.data;
}

@Controller({ path: 'admin/catalog', version: '1' })
@UseGuards(BrowserWriteGuard)
@RequirePermissions(Permission.CATALOG_WRITE)
export class AdminProductAssetsController {
  constructor(private readonly db: PrismaService) {}

  @Get('variants/sku')
  async sku(@Query('sku') input: string, @Query('excludeVariantId') exclude?: string) {
    const normalized = parse(skuInput, input);
    const excludeId = exclude ? parse(z.string().uuid(), exclude) : undefined;
    const found = await this.db.productVariant.findFirst({
      where: {
        sku: { equals: normalized, mode: 'insensitive' },
        ...(excludeId ? { id: { not: excludeId } } : {}),
      },
      select: { id: true },
    });
    return createSuccessResponse({ input, normalized, available: !found, suggestion: null });
  }

  @Post('products/:id/variants')
  async createVariant(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request,
    @Body() body: unknown,
  ) {
    return createSuccessResponse(await this.saveVariant(id, req, body), 'Variant created.', 201);
  }

  @Patch('products/:id/variants/:variantId')
  async editVariant(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('variantId', ParseUUIDPipe) variantId: string,
    @Req() req: Request,
    @Body() body: unknown,
  ) {
    return createSuccessResponse(await this.saveVariant(id, req, body, variantId));
  }

  private async saveVariant(id: string, req: Request, body: unknown, variantId?: string) {
    const input = parse(variantInput, body);
    return this.db.$transaction(async (tx) => {
      await this.lockDraft(tx, id);
      const prior = variantId
        ? await tx.productVariant.findFirst({ where: { id: variantId, productId: id } })
        : null;
      if (variantId && !prior) throw new NotFoundException('Variant unavailable.');
      if (
        prior &&
        (prior.colorName.toLowerCase() !== input.colorName.toLowerCase() ||
          prior.sizeLabel.toLowerCase() !== input.sizeLabel.toLowerCase())
      ) {
        const [image, order] = await Promise.all([
          tx.productImage.findFirst({ where: { variantId: prior.id }, select: { id: true } }),
          tx.commerceOrderItem.findFirst({
            where: { variantId: prior.id },
            select: { orderId: true },
          }),
        ]);
        if (image || order)
          throw new ConflictException(
            'Create a new variant to change an option linked to photos or orders.',
          );
      }
      const duplicate = await tx.productVariant.findFirst({
        where: {
          productId: id,
          ...(variantId ? { id: { not: variantId } } : {}),
          sizeLabel: { equals: input.sizeLabel, mode: 'insensitive' },
          colorName: { equals: input.colorName, mode: 'insensitive' },
        },
        select: { id: true },
      });
      if (duplicate)
        throw new ConflictException('This size and colour already exist on the product.');
      if (variantId && prior?.sku !== input.sku)
        throw new ConflictException('An existing SKU cannot be renamed.');
      const matchingColour = await tx.productVariant.findFirst({
        where: { productId: id, colorName: { equals: input.colorName, mode: 'insensitive' } },
        select: { colorName: true },
        orderBy: { createdAt: 'asc' },
      });
      const data = { ...input, colorName: matchingColour?.colorName ?? input.colorName };
      const row = variantId
        ? await tx.productVariant.update({ where: { id: variantId }, data })
        : await tx.productVariant.create({ data: { ...data, productId: id } });
      if (!variantId) {
        const warehouses = await tx.warehouse.findMany({
          where: { isActive: true },
          select: { id: true },
        });
        await tx.inventoryBalance.createMany({
          data: warehouses.map((w) => ({ warehouseId: w.id, variantId: row.id })),
        });
      }
      await this.audit(
        tx,
        req,
        id,
        variantId ? 'CATALOG_VARIANT_UPDATED' : 'CATALOG_VARIANT_CREATED',
        { variantId: row.id, sku: row.sku, active: row.isActive },
      );
      return row;
    });
  }

  @Post('products/:id/variants/:variantId/deactivate')
  async deactivate(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('variantId', ParseUUIDPipe) variantId: string,
    @Req() req: Request,
  ) {
    const variant = await this.db.$transaction(async (tx) => {
      await this.lockDraft(tx, id);
      const current = await tx.productVariant.findFirst({
        where: { id: variantId, productId: id },
      });
      if (!current) throw new NotFoundException('Variant unavailable.');
      if (!current.isActive) return current;
      const row = await tx.productVariant.update({
        where: { id: variantId },
        data: { isActive: false },
      });
      await this.audit(tx, req, id, 'CATALOG_VARIANT_DEACTIVATED', { variantId });
      return row;
    });
    return createSuccessResponse(variant, 'Variant deactivated.', 201);
  }

  @Post('products/:id/images')
  async addImage(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request,
    @Body() body: unknown,
  ) {
    const { replacesId, ...image } = parse(mediaInput, body);
    if (image.variantId && image.isPrimary)
      throw new BadRequestException('Choose a product-level image as primary.');
    const row = await this.db.$transaction(async (tx) => {
      await this.lockDraft(tx, id);
      const preceding = replacesId
        ? await tx.productImage.findFirst({
            where: { id: replacesId, productId: id, retiredAt: null },
          })
        : null;
      if (replacesId && !preceding) throw new NotFoundException('Active image unavailable.');
      if (preceding && preceding.variantId !== (image.variantId ?? null))
        throw new ConflictException('A replacement must retain the original variant association.');
      if (
        image.url.startsWith(managedMediaPath) &&
        !(await tx.catalogueMedia.findUnique({
          where: { digest: image.url.slice(managedMediaPath.length) },
          select: { digest: true },
        }))
      )
        throw new NotFoundException('Uploaded image unavailable.');
      if (
        image.variantId &&
        !(await tx.productVariant.findFirst({ where: { id: image.variantId, productId: id } }))
      )
        throw new NotFoundException('Variant unavailable.');
      const sort = await tx.productImage.aggregate({
        where: { productId: id, retiredAt: null },
        _max: { sortOrder: true },
        _count: true,
      });
      if (!preceding && sort._count >= 500) throw new ConflictException('Image limit reached.');
      if (
        await tx.productImage.findFirst({
          where: {
            productId: id,
            variantId: image.variantId ?? null,
            url: image.url,
            retiredAt: null,
          },
        })
      )
        throw new ConflictException('This image is already attached to the selected variant.');
      if (preceding)
        await tx.productImage.update({
          where: { id: preceding.id },
          data: { retiredAt: new Date() },
        });
      if (image.isPrimary)
        await tx.productImage.updateMany({
          where: { productId: id, isPrimary: true, retiredAt: null },
          data: { isPrimary: false },
        });
      const created = await tx.productImage.create({
        data: {
          ...image,
          isPrimary: image.isPrimary || Boolean(preceding?.isPrimary),
          productId: id,
          sortOrder: preceding?.sortOrder ?? (sort._max.sortOrder ?? -1) + 1,
        },
      });
      await this.audit(tx, req, id, preceding ? 'CATALOG_IMAGE_REPLACED' : 'CATALOG_IMAGE_ADDED', {
        imageId: created.id,
        variantId: created.variantId,
        url: created.url,
        replacesId: preceding?.id ?? null,
      });
      return created;
    });
    return createSuccessResponse(row, 'Image linked.', 201);
  }
  @Delete('products/:id/images/:imageId')
  async retire(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('imageId', ParseUUIDPipe) imageId: string,
    @Req() req: Request,
  ) {
    await this.db.$transaction(async (tx) => {
      await this.lockDraft(tx, id);
      const image = await tx.productImage.findFirst({ where: { id: imageId, productId: id } });
      if (!image) throw new NotFoundException('Image unavailable.');
      if (image.retiredAt) return;
      await tx.productImage.update({ where: { id: imageId }, data: { retiredAt: new Date() } });
      await this.audit(tx, req, id, 'CATALOG_IMAGE_RETIRED', { imageId, url: image.url });
    });
    return createSuccessResponse({ id: imageId }, 'Image retired.');
  }

  @Put('products/:id/attributes')
  async attributes(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request,
    @Body() body: unknown,
  ) {
    const { attributes } = parse(attributeInput, body);
    const names = new Set(attributes.map((row) => row.name.toLowerCase()));
    if (names.size !== attributes.length)
      throw new BadRequestException('Attribute names must be unique.');
    return createSuccessResponse(
      await this.db.$transaction(async (tx) => {
        await this.lockDraft(tx, id);
        const before = await tx.productAttribute.findMany({ where: { productId: id } });
        const ids = new Set(attributes.flatMap((row) => row.id ?? []));
        if (
          ids.size !== attributes.filter((row) => row.id).length ||
          before.some((row) => !ids.has(row.id)) ||
          ids.size !== before.length
        )
          throw new ConflictException('Reload the current attributes before saving.');
        for (const row of attributes) {
          if (
            before.some(
              (prior) => prior.id !== row.id && prior.name.toLowerCase() === row.name.toLowerCase(),
            )
          )
            throw new ConflictException('An existing attribute already uses that name.');
        }
        const after = [];
        for (const { id: attributeId, ...value } of attributes) {
          after.push(
            attributeId
              ? await tx.productAttribute.update({
                  where: { id: attributeId, productId: id },
                  data: value,
                })
              : await tx.productAttribute.create({ data: { ...value, productId: id } }),
          );
        }
        await this.audit(tx, req, id, 'CATALOG_ATTRIBUTES_UPDATED', { before, after });
        return after;
      }),
    );
  }

  @Put('products/:id/measurements')
  async measurements(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request,
    @Body() body: unknown,
  ) {
    const { columns, rows, notes } = parse(measurementInput, body);
    if (
      new Set(columns.map((c) => c.toLowerCase())).size !== columns.length ||
      new Set(rows.map((r) => r.size.toLowerCase())).size !== rows.length ||
      rows.some((r) => r.values.length !== columns.length)
    )
      throw new BadRequestException(
        'Provide distinct columns and sizes with a complete measurement row for each size.',
      );
    return createSuccessResponse(
      await this.db.$transaction(async (tx) => {
        await this.lockDraft(tx, id);
        const product = await tx.product.findUniqueOrThrow({
          where: { id },
          select: {
            audience: true,
            categoryId: true,
            slug: true,
            sizeChartId: true,
            variants: { where: { isActive: true }, select: { sizeLabel: true } },
          },
        });
        if (product.variants.some((v) => !rows.some((r) => r.size === v.sizeLabel)))
          throw new BadRequestException('Include a measurement row for every active size.');
        const chart = await tx.sizeChart.create({
          data: {
            audience: product.audience,
            categoryId: product.categoryId,
            name: product.slug.slice(0, 80) + ' measurements',
            unit: 'CM',
            dimensionsMatrix: {
              notes: { en: notes },
              columns: columns.map((name, i) => ({
                key: 'm' + i,
                label: { en: name },
                unit: 'CM',
              })),
              rows: rows.map((row) => ({
                size: row.size,
                values: Object.fromEntries(row.values.map((value, i) => ['m' + i, value])),
              })),
            },
          },
        });
        await tx.product.update({ where: { id }, data: { sizeChartId: chart.id } });
        await this.audit(tx, req, id, 'CATALOG_MEASUREMENTS_UPDATED', {
          previousChartId: product.sizeChartId,
          chartId: chart.id,
        });
        return chart;
      }),
    );
  }

  @Patch('products/:id/images/:imageId')
  async primaryImage(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('imageId', ParseUUIDPipe) imageId: string,
    @Req() req: Request,
    @Body() body: unknown,
  ) {
    parse(imageChange, body);
    const row = await this.db.$transaction(async (tx) => {
      await this.lockDraft(tx, id);
      const image = await tx.productImage.findFirst({
        where: { id: imageId, productId: id, retiredAt: null },
      });
      if (!image) throw new NotFoundException('Image unavailable.');
      if (image.variantId)
        throw new BadRequestException('Choose a product-level image as primary.');
      if (image.isPrimary) return image;
      await tx.productImage.updateMany({
        where: { productId: id, isPrimary: true, retiredAt: null },
        data: { isPrimary: false },
      });
      const updated = await tx.productImage.update({
        where: { id: imageId },
        data: { isPrimary: true },
      });
      await this.audit(tx, req, id, 'CATALOG_PRIMARY_IMAGE_CHANGED', { imageId });
      return updated;
    });
    return createSuccessResponse(row);
  }

  @Post('products/:id/image-order')
  async reorder(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request,
    @Body() body: unknown,
  ) {
    const { imageIds } = parse(imageOrder, body);
    const ordered = await this.db.$transaction(async (tx) => {
      await this.lockDraft(tx, id);
      const all = await tx.productImage.findMany({
        where: { productId: id, retiredAt: null },
        select: { id: true },
      });
      const listed = new Set(imageIds);
      if (
        listed.size !== imageIds.length ||
        all.length !== listed.size ||
        all.some((image) => !listed.has(image.id))
      )
        throw new BadRequestException('Supply the complete current image order.');
      const rows = [];
      for (const [sortOrder, imageId] of imageIds.entries()) {
        rows.push(await tx.productImage.update({ where: { id: imageId }, data: { sortOrder } }));
      }
      await this.audit(tx, req, id, 'CATALOG_IMAGES_REORDERED', { imageIds });
      return rows;
    });
    return createSuccessResponse(ordered, 'Image order saved.', 201);
  }

  private async lockDraft(tx: Prisma.TransactionClient, id: string) {
    const [product] = await tx.$queryRaw<{ status: string; archived_at: Date | null }[]>`
      SELECT status, archived_at FROM products WHERE id=${id}::uuid FOR UPDATE
    `;
    if (!product) throw new NotFoundException('Product unavailable.');
    if (product.status !== 'DRAFT' || product.archived_at)
      throw new ConflictException('Move this product to draft before editing variants or media.');
  }

  private audit(
    tx: Prisma.TransactionClient,
    req: Request,
    id: string,
    action: string,
    afterState: Prisma.InputJsonObject,
  ) {
    return tx.auditEvent.create({
      data: {
        actorId: req.user!.id,
        actorType: 'USER',
        action,
        resourceType: 'PRODUCT',
        resourceId: id,
        correlationId: req.correlationId ?? id,
        afterState,
      },
    });
  }
}
