import { readFileSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
const requireApi = createRequire(new URL('../apps/api/package.json', import.meta.url));
const root = new URL('../', import.meta.url);
const file = requireApi('dotenv').parse(readFileSync(new URL('.env', root)));
const env = { ...file, ...process.env };
const smtp = process.argv.slice(2).includes('--smtp');
for (const key of ['DATABASE_URL', 'DIRECT_URL']) {
  let url;
  try {
    url = new URL(env[key]);
  } catch {
    throw new Error('Missing local PostgreSQL configuration.');
  }
  if (
    url.protocol !== 'postgresql:' ||
    url.hostname !== 'localhost' ||
    url.port !== '5433' ||
    url.pathname !== '/veyora_dev' ||
    url.search !== '?schema=public'
  )
    throw new Error('Local PostgreSQL target mismatch.');
}
if (['apps/api/.env', 'packages/database/.env'].some((path) => existsSync(new URL(path, root))))
  throw new Error('Review package environment overrides before local startup.');
if (env.NODE_ENV === 'production' || env.POSTGRES_PORT !== '5433')
  throw new Error('Local startup requires development infrastructure.');
if (smtp) {
  if (process.env.VEYORA_LOCAL_SMTP !== '1' || process.env.EMAIL_PROVIDER !== 'smtp')
    throw new Error('Start local SMTP with pnpm local:mail.');
  if (
    ['SMTP_HOST', 'SMTP_USER', 'SMTP_PASSWORD', 'MAIL_FROM'].some(
      (name) => !process.env[name]?.trim(),
    )
  )
    throw new Error('Local SMTP requires a relay, sender and credentials in this process.');
  const webPort = Number(env.VEYORA_WEB_PORT);
  const apiPort = Number(env.VEYORA_API_PORT);
  const validPort = (port) => Number.isInteger(port) && port >= 1024 && port <= 65535;
  const webOrigin = 'http://localhost:' + webPort;
  if (
    !validPort(webPort) ||
    !validPort(apiPort) ||
    webPort === apiPort ||
    apiPort !== Number(env.PORT) ||
    env.WEB_BASE_URL !== webOrigin ||
    env.CORS_ORIGINS !== webOrigin
  )
    throw new Error(
      'Local SMTP requires distinct localhost ports and a matching storefront origin.',
    );
} else if (env.EMAIL_PROVIDER !== 'dev-sink')
  throw new Error('Default local startup requires the email dev sink.');
if (env.REDIS_URL) {
  const redis = new URL(env.REDIS_URL);
  if (!['localhost', '127.0.0.1'].includes(redis.hostname))
    throw new Error('Expected local Redis.');
} else if (!['localhost', '127.0.0.1'].includes(env.REDIS_HOST ?? 'localhost'))
  throw new Error('Expected local Redis.');
console.log(
  smtp
    ? 'Verified local infrastructure and SMTP settings.'
    : 'Verified local database and development mail configuration.',
);
