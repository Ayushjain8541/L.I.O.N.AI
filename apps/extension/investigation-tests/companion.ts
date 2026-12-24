import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { createInterface } from 'node:readline';
import type { Page } from '@playwright/test';

export const hosted = process.env.LION_HOSTED_TEST === 'live';

export async function allowChecks(popup: Page) {
  await popup.getByRole('button', { name: 'Settings' }).click();
  if (hosted) {
    const pass = (await readFile(process.env.LION_AI_PASS_FILE!, 'utf8')).trim();
    if (!/^lion_[A-Za-z0-9_-]{43}$/.test(pass)) throw new Error('Expected the separate demo pass file');
    await popup.getByLabel('AI demo pass').evaluate((field, value) => {
      (field as HTMLInputElement).value = value;
    }, pass);
  }
  await popup.getByRole('button', { name: 'Allow AI checks' }).click();
  await popup.getByRole('button', { name: 'Turn off AI checks' }).waitFor({ timeout: 10_000 });
}

export async function withLiveModel(popup: Page, run: (endpoint: string) => Promise<void>) {
  if (hosted) {
    const origin = process.env.WXT_AI_ORIGIN;
    if (!origin?.startsWith('https://') || new URL(origin).origin !== origin) throw new Error('Set the hosted origin');
    return run(`${origin}/api/investigate`);
  }
  const port = process.env.LION_AI_TEST_PORT ?? '43114';
  const server = spawn(process.execPath, [
    'node_modules/next/dist/bin/next', 'start', '--hostname', '127.0.0.1', '--port', port,
  ], {
    cwd: '../companion',
    env: {
      PATH: process.env.PATH, NEXT_TELEMETRY_DISABLED: '1',
      LION_AI_PROVIDER: 'ollama', LION_AI_EXTENSION_ID: new URL(popup.url()).hostname,
    },
  });
  const close = once(server, 'close');
  const startup = setTimeout(() => server.kill(), 10_000);
  try {
    for await (const line of createInterface({ input: server.stdout })) {
      if (!line.includes('Ready')) continue;
      clearTimeout(startup);
      return await run(`http://127.0.0.1:${port}/api/investigate`);
    }
    throw new Error('Build the companion and use a free loopback port');
  } finally {
    clearTimeout(startup);
    server.kill();
    await close;
  }
}
