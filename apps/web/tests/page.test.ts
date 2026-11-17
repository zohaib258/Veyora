import { describe, it, expect } from 'vitest';
import { metadata } from '../src/app/layout';

describe('Veyora Web Storefront Baseline', () => {
  it('should define brand metadata title and description', () => {
    expect(metadata.title).toContain('Veyora');
    expect(metadata.description).toContain('Men, Women, and Children');
  });
});
