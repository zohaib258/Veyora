import { assignInitialAdmin } from './assign-initial-admin.mjs';
import pg from 'pg';
import { isIP } from 'node:net';

async function main() {
  const [flag, address, ...extra] = process.argv.slice(2);
  const email = address?.trim().toLowerCase();
  if (
    flag !== '--email' ||
    !email ||
    email.length > 255 ||
    !/^[^@\s]+@[^@\s]+$/.test(email) ||
    extra.length
  )
    throw new Error('Supply --email followed by the verified operator account address.');

  const url = URL.parse(process.env.VEYORA_HOSTED_DIRECT_URL ?? '');
  const port = Number(url?.port || 5432);
  const database = url?.pathname.slice(1);
  if (
    !url ||
    !['postgres:', 'postgresql:'].includes(url.protocol) ||
    !url.hostname.includes('.') ||
    url.hostname.endsWith('.localhost') ||
    isIP(url.hostname) ||
    !Number.isInteger(port) ||
    port < 1 ||
    port > 65535 ||
    !database ||
    database.includes('/') ||
    !url.username ||
    !url.password
  )
    throw new Error(
      'Set VEYORA_HOSTED_DIRECT_URL to the authenticated direct URL of the hosted database.',
    );

  const target = `${url.hostname}:${port}/${database}`;
  if (target !== process.env.VEYORA_HOSTED_DB_TARGET)
    throw new Error('VEYORA_HOSTED_DB_TARGET must match host:port/database in the direct URL.');

  const client = new pg.Client({
    host: url.hostname,
    port,
    database: decodeURIComponent(database),
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    ssl: { rejectUnauthorized: true },
    connectionTimeoutMillis: 8000,
  });
  try {
    await client.connect();
    const account = await client.query('SELECT id FROM public.users WHERE email = $1', [email]);
    const userId = account.rows[0]?.id;
    if (!userId)
      throw new Error('Register and verify the hosted operator account before assigning the role.');
    await assignInitialAdmin(client, userId, 'hosted-operator-cli');
    console.log('Initial administrator assigned. Sign in again with MFA.');
  } finally {
    await client.end();
  }
}

main().catch((error) => {
  const message = error instanceof Error ? error.message : '';
  const safePrefixes = [
    'Supply --email',
    'Set VEYORA_HOSTED_DIRECT_URL',
    'VEYORA_HOSTED_DB_TARGET must match',
    'Register and verify the hosted operator account',
    'Initial administrator assignment failed during ',
  ];
  console.error(
    safePrefixes.some((prefix) => message.startsWith(prefix))
      ? message
      : 'Could not securely connect to or query the hosted database.',
  );
  process.exitCode = 1;
});
