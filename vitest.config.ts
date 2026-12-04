import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: {
      // Mirrors apps/web/tsconfig.json `paths` for the web unit tests.
      '@': fileURLToPath(new URL('./apps/web/src', import.meta.url)),
    },
  },
  test: {
    globals: true,
    environment: 'node',
    include: ['**/*.test.ts', '**/*.test.tsx', '**/*.spec.ts'],
    exclude: [
      '**/node_modules/**',
      '**/dist/**',
      '**/.next/**',
      '**/.next-connected*/**',
      '**/coverage/**',
      // Integration tests boot a real API against a disposable PostgreSQL
      // database and run separately via `pnpm test:integration`.
      '**/tests/integration/**',
    ],
  },
});
