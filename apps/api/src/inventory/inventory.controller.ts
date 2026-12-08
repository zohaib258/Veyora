import {
  Body,
  ConflictException,
  Controller,
  Get,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Type } from 'class-transformer';
import {
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  NotEquals,
} from 'class-validator';
import { createSuccessResponse } from '@veyora/contracts';
import { Permission } from '@veyora/types';
import type { Request } from 'express';
import { PrismaService } from '../database/prisma.service';
import { RequirePermissions } from '../iam/decorators/auth.decorators';
import { BrowserWriteGuard } from '../iam/guards/browser-write.guard';

class InventoryPage {
  @Type(() => Number) @IsInt() @Min(1) @Max(10000) page = 1;
}
class StockQuery extends InventoryPage {
  @IsOptional() @IsString() @MaxLength(64) sku?: string;
}
class Adjustment {
  @IsUUID() requestId!: string;
  @IsInt() @NotEquals(0) @Min(-1000000) @Max(1000000) delta!: number;
  @IsString() @Matches(/\S/) @MaxLength(500) reason!: string;
}

@Controller({ path: 'admin/inventory', version: '1' })
@UseGuards(BrowserWriteGuard)
export class InventoryController {
  constructor(private readonly db: PrismaService) {}

  @Get('summary')
  @RequirePermissions(Permission.INVENTORY_READ)
  async summary() {
    const [products, variants, balances, unavailableBalances] = await this.db.$transaction(
      [
        this.db.product.count(),
        this.db.productVariant.count(),
        this.db.inventoryBalance.aggregate({
          _sum: { onHandQuantity: true, reservedQuantity: true },
        }),
        this.db.inventoryBalance.count({
          where: {
            warehouse: { isActive: true },
            variant: { isActive: true, product: { status: 'ACTIVE', archivedAt: null } },
            onHandQuantity: { lte: this.db.inventoryBalance.fields.reservedQuantity },
          },
        }),
      ],
      { isolationLevel: 'RepeatableRead' },
    );
    const onHand = balances._sum.onHandQuantity ?? 0;
    const reserved = balances._sum.reservedQuantity ?? 0;
    return createSuccessResponse({
      products,
      variants,
      onHand,
      reserved,
      available: onHand - reserved,
      unavailableBalances,
    });
  }

  @Get()
  @RequirePermissions(Permission.INVENTORY_READ)
  async balances(@Query() query: StockQuery) {
    const where = { variant: { sku: { contains: query.sku ?? '', mode: 'insensitive' as const } } };
    const [total, rows] = await this.db.$transaction(
      [
        this.db.inventoryBalance.count({ where }),
        this.db.inventoryBalance.findMany({
          where,
          skip: (query.page - 1) * 25,
          take: 25,
          orderBy: [{ variant: { sku: 'asc' } }, { warehouseId: 'asc' }],
          select: {
            id: true,
            onHandQuantity: true,
            reservedQuantity: true,
            warehouse: { select: { code: true } },
            variant: { select: { sku: true, colorName: true, sizeLabel: true } },
          },
        }),
      ],
      { isolationLevel: 'RepeatableRead' },
    );
    return createSuccessResponse({ rows, total, page: query.page, limit: 25 });
  }

  @Get(':id/movements')
  @RequirePermissions(Permission.INVENTORY_READ)
  async movements(@Param('id', ParseUUIDPipe) id: string, @Query() query: InventoryPage) {
    const limit = 25;
    const data = await this.db.$transaction(
      async (tx) => {
        const where = await tx.inventoryBalance.findUnique({
          where: { id },
          select: { warehouseId: true, variantId: true },
        });
        if (!where) throw new NotFoundException('Inventory balance unavailable.');
        const total = await tx.stockMovement.count({ where });
        const rows = await tx.stockMovement.findMany({
          where,
          skip: (query.page - 1) * limit,
          take: limit,
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          select: {
            id: true,
            movementType: true,
            quantityDelta: true,
            balanceAfter: true,
            referenceType: true,
            referenceId: true,
            performedByUserId: true,
            notes: true,
            createdAt: true,
          },
        });
        return { rows, total, page: query.page, limit };
      },
      { isolationLevel: 'RepeatableRead' },
    );
    return createSuccessResponse(data);
  }

  @Post(':id/adjustments')
  @RequirePermissions(Permission.INVENTORY_ADJUST)
  async adjust(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Adjustment,
    @Req() req: Request,
  ) {
    const actorId = req.user!.id;
    const movement = await this.db.$transaction(async (tx) => {
      // Serialize retries of the same operation even if they specify different balances.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${body.requestId}::text, 0))`;
      const rows = await tx.$queryRaw<
        {
          warehouse_id: string;
          variant_id: string;
          on_hand_quantity: number;
          reserved_quantity: number;
        }[]
      >`
        SELECT warehouse_id,variant_id,on_hand_quantity,reserved_quantity FROM inventory_balances WHERE id=${id}::uuid FOR UPDATE
      `;
      const row = rows[0];
      if (!row) throw new NotFoundException('Stock balance unavailable.');
      const prior = await tx.stockMovement.findFirst({
        where: { referenceType: 'ADMIN_ADJUSTMENT', referenceId: body.requestId },
      });
      if (prior) {
        if (
          prior.variantId !== row.variant_id ||
          prior.warehouseId !== row.warehouse_id ||
          prior.quantityDelta !== body.delta ||
          prior.notes !== body.reason.trim() ||
          prior.performedByUserId !== actorId
        )
          throw new ConflictException('Adjustment request already used.');
        return prior;
      }
      const next = row.on_hand_quantity + body.delta;
      if (next < row.reserved_quantity || next > 2147483647)
        throw new ConflictException('Adjustment exceeds available stock or storage capacity.');
      await tx.inventoryBalance.update({ where: { id }, data: { onHandQuantity: next } });
      const entry = await tx.stockMovement.create({
        data: {
          warehouseId: row.warehouse_id,
          variantId: row.variant_id,
          movementType: 'MANUAL_ADJUSTMENT',
          quantityDelta: body.delta,
          balanceAfter: next,
          performedByUserId: actorId,
          referenceType: 'ADMIN_ADJUSTMENT',
          referenceId: body.requestId,
          notes: body.reason.trim(),
        },
      });
      await tx.auditEvent.create({
        data: {
          actorId,
          actorType: 'USER',
          action: 'INVENTORY_ADJUSTED',
          resourceType: 'INVENTORY_BALANCE',
          resourceId: id,
          correlationId: req.correlationId ?? body.requestId,
          beforeState: { onHand: row.on_hand_quantity },
          afterState: { onHand: next, movementId: entry.id },
        },
      });
      return entry;
    });
    return createSuccessResponse(
      { id: movement.id, balanceAfter: movement.balanceAfter },
      'Adjustment recorded.',
      201,
    );
  }
}
