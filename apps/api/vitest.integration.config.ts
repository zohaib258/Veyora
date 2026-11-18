/**
 * Veyora Integration Test Configuration (Phase 3)
 * Runs against a disposable PostgreSQL database created by global-setup.ts,
 * applies every migration with `prisma migrate deploy` and seeds the RBAC
 * matrix. Files run sequentially to keep Redis rate limits deterministic.
 */

import { defineConfig } from 'vitest/config';
import swc from 'unplugin-swc';

export default defineConfig({
  // NestJS dependency injection needs decorator metadata (design:paramtypes),
  // which esbuild does not emit; SWC does.
  plugins: [
    swc.vite({
      jsc: {
        target: 'es2022',
        parser: { syntax: 'typescript', decorators: true },
        transform: { legacyDecorator: true, decoratorMetadata: true },
      },
    }),
  ],
  test: {
    include: ['tests/integration/**/*.integration.test.ts'],
    globalSetup: ['./tests/integration/global-setup.ts'],
    setupFiles: ['./tests/integration/setup-env.ts'],
    fileParallelism: false,
    hookTimeout: 180_000,
    testTimeout: 60_000,
    environment: 'node',
  },
});
