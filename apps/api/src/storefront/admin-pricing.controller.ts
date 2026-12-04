import {
  BadRequestException,
  Body,
  Controller,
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
import type { Request } from 'express';
import { z } from 'zod';
import { Prisma } from '@veyora/database';
import { createSuccessResponse } from '@veyora/contracts';
import { CurrencyCode, MarketCode, Permission } from '@veyora/types';
import { PrismaService } from '../database/prisma.service';
import { RequirePermissions } from '../iam/decorators/auth.decorators';
import { BrowserWriteGuard } from '../iam/guards/browser-write.guard';

const pageQuery = z.object({
  page: z.coerce.number().int().min(1).max(10000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  search: z.string().max(100).optional(),
});
const listQuery = pageQuery.extend({
  marketCode: z.nativeEnum(MarketCode).optional(),
  currencyCode: z.nativeEnum(CurrencyCode).optional(),
  isActive: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
});
const info = z.object({
  name: z.string().trim().min(1).max(100),
  isActive: z.boolean().optional(),
  validFrom: z
    .string()
    .datetime({ offset: true })
    .transform((v) => new Date(v))
    .optional(),
  validTo: z
    .string()
    .datetime({ offset: true })
    .transform((v) => new Date(v))
    .nullable()
    .optional(),
});
const create = info.extend({
  marketCode: z.nativeEnum(MarketCode),
  currencyCode: z.nativeEnum(CurrencyCode),
});
const minor = z
  .string()
  .regex(/^\d{1,19}$/)
  .transform((v) => BigInt(v))
  .refine((v) => v <= 9223372036854775807n);
const batch = z
  .object({
    items: z
      .array(
        z
          .object({
            variantId: z.string().uuid(),
            amountMinorUnits: minor,
            compareAtAmountMinorUnits: minor.nullable().optional(),
          })
          .refine(
            (item) =>
              item.compareAtAmountMinorUnits == null ||
              item.compareAtAmountMinorUnits > item.amountMinorUnits,
          ),
      )
      .min(1)
      .max(100),
  })
  .refine((input) => new Set(input.items.map((i) => i.variantId)).size === input.items.length, {
    message: 'Variant IDs must be unique.',
  });
const includeList = {
  currency: true,
  _count: { select: { items: true } },
} satisfies Prisma.PriceListInclude;
type List = Prisma.PriceListGetPayload<{ include: typeof includeList }>;
function listRow({ _count, ...row }: List) {
  const now = new Date();
  return {
    ...row,
    itemCount: _count.items,
    isCurrentlyValid: row.isActive && row.validFrom <= now && (!row.validTo || row.validTo > now),
  };
}
function parse<T>(schema: z.ZodType<T, z.ZodTypeDef, unknown>, value: unknown): T {
  const result = schema.safeParse(value);
  if (!result.success)
    throw new BadRequestException(
      result.error.issues.map((i) => i.path.join('.') + ' ' + i.message),
    );
  return result.data;
}
function paginated<T>(data: T[], total: number, page: number, limit: number) {
  return { data, total, page, limit, totalPages: Math.ceil(total / limit) };
}

@Controller({ path: 'pricing/admin/price-lists', version: '1' })
@UseGuards(BrowserWriteGuard)
export class AdminPricingController {
  constructor(private readonly db: PrismaService) {}

  @Get()
  @RequirePermissions(Permission.CATALOG_READ)
  async lists(@Query() q: unknown) {
    const { page, limit, search, ...filter } = parse(listQuery, q);
    const where: Prisma.PriceListWhereInput = {
      ...filter,
      name: { contains: search?.trim(), mode: 'insensitive' },
    };
    const [total, lists] = await this.db.$transaction(
      [
        this.db.priceList.count({ where }),
        this.db.priceList.findMany({
          where,
          include: includeList,
          skip: (page - 1) * limit,
          take: limit,
          orderBy: [{ marketCode: 'asc' }, { currencyCode: 'asc' }],
        }),
      ],
      { isolationLevel: 'RepeatableRead' },
    );
    return createSuccessResponse(paginated(lists.map(listRow), total, page, limit));
  }
  @Get(':id')
  @RequirePermissions(Permission.CATALOG_READ)
  async list(@Param('id', ParseUUIDPipe) id: string) {
    const row = await this.db.priceList.findUnique({ where: { id }, include: includeList });
    if (!row) throw new NotFoundException('Price list unavailable.');
    return createSuccessResponse(listRow(row));
  }
  @Post()
  @RequirePermissions(Permission.CATALOG_WRITE)
  async create(@Req() req: Request, @Body() body: unknown) {
    const data = parse(create, body);
    const validFrom = data.validFrom ?? new Date();
    if (data.validTo && data.validTo <= validFrom)
      throw new BadRequestException('Validity end must follow its start.');
    const list = await this.db.$transaction(async (tx) => {
      const row = await tx.priceList.create({ data: { ...data, validFrom }, include: includeList });
      await this.audit(tx, req, row.id, 'PRICE_LIST_CREATED', { name: row.name });
      return row;
    });
    return createSuccessResponse(listRow(list), 'Price list created.', 201);
  }
  @Patch(':id')
  @RequirePermissions(Permission.CATALOG_WRITE)
  async update(@Req() req: Request, @Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    const data = parse(info.partial(), body);
    const list = await this.db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM price_lists WHERE id=${id}::uuid FOR UPDATE`;
      const prior = await tx.priceList.findUnique({ where: { id } });
      if (!prior) throw new NotFoundException('Price list unavailable.');
      const validTo = data.validTo === undefined ? prior.validTo : data.validTo;
      if (validTo && validTo <= (data.validFrom ?? prior.validFrom))
        throw new BadRequestException('Validity end must follow its start.');
      const row = await tx.priceList.update({ where: { id }, data, include: includeList });
      await this.audit(tx, req, id, 'PRICE_LIST_UPDATED', {
        name: row.name,
        isActive: row.isActive,
        validFrom: row.validFrom.toISOString(),
        validTo: row.validTo?.toISOString() ?? null,
      });
      return row;
    });
    return createSuccessResponse(listRow(list));
  }
  @Get(':id/items')
  @RequirePermissions(Permission.CATALOG_READ)
  async items(@Param('id', ParseUUIDPipe) id: string, @Query() q: unknown) {
    const { page, limit, search } = parse(pageQuery, q);
    const where: Prisma.PriceListItemWhereInput = {
      priceListId: id,
      variant: { sku: { contains: search?.trim(), mode: 'insensitive' } },
    };
    return this.db.$transaction(
      async (tx) => {
        if (!(await tx.priceList.findUnique({ where: { id }, select: { id: true } })))
          throw new NotFoundException('Price list unavailable.');
        const total = await tx.priceListItem.count({ where });
        const rows = await tx.priceListItem.findMany({
          where,
          skip: (page - 1) * limit,
          take: limit,
          orderBy: { variant: { sku: 'asc' } },
          include: {
            variant: {
              select: {
                id: true,
                productId: true,
                sku: true,
                sizeLabel: true,
                colorName: true,
                isActive: true,
              },
            },
          },
        });
        return createSuccessResponse(
          paginated(
            rows.map((row) => ({
              ...row,
              amountMinorUnits: row.amountMinorUnits.toString(),
              compareAtAmountMinorUnits: row.compareAtAmountMinorUnits?.toString() ?? null,
            })),
            total,
            page,
            limit,
          ),
        );
      },
      { isolationLevel: 'RepeatableRead' },
    );
  }
  @Post(':id/items/bulk-upsert')
  @RequirePermissions(Permission.CATALOG_WRITE)
  async upsert(@Req() req: Request, @Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    const { items } = parse(batch, body);
    const counts = await this.db.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<
        { id: string }[]
      >`SELECT id FROM price_lists WHERE id=${id}::uuid FOR UPDATE`;
      if (!rows.length) throw new NotFoundException('Price list unavailable.');
      let created = 0;
      const changes = [];
      for (const item of items) {
        const where = { priceListId_variantId: { priceListId: id, variantId: item.variantId } };
        const prior = await tx.priceListItem.findUnique({ where });
        if (!prior) created++;
        const data = {
          amountMinorUnits: item.amountMinorUnits,
          compareAtAmountMinorUnits: item.compareAtAmountMinorUnits ?? null,
        };
        await tx.priceListItem.upsert({
          where,
          create: { priceListId: id, variantId: item.variantId, ...data },
          update: data,
        });
        changes.push({
          variantId: item.variantId,
          prior: prior?.amountMinorUnits.toString() ?? null,
          priorCompareAt: prior?.compareAtAmountMinorUnits?.toString() ?? null,
          amount: data.amountMinorUnits.toString(),
          compareAt: data.compareAtAmountMinorUnits?.toString() ?? null,
        });
      }
      await this.audit(tx, req, id, 'PRICE_ITEMS_UPDATED', { changes });
      return { created, updated: items.length - created };
    });
    return createSuccessResponse(counts, 'Prices saved.', 201);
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
        actorType: 'USER',
        actorId: req.user!.id,
        action,
        resourceType: 'PRICE_LIST',
        resourceId: id,
        correlationId: req.correlationId ?? id,
        afterState,
      },
    });
  }
}
