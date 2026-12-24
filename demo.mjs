import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const [major, minor] = process.versions.node.split('.').map(Number);
if (major < 22 || (major === 22 && minor < 13)) {
  console.error('Install Node.js 24 LTS with npm, then run node demo.mjs again.');
  process.exit(1);
}
if (process.argv.slice(2).some(arg => arg !== '--check')) {
  console.error('Usage: node demo.mjs [--check]. Never put a demo pass on the command line.');
  process.exit(1);
}

const root = fileURLToPath(new URL('.', import.meta.url));
const extension = fileURLToPath(new URL('./apps/extension/', import.meta.url));
function run(command, args, cwd, shell = false) {
  const result = spawnSync(command, args, {
    cwd, stdio: 'inherit', shell,
    env: { ...process.env, CIRCLE_DEMO: '0', LION_LIVE_OLLAMA: '0', CIRCLE_COMPANION_PORT: '43107' },
  });
  if (result.error) console.error(`Could not start ${command}. Check your Node.js and npm installation.`);
  if (result.status !== 0) process.exit(result.status ?? 1);
}

// Only constant arguments go through cmd.exe for the Windows npx shim.
console.log('1/3 · Installing locked dependencies…');
run('npx', ['--yes', '--package=pnpm@10.34.10', 'pnpm', 'install', '--frozen-lockfile'], root, process.platform === 'win32');
console.log('2/3 · Preparing Chrome for Testing…');
run(process.execPath, ['node_modules/@playwright/test/cli.js', 'install', 'chromium', '--no-shell'], extension);
console.log('3/3 · Opening the fictional bank and L.I.O.N. in a temporary profile…');
run(process.execPath, ['--experimental-strip-types', 'scripts/judge.ts', '--recording', ...process.argv.slice(2)], extension);
