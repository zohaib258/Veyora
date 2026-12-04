import {
  BadRequestException,
  Controller,
  ForbiddenException,
  Get,
  NotFoundException,
  Param,
  PayloadTooLargeException,
  Post,
  Req,
  Res,
  StreamableFile,
  UnsupportedMediaTypeException,
} from '@nestjs/common';
import { createHash } from 'node:crypto';
import type { Request, Response } from 'express';
import sharp from 'sharp';
import { createSuccessResponse } from '@veyora/contracts';
import { Permission } from '@veyora/types';
import { storefrontOrigins } from '../config/env.validation';
import { PrismaService } from '../database/prisma.service';
import { RateLimit, RequirePermissions, RequirePublic } from '../iam/decorators/auth.decorators';

const limit = 3 * 1024 * 1024;
const digestPattern = /^[a-f0-9]{64}$/;
export const managedMediaPath = '/api/v1/storefront/media/';

export async function normalizeCatalogueImage(input: Buffer): Promise<Buffer> {
  if (!input.length || input.length > limit)
    throw new PayloadTooLargeException('Image limit is 3 MiB.');
  try {
    const image = sharp(input, { limitInputPixels: 16_000_000, failOn: 'warning' });
    const metadata = await image.metadata();
    if (
      !['jpeg', 'png', 'webp'].includes(metadata.format) ||
      (metadata.pages ?? 1) !== 1 ||
      !metadata.width ||
      !metadata.height
    )
      throw new BadRequestException('Supply a static JPEG, PNG or WebP image.');
    const output = await image
      .rotate()
      .resize({ width: 1800, height: 1800, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 85 })
      .toBuffer();
    if (output.length > limit)
      throw new PayloadTooLargeException('Normalized image exceeds 3 MiB.');
    return output;
  } catch (error) {
    if (error instanceof BadRequestException || error instanceof PayloadTooLargeException)
      throw error;
    throw new BadRequestException(
      'The image could not be decoded within the size and dimension limits.',
    );
  }
}

@Controller({ version: '1' })
export class CatalogueMediaController {
  constructor(private readonly db: PrismaService) {}

  @Post('admin/catalog/uploads')
  @RequirePermissions(Permission.CATALOG_WRITE)
  @RateLimit({ limit: 12, windowSeconds: 60, scope: 'catalogue-uploads' })
  async upload(@Req() req: Request) {
    const allowed = storefrontOrigins(
      process.env.CORS_ORIGINS,
      process.env.NODE_ENV === 'production',
    );
    if (!allowed.includes(req.get('origin') ?? ''))
      throw new ForbiddenException('Untrusted request origin.');
    if (req.get('content-type') !== 'application/octet-stream' || req.get('content-encoding'))
      throw new UnsupportedMediaTypeException('Supply uncompressed image bytes.');
    const length = Number(req.get('content-length'));
    if (!Number.isSafeInteger(length) || length < 1)
      throw new BadRequestException('A positive upload length is required.');
    if (length > limit) throw new PayloadTooLargeException('Image limit is 3 MiB.');
    const chunks: Buffer[] = [];
    let received = 0;
    for await (const chunk of req) {
      if (!Buffer.isBuffer(chunk)) throw new BadRequestException('Invalid upload stream.');
      received += chunk.length;
      if (received > limit) throw new PayloadTooLargeException('Image limit is 3 MiB.');
      chunks.push(chunk);
    }
    if (received !== length) throw new BadRequestException('Upload was interrupted.');
    const bytes = await normalizeCatalogueImage(Buffer.concat(chunks));
    const digest = createHash('sha256').update(bytes).digest('hex');
    await this.db.$transaction(async (tx) => {
      const accepted = await tx.catalogueMedia.createMany({
        data: { digest, bytes: new Uint8Array(bytes) },
        skipDuplicates: true,
      });
      if (accepted.count)
        await tx.auditEvent.create({
          data: {
            actorId: req.user!.id,
            actorType: 'USER',
            action: 'CATALOG_MEDIA_UPLOADED',
            resourceType: 'CATALOGUE_MEDIA',
            resourceId: digest,
            correlationId: req.correlationId ?? digest,
            afterState: { size: bytes.length },
          },
        });
    });
    return createSuccessResponse({ url: managedMediaPath + digest }, 'Image stored.', 201);
  }

  @Get('storefront/media/:digest')
  @RequirePublic()
  async image(@Param('digest') digest: string, @Res({ passthrough: true }) res: Response) {
    if (!digestPattern.test(digest)) throw new NotFoundException('Image unavailable.');
    const image = await this.db.catalogueMedia.findUnique({
      where: { digest },
      select: { bytes: true },
    });
    if (!image) throw new NotFoundException('Image unavailable.');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    return new StreamableFile(image.bytes, { type: 'image/webp', length: image.bytes.length });
  }
}
