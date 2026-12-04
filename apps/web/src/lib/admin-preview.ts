/**
 * Development-only admin preview.
 *
 * Lets local engineers exercise the Stage 4 admin UI without a real staff
 * account. The preview never issues tokens or cookies, never contacts the API
 * for identity, and is a hard no-op outside development builds.
 */

import type { AuthUser } from './auth-context';
import { Permission } from '@veyora/types';

export const ADMIN_PREVIEW_STORAGE_KEY = 'veyora_admin_preview_v1';

/** Compile-time and runtime gate: production bundles cannot activate preview. */
export function isAdminPreviewAllowed(): boolean {
  return (
    process.env.NODE_ENV === 'development' && process.env.NEXT_PUBLIC_VEYORA_PREVIEW !== 'false'
  );
}

export const ADMIN_PREVIEW_USER: AuthUser = {
  id: 'preview-super-admin',
  email: 'preview.admin@veyora.local',
  firstName: 'Dev',
  lastName: 'Preview',
  phoneNumber: null,
  isEmailVerified: true,
  mfaEnabled: true,
  roles: ['SUPER_ADMIN'],
  permissions: Object.values(Permission),
};

export function readAdminPreviewFlag(): boolean {
  if (!isAdminPreviewAllowed() || typeof window === 'undefined') return false;
  try {
    return window.sessionStorage.getItem(ADMIN_PREVIEW_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function writeAdminPreviewFlag(enabled: boolean): void {
  if (!isAdminPreviewAllowed() || typeof window === 'undefined') return;
  try {
    if (enabled) {
      window.sessionStorage.setItem(ADMIN_PREVIEW_STORAGE_KEY, '1');
    } else {
      window.sessionStorage.removeItem(ADMIN_PREVIEW_STORAGE_KEY);
    }
  } catch {
    // Ignore quota / private-mode failures; preview simply will not persist.
  }
}
