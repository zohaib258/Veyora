import { readFileSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
const requireApi = createRequire(new URL('../apps/api/package.json', import.meta.url));
const root = new URL('../', import.meta.url);
const file = requireApi('dotenv').parse(readFileSync(new URL('.env', root)));
const env = { ...file, ...process.env };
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
if (
  env.NODE_ENV === 'production' ||
  env.EMAIL_PROVIDER !== 'dev-sink' ||
  env.POSTGRES_PORT !== '5433'
)
  throw new Error('Local startup requires development infrastructure and the email dev sink.');
if (env.REDIS_URL) {
  const redis = new URL(env.REDIS_URL);
  if (!['localhost', '127.0.0.1'].includes(redis.hostname))
    throw new Error('Expected local Redis.');
} else if (!['localhost', '127.0.0.1'].includes(env.REDIS_HOST ?? 'localhost'))
  throw new Error('Expected local Redis.');
console.log('Verified local database and development mail configuration.');
