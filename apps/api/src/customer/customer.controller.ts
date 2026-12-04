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
  Put,
  Req,
  UseGuards,
} from '@nestjs/common';
import { IsBoolean, IsEnum, IsOptional, IsString, Matches, MaxLength } from 'class-validator';
import type { Request } from 'express';
import { createSuccessResponse } from '@veyora/contracts';
import { MarketCode, Permission } from '@veyora/types';
import { PrismaService } from '../database/prisma.service';
import { RequirePermissions } from '../iam/decorators/auth.decorators';
import { BrowserWriteGuard } from '../iam/guards/browser-write.guard';

class Profile {
  @IsString() @Matches(/\S/) @MaxLength(100) firstName!: string;
  @IsString() @Matches(/\S/) @MaxLength(100) lastName!: string;
  @IsOptional() @IsString() @Matches(/^\+?[0-9 ()-]{7,29}$/) phoneNumber?: string;
}
class WishlistChoice {
  @IsBoolean() saved!: boolean;
}
class Address {
  @IsString() @Matches(/\S/) @MaxLength(200) fullName!: string;
  @IsString() @Matches(/^\+?[0-9 ()-]{7,29}$/) phoneNumber!: string;
  @IsString() @Matches(/\S/) @MaxLength(255) addressLine1!: string;
  @IsOptional() @IsString() @MaxLength(255) addressLine2?: string;
  @IsString() @Matches(/\S/) @MaxLength(100) city!: string;
  @IsOptional() @IsString() @MaxLength(100) stateProvince?: string;
  @IsOptional() @IsString() @MaxLength(20) postalCode?: string;
  @IsEnum(MarketCode) countryCode!: MarketCode;
  @IsBoolean() isDefault!: boolean;
}
@Controller({ path: 'customer', version: '1' })
@UseGuards(BrowserWriteGuard)
export class CustomerController {
  constructor(private readonly db: PrismaService) {}

  @Get('wishlist')
  @RequirePermissions(Permission.PROFILE_READ_OWN)
  async wishlist(@Req() req: Request) {
    return createSuccessResponse(
      await this.db.$queryRaw<
        { id: string; slug: string; title: string; brand: string; imageUrl: string | null }[]
      >`
      WITH RECURSIVE visible AS (
        SELECT id FROM categories WHERE parent_id IS NULL AND is_active
        UNION ALL SELECT c.id FROM categories c JOIN visible v ON v.id=c.parent_id WHERE c.is_active
      )
      SELECT p.id,p.slug,p.title_translations->>'en' AS title,b.name AS brand,photo.url AS "imageUrl" FROM wishlist_items w
      JOIN products p ON p.id=w.product_id JOIN visible c ON c.id=p.category_id JOIN brands b ON b.id=p.brand_id AND b.is_active
      LEFT JOIN LATERAL (
        SELECT i.url FROM product_images i
        LEFT JOIN product_variants v ON v.id=i.variant_id
        WHERE i.product_id=p.id AND i.retired_at IS NULL AND (i.variant_id IS NULL OR v.is_active)
        ORDER BY (i.variant_id IS NULL) DESC,i.is_primary DESC,i.sort_order,i.id LIMIT 1
      ) photo ON true
      WHERE w.user_id=${req.user!.id}::uuid AND p.status='ACTIVE' AND p.archived_at IS NULL ORDER BY w.created_at DESC,p.id
    `,
    );
  }
  @Put('wishlist/:id')
  @RequirePermissions(Permission.PROFILE_UPDATE_OWN)
  async saveWishlist(
    @Req() req: Request,
    @Param('id', ParseUUIDPipe) productId: string,
    @Body() body: WishlistChoice,
  ) {
    const userId = req.user!.id;
    if (body.saved) {
      const inserted = await this.db.$queryRaw<{ product_id: string }[]>`
        WITH RECURSIVE visible AS (
          SELECT id FROM categories WHERE parent_id IS NULL AND is_active
          UNION ALL SELECT c.id FROM categories c JOIN visible v ON v.id=c.parent_id WHERE c.is_active
        )
        INSERT INTO wishlist_items (user_id,product_id)
        SELECT ${userId}::uuid,p.id FROM products p JOIN visible c ON c.id=p.category_id JOIN brands b ON b.id=p.brand_id AND b.is_active
        WHERE p.id=${productId}::uuid AND p.status='ACTIVE' AND p.archived_at IS NULL
        ON CONFLICT (user_id,product_id) DO UPDATE SET product_id=excluded.product_id RETURNING product_id
      `;
      if (!inserted.length) throw new NotFoundException('Product unavailable.');
    } else await this.db.wishlistItem.deleteMany({ where: { userId, productId } });
    return createSuccessResponse({ productId, saved: body.saved });
  }

