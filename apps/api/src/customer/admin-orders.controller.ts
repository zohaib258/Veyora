import { Controller, Get, NotFoundException, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, Max, Min } from 'class-validator';
import { createSuccessResponse } from '@veyora/contracts';
import { Permission } from '@veyora/types';
import { PrismaService } from '../database/prisma.service';
import { RequirePermissions } from '../iam/decorators/auth.decorators';

class OrderPage {
  @Type(() => Number) @IsInt() @Min(1) @Max(10000) page = 1;
  @IsOptional() @IsIn(['CONFIRMED', 'CANCELLED']) status?: string;
}
class ReportingPeriod {
  @Type(() => Number) @IsInt() @Min(1) @Max(366) days = 30;
}
@Controller({ path: 'admin', version: '1' })
export class AdminOrdersController {
  constructor(private readonly db: PrismaService) {}
  @Get('orders')
  @RequirePermissions(Permission.ORDERS_READ)
  async list(@Query() q: OrderPage) {
    const where = { status: q.status };
    const [total, items] = await this.db.$transaction(
      [
        this.db.commerceOrder.count({ where }),
        this.db.commerceOrder.findMany({
          where,
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          skip: (q.page - 1) * 25,
          take: 25,
          select: {
            id: true,
            status: true,
            paymentStatus: true,
            marketCode: true,
            currencyCode: true,
            totalMinorUnits: true,
            createdAt: true,
            paymentMethod: true,
          },
        }),
      ],
      { isolationLevel: 'RepeatableRead' },
    );
    return createSuccessResponse({
      total,
      items: items.map((o) => ({ ...o, totalMinorUnits: o.totalMinorUnits.toString() })),
    });
  }
  @Get('orders/:id')
  @RequirePermissions(Permission.ORDERS_READ)
  async detail(@Param('id', ParseUUIDPipe) id: string) {
    const order = await this.db.commerceOrder.findUnique({
      where: { id },
      select: {
        id: true,
        status: true,
        paymentStatus: true,
        marketCode: true,
        currencyCode: true,
        totalMinorUnits: true,
        createdAt: true,
        paymentMethod: true,
        deliveryMethod: true,
        shippingAddress: true,
        items: {
          select: {
            title: true,
            sku: true,
            quantity: true,
            colorName: true,
            sizeLabel: true,
            unitMinorUnits: true,
          },
          orderBy: { sku: 'asc' },
        },
      },
    });
    if (!order) throw new NotFoundException('Order unavailable.');
    return createSuccessResponse({
      ...order,
      totalMinorUnits: order.totalMinorUnits.toString(),
      items: order.items.map((i) => ({ ...i, unitMinorUnits: i.unitMinorUnits.toString() })),
    });
  }
  @Get('reports/sales')
  @RequirePermissions(Permission.REPORTS_READ)
  async sales(@Query() q: ReportingPeriod) {
    const since = new Date(Date.now() - q.days * 86400000);
    const rows = await this.db.$queryRaw<
      {
        market: string;
        currency: string;
        orders: number;
        cancelled: number;
        paidOrders: number;
        revenue: string;
        unpaidTotal: string;
      }[]
    >`
      SELECT market_code AS market,currency_code AS currency,count(*)::int AS orders,
        count(*) FILTER(WHERE status='CANCELLED')::int AS cancelled,
        count(*) FILTER(WHERE payment_status='PAID' AND status<>'CANCELLED')::int AS "paidOrders",
        coalesce(sum(total_minor_units) FILTER(WHERE payment_status='PAID' AND status<>'CANCELLED'),0)::text AS revenue,
        coalesce(sum(total_minor_units) FILTER(WHERE payment_status='UNPAID' AND status<>'CANCELLED'),0)::text AS "unpaidTotal"
      FROM commerce_orders WHERE created_at>=${since} GROUP BY market_code,currency_code ORDER BY market_code,currency_code
    `;
    return createSuccessResponse({ since: since.toISOString(), rows });
  }
}
