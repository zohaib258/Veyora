/**
 * Veyora Token Service
 * Access JWTs (HS256, 15m) and MFA challenge JWTs (5m). Refresh tokens are
 * opaque 256-bit values — generated here, persisted as SHA-256 hashes by the
 * session service (ADR-024), never embedded in JWTs.
 */

import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { StringValue } from 'ms';
import { JWT_TOKEN_TYPES } from '../iam.constants';

export interface AccessTokenPayload {
  sub: string;
  sid: string;
  roles: string[];
  type: typeof JWT_TOKEN_TYPES.ACCESS;
  iat?: number;
  exp?: number;
}

export interface MfaChallengePayload {
  sub: string;
  type: typeof JWT_TOKEN_TYPES.MFA_CHALLENGE;
  iat?: number;
  exp?: number;
}

@Injectable()
export class TokenService {
  constructor(private readonly jwt: JwtService) {}

  private get accessSecret(): string {
    const secret = process.env['JWT_ACCESS_SECRET'];
    if (!secret || secret.length < 32) {
      throw new Error(
        'JWT_ACCESS_SECRET is not configured (minimum 32 characters). Generate with: openssl rand -base64 48',
      );
    }
    return secret;
  }

  /** Resolves the configured TTL as an ms StringValue (e.g. '15m'). */
  private ttl(envKey: string, fallback: string): StringValue {
    return (process.env[envKey] || fallback) as StringValue;
  }

  signAccessToken(payload: Omit<AccessTokenPayload, 'type'>): string {
    return this.jwt.sign(
      { ...payload, type: JWT_TOKEN_TYPES.ACCESS },
      { secret: this.accessSecret, expiresIn: this.ttl('JWT_ACCESS_EXPIRES_IN', '15m') },
    );
  }

  signMfaChallengeToken(userId: string): string {
    return this.jwt.sign(
      { sub: userId, type: JWT_TOKEN_TYPES.MFA_CHALLENGE },
      {
        secret: this.accessSecret,
        expiresIn: this.ttl('JWT_MFA_CHALLENGE_EXPIRES_IN', '5m'),
      },
    );
  }

  verifyAccessToken(token: string): AccessTokenPayload {
    const payload = this.jwt.verify<AccessTokenPayload>(token, { secret: this.accessSecret });
    if (payload.type !== JWT_TOKEN_TYPES.ACCESS) {
      throw new UnauthorizedException('Invalid token type.');
    }
    return payload;
  }

  verifyMfaChallengeToken(token: string): MfaChallengePayload {
    const payload = this.jwt.verify<MfaChallengePayload>(token, { secret: this.accessSecret });
    if (payload.type !== JWT_TOKEN_TYPES.MFA_CHALLENGE) {
      throw new UnauthorizedException('Invalid token type.');
    }
    return payload;
  }
}
