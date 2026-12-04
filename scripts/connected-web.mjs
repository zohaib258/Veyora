import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
const requireWeb = createRequire(new URL('../apps/web/package.json', import.meta.url));
const webPort = process.env.VEYORA_WEB_PORT ?? '3000';
const apiPort = process.env.VEYORA_API_PORT ?? '4000';
for (const port of [webPort, apiPort]) {
  if (!/^\d{1,5}$/.test(port) || Number(port) < 1024 || Number(port) > 65535) {
    throw new Error('Connected development requires valid local ports.');
  }
}
const child = spawn(
  process.execPath,
  [requireWeb.resolve('next/dist/bin/next'), 'dev', '--hostname', 'localhost', '--port', webPort],
  {
    stdio: 'inherit',
    env: {
      ...process.env,
      VEYORA_CONNECTED_DEV: '1',
      NEXT_PUBLIC_VEYORA_PREVIEW: 'false',
      NEXT_PUBLIC_API_URL: 'http://localhost:' + apiPort + '/api/v1',
    },
  },
);
child.once('exit', (code) => {
  process.exitCode = code ?? 1;
});
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => child.kill(signal));
