import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import { parseArgs } from 'node:util';
import { fileURLToPath } from 'node:url';

const providers = {
  resend: { host: 'smtp.resend.com', port: '465', secure: 'true', prompt: 'Resend sending key' },
  gmail: { host: 'smtp.gmail.com', port: '587', secure: 'false', prompt: 'Gmail App Password' },
};

function checkPort(port) {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once('error', () => reject(new Error('Local port ' + port + ' is unavailable.')));
    server.listen(port, 'localhost', () => server.close(resolve));
  });
}

async function credentials(provider) {
  if (!process.stdin.isTTY || !process.stdout.isTTY)
    throw new Error('Run this command in an interactive terminal.');
  let hidden = false;
  const output = new Writable({
    write(chunk, encoding, callback) {
      if (!hidden) process.stdout.write(chunk, callback);
      else callback();
    },
  });
  const input = createInterface({ input: process.stdin, output, terminal: true });
  try {
    const sender = (await input.question('Verified sender email address: ')).trim();
    if (!/^[^@\s<>,]+@[^@\s<>,]+\.[^@\s<>,]+$/.test(sender))
      throw new Error('Enter a valid sender email address.');
    process.stdout.write(provider.prompt + ': ');
    hidden = true;
    const secret = await input.question('');
    process.stdout.write('\n');
    return { sender, secret };
  } finally {
    input.close();
  }
}

async function main() {
  const { values } = parseArgs({
    options: {
      provider: { type: 'string', default: 'resend' },
      'web-port': { type: 'string', default: '3001' },
      'api-port': { type: 'string', default: '4001' },
    },
  });
  const name = values.provider.toLowerCase();
  if (!Object.hasOwn(providers, name))
    throw new Error('Choose --provider resend or --provider gmail.');
  const provider = providers[name];
  const webPort = Number(values['web-port']);
  const apiPort = Number(values['api-port']);
  const validPort = (port) => Number.isInteger(port) && port >= 1024 && port <= 65535;
  if (!validPort(webPort) || !validPort(apiPort) || webPort === apiPort)
    throw new Error('Choose different web and API ports between 1024 and 65535.');
  const pnpm = process.env.npm_execpath;
  if (!pnpm) throw new Error('Run pnpm local:mail from the Veyora workspace.');
  await Promise.all([checkPort(webPort), checkPort(apiPort)]);
  const { sender, secret } = await credentials(provider);
  const password = name === 'gmail' ? secret.replace(/\s/g, '') : secret.trim();
  if (!password) throw new Error('A relay credential is required.');
  if (name === 'gmail' && password.length !== 16)
    throw new Error('Enter the full 16-character Google App Password.');
  const webOrigin = 'http://localhost:' + webPort;
  const jsEntry = /\.[cm]?js$/i.test(pnpm);
  const child = spawn(
    jsEntry ? process.execPath : pnpm,
    jsEntry ? [pnpm, 'local:dev:smtp'] : ['local:dev:smtp'],
    {
      cwd: fileURLToPath(new URL('../', import.meta.url)),
      stdio: 'inherit',
      env: {
        ...process.env,
        VEYORA_LOCAL_SMTP: '1',
        EMAIL_PROVIDER: 'smtp',
        SMTP_HOST: provider.host,
        SMTP_PORT: provider.port,
        SMTP_SECURE: provider.secure,
        SMTP_USER: name === 'resend' ? 'resend' : sender,
        SMTP_PASSWORD: password,
        MAIL_FROM: `Veyora <${sender}>`,
        PORT: String(apiPort),
        VEYORA_API_PORT: String(apiPort),
        VEYORA_WEB_PORT: String(webPort),
        WEB_BASE_URL: webOrigin,
        CORS_ORIGINS: webOrigin,
      },
    },
  );
  await new Promise((resolve, reject) => {
    child.once('error', reject);
    child.once('exit', (code) => {
      process.exitCode = code ?? 1;
      resolve();
    });
  });
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
