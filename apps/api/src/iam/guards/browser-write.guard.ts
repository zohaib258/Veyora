import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnsupportedMediaTypeException,
} from '@nestjs/common';
import type { Request } from 'express';
import { storefrontOrigins } from '../../config/env.validation';
import { csrfForRefresh, readRefreshCookie } from '../auth-cookies';
import { CSRF_COOKIE_NAME, CSRF_HEADER_NAME } from '../iam.constants';

@Injectable()
export class BrowserWriteGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<Request>();
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return true;
    const allowed = storefrontOrigins(
      process.env['CORS_ORIGINS'],
      process.env['NODE_ENV'] === 'production',
    );
    if (!allowed.includes(req.get('origin') ?? ''))
      throw new ForbiddenException('Untrusted request origin.');
    if (req.get('content-type')?.split(';')[0]?.trim().toLowerCase() !== 'application/json') {
      throw new UnsupportedMediaTypeException('JSON content type required.');
    }
    return true;
  }
}

@Injectable()
export class RefreshCsrfGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<Request>();
    const refresh = readRefreshCookie(req.cookies);
    const header = req.get(CSRF_HEADER_NAME);
    if (
      !refresh ||
      !header ||
      header !== req.cookies?.[CSRF_COOKIE_NAME] ||
      header !== csrfForRefresh(refresh)
    ) {
      throw new ForbiddenException('Session verification failed. Sign in again.');
    }
    return true;
  }
}
