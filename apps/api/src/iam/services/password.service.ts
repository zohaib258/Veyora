/**
 * Veyora Password Service
 * Argon2id per docs/SECURITY.md §4: memory cost 19,456 KB, iterations 2,
 * parallelism 1 (OWASP recommended configuration).
 */

import { Injectable } from '@nestjs/common';
import { hash, verify } from '@node-rs/argon2';

const ARGON2ID_OPTIONS = {
  memoryCost: 19456,
  timeCost: 2,
  parallelism: 1,
} as const;

/** Password policy (documented in SECURITY.md §4). */
export const PASSWORD_POLICY = {
  minLength: 10,
  maxLength: 128,
  requireUpper: true,
  requireLower: true,
  requireDigit: true,
} as const;

export function validatePasswordPolicy(password: string): { valid: boolean; violations: string[] } {
  const violations: string[] = [];
  if (password.length < PASSWORD_POLICY.minLength) {
    violations.push(`Password must be at least ${PASSWORD_POLICY.minLength} characters long.`);
  }
  if (password.length > PASSWORD_POLICY.maxLength) {
    violations.push(`Password must be at most ${PASSWORD_POLICY.maxLength} characters long.`);
  }
  if (PASSWORD_POLICY.requireUpper && !/[A-Z]/.test(password)) {
    violations.push('Password must contain an uppercase letter.');
  }
  if (PASSWORD_POLICY.requireLower && !/[a-z]/.test(password)) {
    violations.push('Password must contain a lowercase letter.');
  }
  if (PASSWORD_POLICY.requireDigit && !/\d/.test(password)) {
    violations.push('Password must contain a digit.');
  }
  return { valid: violations.length === 0, violations };
}

@Injectable()
export class PasswordService {
  async hash(plaintext: string): Promise<string> {
    return hash(plaintext, ARGON2ID_OPTIONS);
  }

  /** Timing-safe Argon2 verification; returns false instead of throwing on malformed hashes. */
  async verify(hashValue: string, plaintext: string): Promise<boolean> {
    try {
      return await verify(hashValue, plaintext);
    } catch {
      return false;
    }
  }
}
