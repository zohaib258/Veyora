import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Injectable,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Put,
  Query,
  Req,
  Res,
  UseGuards,
  ConflictException,
} from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';
import { IsEnum, IsInt, Max, Min } from 'class-validator';
import type { Request, Response } from 'express';
import { createSuccessResponse } from '@veyora/contracts';
import { Prisma } from '@veyora/database';
import { MarketCode, Permission } from '@veyora/types';
import { PrismaService } from '../database/prisma.service';
import { RequirePermissions, RequirePublic, RateLimit } from '../iam/decorators/auth.decorators';
import { BrowserWriteGuard } from '../iam/guards/browser-write.guard';
import { checkoutMode } from './checkout-mode';

class MarketSelection {
  @IsEnum(MarketCode) market: MarketCode = MarketCode.PK;
}
class Quantity extends MarketSelection {
  @IsInt() @Min(0) @Max(99) quantity!: number;
}
export type Owner = { userId: string } | { guestHash: string };
interface QuoteRow {
  variantId: string;
  sku: string;
  slug: string;
  title: string;
  color: string;
  size: string;
  available: number;
  amount: string | null;
  quantity: number;
  imageUrl: string | null;
  brand: string;
}
const guestCookie = 'veyora_guest_bag';
export function guest(req: Request, res: Response): Owner {
  if (req.headers.authorization) throw new ForbiddenException('Select the account shopping bag.');
  let token: unknown = req.cookies?.[guestCookie];
  if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)) {
    token = randomBytes(32).toString('hex');
    res.cookie(guestCookie, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      path: '/api/v1/guest',
      maxAge: 30 * 86400000,
    });
  }
  return { guestHash: createHash('sha256').update(String(token)).digest('hex') };
}

@Injectable()
export class BagService {
  constructor(private readonly db: PrismaService) {}

  private async market(tx: Prisma.TransactionClient, marketCode: MarketCode) {
    const market = await tx.market.findFirst({
      where: { code: marketCode, isActive: true, defaultCurrency: { isActive: true } },
      select: { defaultCurrencyCode: true },
    });
    if (!market) throw new NotFoundException('Market unavailable.');
    return market.defaultCurrencyCode;
  }

  private lines(
    tx: Prisma.TransactionClient,
    market: MarketCode,
    currency: string,
    items: { variantId: string; quantity: number }[],
  ) {
    if (!items.length) return Promise.resolve([]);
    const checkout = checkoutMode(market);
    const pickupWarehouse = checkout.mode === 'pay-at-pickup' ? checkout.warehouseCode : null;
    // Retain unavailable bag lines so the customer can correct them.
    return tx.$queryRaw<QuoteRow[]>(Prisma.sql`
      WITH RECURSIVE visible AS (
        SELECT id FROM categories WHERE parent_id IS NULL AND is_active
        UNION ALL SELECT c.id FROM categories c JOIN visible v ON v.id=c.parent_id WHERE c.is_active
      ), requested (id,quantity) AS (VALUES ${Prisma.join(items.map((i) => Prisma.sql`(${i.variantId}::uuid,${i.quantity}::int)`))})
      SELECT v.id AS "variantId",v.sku,p.slug,p.title_translations->>'en' AS title,v.color_name AS color,v.size_label AS size,r.quantity,
        b.name AS brand, photo.url AS "imageUrl",
        CASE WHEN v.is_active AND p.status='ACTIVE' AND p.archived_at IS NULL AND b.is_active AND visible.id IS NOT NULL
          THEN pi.amount_minor_units::text END AS amount,
        COALESCE((SELECT sum(ib.on_hand_quantity-ib.reserved_quantity) FROM inventory_balances ib
          JOIN warehouses w ON w.id=ib.warehouse_id AND w.is_active WHERE ib.variant_id=v.id
          AND (${pickupWarehouse}::text IS NULL OR w.code=${pickupWarehouse})),0)::float8 AS available
      FROM requested r JOIN product_variants v ON v.id=r.id JOIN products p ON p.id=v.product_id JOIN brands b ON b.id=p.brand_id
      LEFT JOIN LATERAL (
        SELECT i.url FROM product_images i
        LEFT JOIN product_variants iv ON iv.id=i.variant_id
        WHERE i.product_id=p.id AND i.retired_at IS NULL
          AND (i.variant_id=v.id OR i.variant_id IS NULL OR (iv.is_active AND iv.color_name=v.color_name))
        ORDER BY CASE WHEN i.variant_id=v.id THEN 0 WHEN iv.color_name=v.color_name THEN 1 ELSE 2 END,
          i.is_primary DESC,i.sort_order,i.id LIMIT 1
      ) photo ON true
      LEFT JOIN visible ON visible.id=p.category_id
      LEFT JOIN price_lists pl ON pl.market_code=${market} AND pl.currency_code=${currency} AND pl.is_active AND pl.valid_from<=now() AND (pl.valid_to IS NULL OR pl.valid_to>now())
      LEFT JOIN price_list_items pi ON pi.price_list_id=pl.id AND pi.variant_id=v.id ORDER BY v.sku
    `);
  }

