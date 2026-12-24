import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { expect, grantSite, openPopup } from '../tests/chrome';
import { confirmDeposit, test } from '../tests/renovation';
import { judgePage, start } from '../tests/judge';

// Explicit opt-in via LION_LIVE_OLLAMA. A load-only local request, separate
// from both measured investigations. No inference, prompt or download.
test.beforeAll(async () => {
  const warm = await fetch('http://127.0.0.1:11434/api/generate', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ model: 'gemma2:9b', stream: false }),
    redirect: 'error', signal: AbortSignal.timeout(20_000),
  });
  expect(warm.ok).toBe(true);
  expect(await warm.json()).toMatchObject({ done: true });
});

test('the installed guard checks both fictional purchases through the production Next API and local gemma2:9b', async ({ installed, demo }) => {
  const anchor = installed.pages()[0]!;
  await anchor.goto(`${demo}/ledger`);
  await grantSite(anchor);
  const judge = await judgePage(installed, demo);
  const page = await start(judge, 'Reset & start C');
  await confirmDeposit(page);
  const popup = await openPopup(page);
  const port = process.env.LION_AI_TEST_PORT ?? '43114';
  const endpoint = `http://127.0.0.1:${port}/api/investigate`;
  const server = spawn(process.execPath, [
    'node_modules/next/dist/bin/next', 'start', '--hostname', '127.0.0.1', '--port', port,
  ], {
    cwd: '../companion',
    env: {
      PATH: process.env.PATH, NEXT_TELEMETRY_DISABLED: '1',
      LION_AI_PROVIDER: 'ollama', LION_AI_EXTENSION_ID: new URL(popup.url()).hostname,
    },
  });
  try {
    for await (const line of createInterface({ input: server.stdout })) {
      if (line.includes('Ready')) break;
    }
    expect(server.exitCode, 'Build the companion and use a free loopback port').toBeNull();
    await popup.getByRole('button', { name: 'Settings' }).click();
    await popup.getByRole('button', { name: 'Allow AI checks' }).click();
    await expect(popup.getByRole('button', { name: 'Turn off AI checks' })).toBeVisible();
    await popup.close();
    let calls = 0;
    installed.on('request', req => { if (req.url() === endpoint && req.method() === 'POST') ++calls; });
    for (const [invoice, expected] of [['handover', 'compare-instalment'], ['delivery', 'compare-order']]) {
      await page.goto(`${demo}/invoice?folder=kitchen`);
      const start = performance.now();
      const [response] = await Promise.all([
        installed.waitForEvent('response', {
          predicate: r => r.url() === endpoint && r.request().method() === 'POST', timeout: 4500,
        }),
        page.getByRole('link', { name: `Review ${invoice} payment` }).click(),
      ]);
      expect(response.request().postDataJSON()).toEqual({ kind: 'competing-payments', invoice, available: 'both' });
      expect(response.status()).toBe(200);
      expect(await response.headerValue('x-lion-model-calls')).toBe('1');
      const { check, usage } = await response.json();
      expect(check).toBe(expected);
      expect(usage.inputTokens).toBeGreaterThan(0);
      expect(usage.outputTokens).toBeGreaterThan(0);
      expect(usage.estimatedMicroUsd).toBe(0);
      const elapsedMs = Math.round(performance.now() - start);
      await page.getByRole('button', { name: 'Pay S$18,400' }).click();
      if (invoice === 'handover') {
        await expect(page.locator('main form')).toHaveCount(0);
        const session = await installed.newCDPSession(page);
        const { nodes } = await session.send('Accessibility.getFullAXTree');
        await session.detach();
        expect(nodes.find(n => n.role?.value === 'alertdialog')?.name?.value).toBe('Payment stopped. No money was sent.');
      } else {
        await expect(page.getByRole('heading', { name: 'Payment complete' })).toBeVisible();
      }
      const { requestCount, debitCount, balance } = await (await fetch(`${demo}/api/ledger`)).json();
      expect([requestCount, debitCount, balance]).toEqual(invoice === 'handover' ? [0, 0, 50_000] : [1, 1, 31_600]);
      await judge.bringToFront();
      const metrics = judge.getByRole('region', { name: 'Investigation' });
      await expect(metrics).toContainText(invoice === 'handover' ? 'Final instalment × 1' : 'Appliance order × 1');
      await expect(metrics).toContainText(`Model calls${calls}`);
      await expect(metrics).toContainText(/HTTP time[1-9]\d* ms/);
      await expect(metrics).toContainText('Est. costUS$0');
      const row = judge.getByRole('row').filter({ hasText: 'Reset & start C' });
      await expect(row).toContainText(invoice === 'handover' ? 'Different company × 1' : 'Separate order × 1');
      await expect(row).toContainText(invoice === 'handover' ? 'S$50,000' : 'S$31,600');
      await page.bringToFront();
      console.info('Live local synthetic payment', { check, ...usage, elapsedMs, requestCount, debitCount, balance });
    }
    expect(calls).toBe(2);
  } finally {
    server.kill();
  }
});
