/**
 * Veyora MFA Service (ADR-025)
 * Complete TOTP lifecycle per docs/API.md: setup (secret + QR), verify
 * (activation), login challenge verification, disable. Secrets are stored
 * only as AES-256-GCM envelopes — never plaintext, never logged.
 * TOTP via otplib v13 (RFC 6238, SHA-1, 6 digits, 30s period — the
 * default understood by Google Authenticator et al.).
 */

import { ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { generateSecret, generateURI, verifySync } from 'otplib';
import { PrismaService } from '../../database/prisma.service';
import { IamCryptoService } from './crypto.service';

@Injectable()
export class MfaService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly crypto: IamCryptoService,
  ) {}

  private get issuer(): string {
    return process.env['MFA_APP_NAME'] || 'Veyora';
  }

  /**
   * Begins enrollment: generates a fresh TOTP secret, stores it encrypted,
   * and returns the otpauth:// provisioning URI plus a QR data URI.
   * Re-running setup replaces any pending secret and keeps `mfa_enabled=false`.
   */
  async beginEnrollment(user: {
    id: string;
    email: string;
  }): Promise<{ otpauthUrl: string; qrDataUrl: string }> {
    const secret = generateSecret();
    const otpauthUrl = generateURI({
      issuer: this.issuer,
      label: user.email,
      secret,
      period: 30,
    });

    const pending = await this.prisma.user.updateMany({
      where: { id: user.id, mfaEnabled: false },
      data: {
        mfaSecret: this.crypto.encryptSecret(secret),
        mfaEnabled: false, // pending until /auth/mfa/verify confirms a valid code
      },
    });

    if (pending.count !== 1)
      throw new ConflictException('Disable the active factor before enrolling another.');
    const { default: QRCode } = await import('qrcode');
    const qrDataUrl = await QRCode.toDataURL(otpauthUrl);
    return { otpauthUrl, qrDataUrl };
  }

  /** Confirms a valid TOTP code and activates MFA. */
  async completeEnrollment(userId: string, code: string): Promise<void> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user?.mfaSecret) {
      throw new UnauthorizedException('MFA enrollment has not been started.');
    }
    if (user.mfaEnabled) {
      return; // idempotent success
    }
    if (!this.verify(user.mfaSecret, code)) {
      throw new UnauthorizedException('Invalid MFA code.');
    }
    const activated = await this.prisma.user.updateMany({
      where: { id: userId, mfaEnabled: false, mfaSecret: user.mfaSecret },
      data: { mfaEnabled: true },
    });
    if (activated.count !== 1)
      throw new ConflictException('Enrollment changed. Restart verification.');
  }

  /** Verifies a TOTP code for login challenge or disabling MFA. */
  async verifyCode(userId: string, code: string): Promise<boolean> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { mfaSecret: true },
    });
    if (!user?.mfaSecret) {
      return false;
    }
    return this.verify(user.mfaSecret, code);
  }

  /** Disables MFA after proving possession of a valid current code. */
  async disable(userId: string, code: string): Promise<void> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { mfaSecret: true, mfaEnabled: true },
    });
    if (!user?.mfaSecret || !user.mfaEnabled) {
      throw new UnauthorizedException('MFA is not enabled for this account.');
    }
    if (!this.verify(user.mfaSecret, code)) {
      throw new UnauthorizedException('Invalid MFA code.');
    }
    await this.prisma.$transaction(async (tx) => {
      const disabled = await tx.user.updateMany({
        where: { id: userId, mfaSecret: user.mfaSecret, mfaEnabled: true },
        data: { mfaEnabled: false, mfaSecret: null },
      });
      if (disabled.count !== 1) throw new ConflictException('Enrollment changed. Sign in again.');
      await tx.userSession.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: new Date(), revokedReason: 'MFA_DISABLED' },
      });
    });
  }

  /** Synchronous TOTP verification against an encrypted envelope. */
  private verify(envelope: string, code: string): boolean {
    const secret = this.crypto.decryptSecret(envelope);
    try {
      return verifySync({ token: code, secret }).valid;
    } catch {
      return false;
    }
  }
}