  async quote(owner: Owner, marketCode: MarketCode) {
    return this.db.$transaction((tx) => this.quoteIn(tx, owner, marketCode), {
      isolationLevel: 'RepeatableRead',
    });
  }

  async quoteIn(tx: Prisma.TransactionClient, owner: Owner, marketCode: MarketCode) {
    const currency = await this.market(tx, marketCode);
    const bag = await tx.shoppingBag.findFirst({
      where: { ...owner, marketCode },
      select: { items: { select: { variantId: true, quantity: true } } },
    });
    const lines = await this.lines(tx, marketCode, currency, bag?.items ?? []);
    const valid = lines.every((line) => line.amount !== null && line.available >= line.quantity);
    return {
      market: marketCode,
      currency,
      revision: createHash('sha256')
        .update(
          JSON.stringify([
            marketCode,
            currency,
            lines.map((l) => [l.variantId, l.quantity, l.amount]),
          ]),
        )
        .digest('hex'),
      lines,
      subtotal: valid
        ? lines.reduce((sum, l) => sum + BigInt(l.amount!) * BigInt(l.quantity), 0n).toString()
        : null,
    };
  }

  async set(owner: Owner, variantId: string, dto: Quantity) {
    const marketCode = dto.market;
    await this.db.$transaction(async (tx) => {
      const currency = await this.market(tx, marketCode);
      const key = 'userId' in owner ? owner.userId : owner.guestHash;
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${'bag:' + key + ':' + marketCode}::text,0))`;
      let bag = await tx.shoppingBag.findFirst({ where: { ...owner, marketCode } });
      if (dto.quantity === 0) {
        if (bag) await tx.shoppingBagItem.deleteMany({ where: { bagId: bag.id, variantId } });
        return;
      }
      const [line] = await this.lines(tx, marketCode, currency, [
        { variantId, quantity: dto.quantity },
      ]);
      if (!line || line.amount === null) throw new NotFoundException('Variant unavailable.');
      if (line.available < dto.quantity)
        throw new ConflictException('Insufficient available stock.');
      bag ??= await tx.shoppingBag.create({ data: { ...owner, marketCode } });
      const where = { bagId_variantId: { bagId: bag.id, variantId } };
      if (
        (await tx.shoppingBagItem.count({ where: { bagId: bag.id } })) >= 100 &&
        !(await tx.shoppingBagItem.findUnique({ where }))
      )
        throw new ConflictException('Shopping bag limit reached.');
      await tx.shoppingBagItem.upsert({
        where,
        create: { bagId: bag.id, variantId, quantity: dto.quantity },
        update: { quantity: dto.quantity },
      });
    });
    return this.quote(owner, marketCode);
  }
}
@Controller({ path: 'customer/bag', version: '1' })
@UseGuards(BrowserWriteGuard)
export class AccountBagController {
  constructor(private readonly bags: BagService) {}
  @Get()
  @RequirePermissions(Permission.PROFILE_READ_OWN)
  async read(@Req() req: Request, @Query() q: MarketSelection) {
    return createSuccessResponse(await this.bags.quote({ userId: req.user!.id }, q.market));
  }
  @Put(':variantId')
  @RequirePermissions(Permission.PROFILE_UPDATE_OWN)
  async write(
    @Req() req: Request,
    @Param('variantId', ParseUUIDPipe) id: string,
    @Body() body: Quantity,
  ) {
    return createSuccessResponse(await this.bags.set({ userId: req.user!.id }, id, body));
  }
}
@Controller({ path: 'guest/bag', version: '1' })
@UseGuards(BrowserWriteGuard)
@RequirePublic()
@RateLimit({ scope: 'guest-bag', limit: 120, windowSeconds: 60 })
export class GuestBagController {
  constructor(private readonly bags: BagService) {}
  @Get()
  async read(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
    @Query() q: MarketSelection,
  ) {
    return createSuccessResponse(await this.bags.quote(guest(req, res), q.market));
  }
  @Put(':variantId')
  async write(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
    @Param('variantId', ParseUUIDPipe) id: string,
    @Body() body: Quantity,
  ) {
    return createSuccessResponse(await this.bags.set(guest(req, res), id, body));
  }
}