  @Patch('profile')
  @RequirePermissions(Permission.PROFILE_UPDATE_OWN)
  async profile(@Req() req: Request, @Body() input: Profile) {
    const id = req.user!.id;
    const data = await this.db.$transaction(async (tx) => {
      const current = await tx.user.findUniqueOrThrow({
        where: { id },
        select: { phoneNumber: true },
      });
      const phoneNumber = input.phoneNumber?.trim() || null;
      const profile = await tx.user.update({
        where: { id },
        data: {
          firstName: input.firstName.trim(),
          lastName: input.lastName.trim(),
          phoneNumber,
          ...(phoneNumber !== current.phoneNumber ? { isPhoneVerified: false } : {}),
        },
        select: { firstName: true, lastName: true, phoneNumber: true, email: true },
      });
      await tx.auditEvent.create({
        data: {
          actorType: 'USER',
          actorId: id,
          action: 'PROFILE_UPDATED',
          resourceType: 'USER',
          resourceId: id,
          correlationId: req.correlationId!,
        },
      });
      return profile;
    });
    return createSuccessResponse(data);
  }
  @Get('addresses')
  @RequirePermissions(Permission.ADDRESS_MANAGE_OWN)
  async addresses(@Req() req: Request) {
    return createSuccessResponse(
      await this.db.customerAddress.findMany({
        where: { userId: req.user!.id, addressType: 'SHIPPING' },
        orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }, { id: 'asc' }],
      }),
    );
  }
  @Post('addresses')
  @RequirePermissions(Permission.ADDRESS_MANAGE_OWN)
  async create(@Req() req: Request, @Body() dto: Address) {
    return createSuccessResponse(await this.save(req.user!.id, dto), 'Address saved.', 201);
  }
  @Put('addresses/:id')
  @RequirePermissions(Permission.ADDRESS_MANAGE_OWN)
  async edit(@Req() req: Request, @Param('id', ParseUUIDPipe) id: string, @Body() dto: Address) {
    return createSuccessResponse(await this.save(req.user!.id, dto, id));
  }
  private save(userId: string, dto: Address, id?: string) {
    return this.db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM users WHERE id=${userId}::uuid FOR UPDATE`;
      const where = { userId, addressType: 'SHIPPING' };
      const own = await tx.customerAddress.findMany({
        where,
        select: { id: true, isDefault: true },
      });
      const current = id ? own.find((item) => item.id === id) : undefined;
      if (id && !current) throw new NotFoundException('Address unavailable.');
      if (!id && own.length >= 50) throw new BadRequestException('Address book limit reached.');
      const isDefault =
        dto.isDefault || !own.some((item) => item.isDefault) || Boolean(current?.isDefault);
      if (isDefault)
        await tx.customerAddress.updateMany({
          where: { ...where, isDefault: true },
          data: { isDefault: false },
        });
      const data = {
        ...where,
        fullName: dto.fullName.trim(),
        phoneNumber: dto.phoneNumber.trim(),
        addressLine1: dto.addressLine1.trim(),
        addressLine2: dto.addressLine2?.trim() || null,
        city: dto.city.trim(),
        stateProvince: dto.stateProvince?.trim() || null,
        postalCode: dto.postalCode?.trim() || null,
        countryCode: dto.countryCode,
        isDefault,
      };
      return id
        ? tx.customerAddress.update({ where: { id, userId }, data })
        : tx.customerAddress.create({ data });
    });
  }
}
