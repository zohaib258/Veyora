/**
 * Veyora Integration Test Environment
 * Runs in every worker BEFORE the application modules are imported, so the
 * Zod environment validation sees a complete, valid test configuration.
 */

import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

interface DatabaseMarker {
  databaseUrl: string;
  databaseName: string;
}

const integrationDir = dirname(fileURLToPath(import.meta.url));
const apiDir = resolve(integrationDir, '../..');

const marker = JSON.parse(readFileSync(resolve(apiDir, '.test-db.json'), 'utf8')) as DatabaseMarker;

process.env['NODE_ENV'] = 'test';
process.env['DATABASE_URL'] = marker.databaseUrl;
process.env['DIRECT_URL'] = marker.databaseUrl;

// Dedicated Redis logical database so tests never touch development keys.
process.env['REDIS_URL'] = process.env['TEST_REDIS_URL'] || 'redis://localhost:6379/15';
process.env['REDIS_HOST'] = process.env['REDIS_HOST'] || 'localhost';
process.env['REDIS_PORT'] = process.env['REDIS_PORT'] || '6379';

// Test-only credentials (never used outside the disposable test database).
process.env['JWT_ACCESS_SECRET'] =
  process.env['JWT_ACCESS_SECRET'] || 'integration-test-access-secret-32-chars-minimum';
process.env['MFA_ENCRYPTION_KEY'] =
  process.env['MFA_ENCRYPTION_KEY'] || Buffer.alloc(32, 7).toString('base64');
process.env['MFA_APP_NAME'] = 'Veyora Integration Test';

// Email always uses the guarded dev sink; tokens are read from an isolated
// sink file that never contains real user data.
process.env['EMAIL_PROVIDER'] = 'dev-sink';
process.env['DEV_MAIL_SINK_PATH'] = resolve(apiDir, `.test-mail-sink-${process.pid}.jsonl`);

process.env['CORS_ORIGINS'] = 'http://localhost:3000';
process.env['WEB_BASE_URL'] = 'http://localhost:3000';
