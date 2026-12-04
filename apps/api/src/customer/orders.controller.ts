import {
  Body,
  ConflictException,
  Controller,
  Get,
  Injectable,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  Res,
  ServiceUnavailableException,
  UseGuards,
} from '@nestjs/common';
import { createHash } from 'node:crypto';
import type { Request, Response } from 'express';
import { IsEnum, IsOptional, IsString, IsUUID, Matches, MaxLength } from 'class-validator';
import { createSuccessResponse } from '@veyora/contracts';
import { MarketCode, Permission } from '@veyora/types';
import { PrismaService } from '../database/prisma.service';
import { RateLimit, RequirePermissions, RequirePublic } from '../iam/decorators/auth.decorators';
import { BrowserWriteGuard } from '../iam/guards/browser-write.guard';
import { BagService, guest, type Owner } from './bag.controller';

class Checkout {
  @IsUUID() requestId!: string;
  @Matches(/^[a-f0-9]{64}$/) revision!: string;
  @IsEnum(MarketCode) market!: MarketCode;
  @IsString() @Matches(/\S/) @MaxLength(200) recipient!: string;
  @IsString() @Matches(/^\+?[0-9 ()-]{7,29}$/) phone!: string;
  @IsString() @Matches(/\S/) @MaxLength(255) street!: string;
  @IsOptional() @IsString() @MaxLength(255) street2?: string;
  @IsOptional() @IsString() @MaxLength(20) postalCode?: string;
  @IsString() @Matches(/\S/) @MaxLength(100) city!: string;
}
@Injectable()
export class OrdersService {
  constructor(
    private readonly db: PrismaService,
    private readonly bags: BagService,
  ) {}
  async checkout(owner: Owner, input: Checkout) {
    if (process.env.NODE_ENV === 'production')
      throw new ServiceUnavailableException('Development checkout is disabled.');
    const address = {
      recipient: input.recipient.trim(),
      phone: input.phone.trim(),
      street: input.street.trim(),
      city: input.city.trim(),
      country: input.market,
      ...(input.street2?.trim() ? { street2: input.street2.trim() } : {}),
      ...(input.postalCode?.trim() ? { postalCode: input.postalCode.trim() } : {}),
    };
    const hash = createHash('sha256')
      .update(JSON.stringify([input.market, input.revision, address]))
      .digest('hex');
    const key = 'userId' in owner ? owner.userId : owner.guestHash;
    const id = await this.db.$transaction(
      async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${'bag:' + key + ':' + input.market}::text,0))`;
        const bag = await tx.shoppingBag.findFirst({
          where: { ...owner, marketCode: input.market },
        });
        if (!bag) throw new ConflictException('Shopping bag is empty.');
        const existing = await tx.commerceOrder.findUnique({
          where: { bagId_requestId: { bagId: bag.id, requestId: input.requestId } },
        });
        if (existing) {
          if (existing.requestHash !== hash)
            throw new ConflictException('Checkout request was already used.');
          return existing.id;
        }
        const quote = await this.bags.quoteIn(tx, owner, input.market);
        if (!quote.lines.length || quote.subtotal === null || quote.revision !== input.revision)
          throw new ConflictException(
            'Review updated prices, quantities and availability in your bag.',
          );
        const order = await tx.commerceOrder.create({
          data: {
            bagId: bag.id,
            requestId: input.requestId,
            requestHash: hash,
            marketCode: input.market,
            currencyCode: quote.currency,
            totalMinorUnits: BigInt(quote.subtotal),
            shippingAddress: address,
            deliveryMethod: 'DEVELOPMENT_PICKUP',
            paymentMethod: 'DEVELOPMENT_COD',
            paymentStatus: 'UNPAID',
            status: 'CONFIRMED',
            items: {
              create: quote.lines.map((l) => ({
                variantId: l.variantId,
                sku: l.sku,
                title: l.title,
                sizeLabel: l.size,
                colorName: l.color,
                quantity: l.quantity,
                unitMinorUnits: BigInt(l.amount!),
              })),
            },
          },
        });
        for (const line of [...quote.lines].sort((a, b) =>
          a.variantId.localeCompare(b.variantId),
        )) {
          const balances = await tx.$queryRaw<
            { id: string; warehouse_id: string; available: number }[]
          >`
          SELECT ib.id,warehouse_id,on_hand_quantity-reserved_quantity AS available FROM inventory_balances ib
          JOIN warehouses w ON w.id=ib.warehouse_id AND w.is_active WHERE variant_id=${line.variantId}::uuid
          ORDER BY warehouse_id FOR UPDATE OF ib
        `;
          let remaining = line.quantity;
          for (const balance of balances) {
            const quantity = Math.min(remaining, balance.available);
            if (quantity <= 0) continue;
            await tx.inventoryBalance.update({
              where: { id: balance.id },
              data: { reservedQuantity: { increment: quantity } },
            });
            await tx.stockReservation.create({
              data: {
                variantId: line.variantId,
                warehouseId: balance.warehouse_id,
                orderId: order.id,
                quantity,
                status: 'CONFIRMED',
                expiresAt: new Date(Date.now() + 30 * 86400000),
              },
            });
            remaining -= quantity;
            if (!remaining) break;
          }
          if (remaining) throw new ConflictException('Stock changed. Review your bag.');
        }
        await tx.shoppingBagItem.deleteMany({ where: { bagId: bag.id } });
        await tx.auditEvent.create({
          data: {
            actorType: 'userId' in owner ? 'USER' : 'SYSTEM',
            actorId: 'userId' in owner ? owner.userId : null,
            action: 'DEVELOPMENT_ORDER_CONFIRMED',
            resourceType: 'ORDER',
            resourceId: order.id,
            correlationId: input.requestId,
            afterState: {
              paymentStatus: 'UNPAID',
              currency: quote.currency,
              total: quote.subtotal,
            },
          },
        });
        return order.id;
      },
      { timeout: 30000 },
    );
    return this.detail(owner, id);
  }
  async cancel(owner: Owner, id: string) {
    await this.cancelOrder(id, 'userId' in owner ? owner.userId : null, owner);
    return this.detail(owner, id);
  }

  async cancelByStaff(id: string, actorId: string, reason: string, correlationId: string) {
    await this.cancelOrder(id, actorId, undefined, { reason, correlationId });
    return { id, status: 'CANCELLED' as const };
  }

  private async cancelOrder(
    id: string,
    actorId: string | null,
    owner?: Owner,
    staffRequest?: { reason: string; correlationId: string },
  ) {
    await this.db.$transaction(async (tx) => {
      const order = await tx.commerceOrder.findFirst({ where: { id, bag: owner } });
      if (!order) throw new NotFoundException('Order unavailable.');
      if (order.paymentMethod !== 'DEVELOPMENT_COD' || order.paymentStatus !== 'UNPAID')
        throw new ConflictException('This order needs staff review.');
      const updated = await tx.commerceOrder.updateMany({
        where: {
          id,
          status: 'CONFIRMED',
          paymentStatus: 'UNPAID',
          paymentMethod: 'DEVELOPMENT_COD',
        },
        data: { status: 'CANCELLED' },
      });
      if (!updated.count) {
        if ((await tx.commerceOrder.findUniqueOrThrow({ where: { id } })).status === 'CANCELLED')
          return;
        throw new ConflictException('Order can no longer be cancelled.');
      }
      const reservations = await tx.stockReservation.findMany({
        where: { orderId: id, status: 'CONFIRMED' },
        orderBy: [{ variantId: 'asc' }, { warehouseId: 'asc' }],
      });
      for (const r of reservations) {
        const released = await tx.inventoryBalance.updateMany({
          where: {
            warehouseId: r.warehouseId,
            variantId: r.variantId,
            reservedQuantity: { gte: r.quantity },
          },
          data: { reservedQuantity: { decrement: r.quantity } },
        });
        if (released.count !== 1) throw new ConflictException('Stock reconciliation required.');
        await tx.stockReservation.update({ where: { id: r.id }, data: { status: 'RELEASED' } });
      }
      await tx.auditEvent.create({
        data: {
          actorType: actorId ? 'USER' : 'SYSTEM',
          actorId,
          action: 'DEVELOPMENT_ORDER_CANCELLED',
          resourceType: 'ORDER',
          resourceId: id,
          correlationId: staffRequest?.correlationId ?? id,
          afterState: staffRequest
            ? { status: 'CANCELLED', source: 'STAFF', reason: staffRequest.reason }
            : undefined,
        },
      });
    });
  }
  async history(owner: Owner) {
    const rows = await this.db.commerceOrder.findMany({
      where: { bag: owner },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: 100,
      select: {
        id: true,
        createdAt: true,
        currencyCode: true,
        marketCode: true,
        status: true,
        paymentStatus: true,
        totalMinorUnits: true,
      },
    });
    return rows.map((r) => ({ ...r, totalMinorUnits: r.totalMinorUnits.toString() }));
  }
  async detail(owner: Owner, id: string) {
    const row = await this.db.commerceOrder.findFirst({
      where: { id, bag: owner },
      select: {
        id: true,
        createdAt: true,
        currencyCode: true,
        marketCode: true,
        status: true,
        paymentStatus: true,
        totalMinorUnits: true,
        deliveryMethod: true,
        paymentMethod: true,
        shippingAddress: true,
        items: {
          orderBy: { sku: 'asc' },
          select: {
            sku: true,
            title: true,
            quantity: true,
            sizeLabel: true,
            colorName: true,
            unitMinorUnits: true,
          },
        },
      },
    });
    if (!row) throw new NotFoundException('Order unavailable.');
    return {
      ...row,
      totalMinorUnits: row.totalMinorUnits.toString(),
      items: row.items.map((i) => ({ ...i, unitMinorUnits: i.unitMinorUnits.toString() })),
    };
  }
}
@Controller({ path: 'customer/orders', version: '1' })
@UseGuards(BrowserWriteGuard)
@RequirePermissions(Permission.ORDERS_READ_OWN)
export class AccountOrdersController {
  constructor(private readonly orders: OrdersService) {}
  @Post(':id/cancel')
  async cancel(@Req() r: Request, @Param('id', ParseUUIDPipe) id: string) {
    return createSuccessResponse(
      await this.orders.cancel({ userId: r.user!.id }, id),
      'Order cancelled.',
      201,
    );
  }
  @Get() async history(@Req() r: Request) {
    return createSuccessResponse(await this.orders.history({ userId: r.user!.id }));
  }
  @Get(':id') async detail(@Req() r: Request, @Param('id', ParseUUIDPipe) id: string) {
    return createSuccessResponse(await this.orders.detail({ userId: r.user!.id }, id));
  }
  @Post()
  @RateLimit({ scope: 'checkout', limit: 10, windowSeconds: 60 })
  async place(@Req() r: Request, @Body() input: Checkout) {
    return createSuccessResponse(
      await this.orders.checkout({ userId: r.user!.id }, input),
      'Development order created.',
      201,
    );
  }
}
@Controller({ path: 'guest/orders', version: '1' })
@RequirePublic()
@UseGuards(BrowserWriteGuard)
@RateLimit({ scope: 'guest-orders', limit: 30, windowSeconds: 60 })
export class GuestOrdersController {
  constructor(private readonly orders: OrdersService) {}
  @Post(':id/cancel')
  async cancel(
    @Req() r: Request,
    @Res({ passthrough: true }) res: Response,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return createSuccessResponse(
      await this.orders.cancel(guest(r, res), id),
      'Order cancelled.',
      201,
    );
  }
  @Get() async history(@Req() r: Request, @Res({ passthrough: true }) res: Response) {
    return createSuccessResponse(await this.orders.history(guest(r, res)));
  }
  @Get(':id') async detail(
    @Req() r: Request,
    @Res({ passthrough: true }) res: Response,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return createSuccessResponse(await this.orders.detail(guest(r, res), id));
  }
  @Post() async place(
    @Req() r: Request,
    @Res({ passthrough: true }) res: Response,
    @Body() input: Checkout,
  ) {
    return createSuccessResponse(
      await this.orders.checkout(guest(r, res), input),
      'Development order created.',
      201,
    );
  }
}
