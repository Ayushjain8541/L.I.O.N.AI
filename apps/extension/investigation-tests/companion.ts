import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createInterface } from 'node:readline';
import type { Page } from '@playwright/test';

export async function withLocalModel(popup: Page, run: (endpoint: string) => Promise<void>) {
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
