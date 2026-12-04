import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { delimiter, dirname, resolve } from 'node:path';

export function runPrisma(databaseDir: string, args: string[], env: NodeJS.ProcessEnv): void {
  const resolveDatabase = createRequire(resolve(databaseDir, 'package.json'));
  const manifestPath = resolveDatabase.resolve('prisma/package.json');
  const cli = resolve(dirname(manifestPath), resolveDatabase('prisma/package.json').bin.prisma);
  execFileSync(process.execPath, [cli, ...args], {
    cwd: databaseDir,
    env: {
      ...Object.fromEntries(Object.entries(env).filter(([key]) => key.toUpperCase() !== 'PATH')),
      PATH: [resolve(databaseDir, 'node_modules/.bin'), process.env['PATH']].join(delimiter),
    },
    stdio: 'pipe',
    encoding: 'utf8',
  });
}
