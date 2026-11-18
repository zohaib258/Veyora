/**
 * Veyora Audit Service (Phase 0 §2.9, FR-021)
 * Writes the tamper-evident audit trail. The table itself is append-only
 * (ADR-027 trigger); this service only ever inserts.
 */

import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { RequestContextService } from '../context/request-context.service';

export type AuditActorType = 'USER' | 'SYSTEM' | 'WEBHOOK';

export interface AuditEventInput {
  actorType: AuditActorType;
  actorId?: string;
  action: string;
  resourceType: string;
  resourceId: string;
  beforeState?: unknown;
  afterState?: unknown;
}

@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly requestContext: RequestContextService,
  ) {}

  async record(input: AuditEventInput): Promise<void> {
    try {
      const ctx = this.requestContext.get();
      await this.prisma.auditEvent.create({
        data: {
          actorId: input.actorId ?? ctx?.userId,
          actorType: input.actorType,
          action: input.action,
          resourceType: input.resourceType,
          resourceId: input.resourceId,
          beforeState: (input.beforeState ?? undefined) as never,
          afterState: (input.afterState ?? undefined) as never,
          ipAddress: ctx?.ipAddress,
          userAgent: ctx?.userAgent,
          correlationId: ctx?.correlationId ?? 'no-request-context',
        },
      });
    } catch (error) {
      // Audit failures must be visible but must never break the caller.
      this.logger.error(
        `Failed to persist audit event ${input.action}: ${error instanceof Error ? error.message : error}`,
      );
    }
  }
}
