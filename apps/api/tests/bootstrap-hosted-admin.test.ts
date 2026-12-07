import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';

const script = fileURLToPath(new URL('../scripts/bootstrap-hosted-admin.mjs', import.meta.url));

it.each([
  [
    'postgresql://operator:fixture-secret@localhost:5433/veyora_dev',
    'localhost:5433/veyora_dev',
    'hosted database',
  ],
  [
    'postgresql://operator:fixture-secret@db.example.test:5432/veyora',
    'other.example.test:5432/veyora',
    'must match',
  ],
])('rejects a local or mismatched target without exposing credentials', (url, target, message) => {
  const run = spawnSync(process.execPath, [script, '--email', 'operator@example.test'], {
    env: { ...process.env, VEYORA_HOSTED_DIRECT_URL: url, VEYORA_HOSTED_DB_TARGET: target },
    encoding: 'utf8',
    timeout: 5000,
  });
  expect(run.status).toBe(1);
  expect(run.stderr).toContain(message);
  expect(run.stderr).not.toContain('fixture-secret');
});
