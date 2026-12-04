import { assignInitialAdmin } from './assign-initial-admin.mjs';
import { readFileSync } from 'node:fs';
import { parse } from 'dotenv';
import pg from 'pg';

const [identifier, address, ...extra] = process.argv.slice(2);
const email = identifier === '--email' ? address?.trim().toLowerCase() : undefined;
const validId = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(identifier ?? '');
if (
  extra.length ||
  (identifier === '--email'
    ? !email || email.length > 255 || !/^[^@\s]+@[^@\s]+$/.test(email)
    : !validId || address !== undefined)
) {
  throw new Error('Supply a verified operator account UUID or --email with its email address.');
}
const env = parse(readFileSync(new URL('../../../.env', import.meta.url)));
for (const key of ['DATABASE_URL', 'DIRECT_URL']) {
  const url = new URL(process.env[key] ?? env[key]);
  if (
    url.protocol !== 'postgresql:' ||
    url.hostname !== 'localhost' ||
    url.port !== '5433' ||
    url.pathname !== '/veyora_dev' ||
    url.search !== '?schema=public'
  ) {
    throw new Error('Bootstrap requires the local Veyora development database.');
  }
}
const client = new pg.Client({ connectionString: process.env.DIRECT_URL ?? env.DIRECT_URL });
try {
  await client.connect();
  const userId = email
    ? (await client.query('SELECT id FROM public.users WHERE email = $1', [email])).rows[0]?.id
    : identifier;
  if (!userId) {
    console.error('Register the operator account and verify its email before assigning the role.');
    process.exitCode = 1;
  } else {
    await assignInitialAdmin(client, userId);
    console.log('Initial administrator assigned. Sign in again and complete MFA.');
  }
} catch (error) {
  const details =
    error instanceof Error &&
    error.message.startsWith('Initial administrator assignment failed during ')
      ? error.message
      : 'Could not connect to or query the local database.';
  console.error(details);
  process.exitCode = 1;
} finally {
  await client.end();
}
