/**
 * Veyora IAM Constants (Phase 3)
 * Token lifecycles follow docs/SECURITY.md §4 and ADR-024/025.
 */

export const IAM_TOKEN_CONSTANTS = {
  /** Access token TTL (short-lived JWT). */
  ACCESS_TOKEN_TTL: '15m',
  /** MFA challenge token TTL - only proves password knowledge, grants nothing else. */
  MFA_CHALLENGE_TTL: '5m',
  /** Refresh token TTL (SECURITY.md §4: 7 days). */
  REFRESH_TOKEN_TTL_MS: 7 * 24 * 60 * 60 * 1000,
  /** Email verification token TTL. */
  EMAIL_VERIFICATION_TTL_MS: 24 * 60 * 60 * 1000,
  /** Password reset token TTL. */
  PASSWORD_RESET_TTL_MS: 30 * 60 * 1000,
} as const;

/** Refresh cookie configuration (HttpOnly, Secure, SameSite=Strict). */
export const REFRESH_COOKIE_NAME = 'veyora_refresh';
export const CSRF_COOKIE_NAME = 'veyora_csrf_v2';
export const CSRF_HEADER_NAME = 'x-csrf-token';
export const REFRESH_COOKIE_PATH = '/api/v1/auth';

/**
 * Non-secret marker read by the storefront before attempting a silent refresh.
 * It contains no token material; it only avoids refreshing on public pages when
 * the browser has no session at all. Always set/cleared with the refresh cookie.
 */
export const SESSION_HINT_COOKIE_NAME = 'veyora_has_session';
export const SESSION_HINT_COOKIE_PATH = '/';

/** Account lockout (SECURITY.md §2: 5 failures within 15 minutes). */
export const LOCKOUT_POLICY = {
  MAX_FAILED_ATTEMPTS: 5,
  WINDOW_MINUTES: 15,
  LOCK_MINUTES: 15,
} as const;

/** JWT claim types. */
export const JWT_TOKEN_TYPES = {
  ACCESS: 'access',
  MFA_CHALLENGE: 'mfa_challenge',
} as const;

/** Session revocation reasons (user_sessions.revoked_reason). */
export const SESSION_REVOCATION_REASONS = {
  ROTATED: 'ROTATED',
  LOGOUT: 'LOGOUT',
  REUSE_DETECTED: 'REUSE_DETECTED',
  PASSWORD_CHANGED: 'PASSWORD_CHANGED',
  USER_REVOKED: 'USER_REVOKED',
  EXPIRED: 'EXPIRED',
} as const;

/** One-time token types (user_tokens.type). */
export const USER_TOKEN_TYPES = {
  EMAIL_VERIFICATION: 'EMAIL_VERIFICATION',
  PASSWORD_RESET: 'PASSWORD_RESET',
} as const;

/** Permissions accessible to staff users who have not yet enabled MFA (ADR-023). */
export const MFA_EXEMPT_PERMISSIONS: ReadonlySet<string> = new Set<string>([
  'profile:read-own',
  'profile:update-own',
  'address:manage-own',
  'session:manage-own',
  'orders:read-own',
  'mfa:manage',
]);
