/**
 * Veyora Web API Client Tests (Phase 3)
 * The access token is memory-only; ApiError preserves status and details.
 */

import { describe, it, expect } from 'vitest';
import { ApiError, getAccessToken, setAccessToken } from '../src/lib/api';

describe('Web API client', () => {
  it('keeps the access token in memory only', () => {
    expect(getAccessToken()).toBeNull();
    setAccessToken('token-123');
    expect(getAccessToken()).toBe('token-123');
    setAccessToken(null);
    expect(getAccessToken()).toBeNull();
  });

  it('exposes status, message and details through ApiError', () => {
    const error = new ApiError(403, 'Forbidden operation.', [{ field: 'code', issue: 'Invalid' }]);
    expect(error).toBeInstanceOf(Error);
    expect(error.status).toBe(403);
    expect(error.message).toBe('Forbidden operation.');
    expect(error.details?.[0]?.field).toBe('code');
  });
});
