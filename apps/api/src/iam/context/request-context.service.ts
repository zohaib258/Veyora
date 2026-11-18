/**
 * Veyora Request Context (AsyncLocalStorage)
 * Carries correlation id, client metadata and the authenticated actor so that
 * audit logging never depends on controller plumbing. Sensitive values are
 * never echoed into logs by the structured logger.
 */

import { Injectable } from '@nestjs/common';
import { AsyncLocalStorage } from 'node:async_hooks';

export interface RequestContext {
  correlationId: string;
  ipAddress?: string;
  userAgent?: string;
  /** Set once the JWT auth guard resolves the caller. */
  userId?: string;
  userRoles?: string[];
  /** Active session id (JWT `sid` claim) once authenticated. */
  sessionId?: string;
}

@Injectable()
export class RequestContextService {
  readonly storage = new AsyncLocalStorage<RequestContext>();

  run<T>(context: RequestContext, callback: () => T): T {
    return this.storage.run(context, callback);
  }

  get(): RequestContext | undefined {
    return this.storage.getStore();
  }

  get correlationId(): string | undefined {
    return this.storage.getStore()?.correlationId;
  }

  setActor(userId: string, roles: string[]): void {
    const ctx = this.storage.getStore();
    if (ctx) {
      ctx.userId = userId;
      ctx.userRoles = roles;
    }
  }
}
