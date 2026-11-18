/**
 * Veyora IAM Cryptography Service
 * - Opaque token generation (256-bit) and SHA-256 token hashing (ADR-024).
 * - AES-256-GCM application-level encryption for MFA secrets (ADR-025).
 * Raw tokens are never persisted or logged.
 */

import { Injectable } from '@nestjs/common';
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';

const CIPHER_VERSION = 'v1';
const KEY_LENGTH = 32; // bytes (AES-256)
const IV_LENGTH = 12; // bytes (96-bit, recommended for GCM)

@Injectable()
export class IamCryptoService {
  private currentKey: Buffer | undefined;
  private previousKey: Buffer | undefined;

  /** Lazily parsed keys; validates length so misconfiguration fails loudly on first use. */
  private getKeys(): { current: Buffer; previous?: Buffer } {
    if (!this.currentKey) {
      const configured = process.env['MFA_ENCRYPTION_KEY'];
      if (!configured) {
        throw new Error(
          'MFA_ENCRYPTION_KEY is not configured. Generate one with: openssl rand -base64 32',
        );
      }
      this.currentKey = this.decodeKey('MFA_ENCRYPTION_KEY', configured);
      const previous = process.env['MFA_ENCRYPTION_KEY_PREVIOUS'];
      if (previous) this.previousKey = this.decodeKey('MFA_ENCRYPTION_KEY_PREVIOUS', previous);
    }
    return { current: this.currentKey, previous: this.previousKey };
  }

  private decodeKey(name: string, value: string): Buffer {
    const key = Buffer.from(value, 'base64');
    if (key.length !== KEY_LENGTH) {
      throw new Error(
        `${name} must decode to ${KEY_LENGTH} bytes (base64 of 32 random bytes). Got ${key.length}.`,
      );
    }
    return key;
  }

  // --- Opaque tokens ---------------------------------------------------------

  /** High-entropy URL-safe opaque token (256 bits of randomness). */
  generateOpaqueToken(): string {
    return randomBytes(32).toString('base64url');
  }

  /** SHA-256 hex digest used as the persisted representation of any token. */
  hashToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  // --- AES-256-GCM envelope encryption (ADR-025) -----------------------------

  encryptSecret(plaintext: string): string {
    const { current } = this.getKeys();
    const iv = randomBytes(IV_LENGTH);
    const cipher = createCipheriv('aes-256-gcm', current, iv);
    const ciphertext = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
    return [
      CIPHER_VERSION,
      iv.toString('base64'),
      cipher.getAuthTag().toString('base64'),
      ciphertext.toString('base64'),
    ].join(':');
  }

  /**
   * Decrypts an envelope with the current key, falling back to the previous
   * key (key rotation: re-encrypt secrets on read when the previous key works).
   */
  decryptSecret(envelope: string): string {
    const parts = envelope.split(':');
    if (parts.length !== 4 || parts[0] !== CIPHER_VERSION) {
      throw new Error('Unsupported MFA secret envelope format.');
    }
    const [, ivB64 = '', tagB64 = '', dataB64 = ''] = parts;
    const { current, previous } = this.getKeys();

    const attempt = (key: Buffer): Buffer => {
      const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(ivB64, 'base64'));
      decipher.setAuthTag(Buffer.from(tagB64, 'base64'));
      return Buffer.concat([decipher.update(Buffer.from(dataB64, 'base64')), decipher.final()]);
    };

    try {
      return attempt(current).toString('utf8');
    } catch (error) {
      if (!previous) {
        throw error instanceof Error ? error : new Error(String(error));
      }
      return attempt(previous).toString('utf8');
    }
  }
}
