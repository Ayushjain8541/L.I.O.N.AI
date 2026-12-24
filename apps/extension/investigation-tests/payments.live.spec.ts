import { allowChecks, hosted, withLiveModel } from './companion';
import { dialogs, expect, grantSite, openPopup } from '../tests/chrome';
import { confirmDeposit, test } from '../tests/renovation';
import { judgePage, start } from '../tests/judge';

// Explicit opt-in via LION_LIVE_OLLAMA. A load-only local request, separate
// from both measured investigations. No inference, prompt or download.
test.beforeAll(async () => {
  if (hosted) return;
  const warm = await fetch('http://127.0.0.1:11434/api/generate', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ model: 'gemma2:9b', stream: false }),
    redirect: 'error', signal: AbortSignal.timeout(20_000),
  });
  expect(warm.ok).toBe(true);
  expect(await warm.json()).toMatchObject({ done: true });
});

test('the installed guard checks both fictional purchases through the live provider', async ({ installed, demo }) => {
  const anchor = installed.pages()[0]!;
  await anchor.goto(`${demo}/ledger`);
  await grantSite(anchor);
  const judge = await judgePage(installed, demo);
  const page = await start(judge, 'Reset & start C');
  await confirmDeposit(page);
  const popup = await openPopup(page);
  await withLiveModel(popup, async endpoint => {
    await allowChecks(popup);
    await popup.close();
    let calls = 0;
    installed.on('request', req => { if (req.url() === endpoint && req.method() === 'POST') ++calls; });
    for (const [invoice, expected] of [['handover', 'compare-instalment'], ['delivery', 'compare-order']]) {
      await page.goto(`${demo}/invoice?folder=kitchen`);
      const documents: string[] = [];
      const track = (request: import('@playwright/test').Request) => {
        if (request.url().startsWith(`${demo}/references/`)) documents.push(request.url());
      };
      installed.on('request', track);
      const start = performance.now();
      const [response] = await Promise.all([
        installed.waitForEvent('response', {
          predicate: r => r.url() === endpoint && r.request().method() === 'POST', timeout: hosted ? 8_000 : 4500,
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
      expect(usage.estimatedMicroUsd).toBe(hosted ? Math.ceil((usage.inputTokens + 5 * usage.outputTokens) / 10) : 0);
      const elapsedMs = Math.round(performance.now() - start);
      const record = invoice === 'handover' ? 'instalment' : 'order';
      await expect.poll(() => documents).toEqual([`${demo}/references/${record}`]);
      await page.getByRole('button', { name: 'Pay S$18,400' }).click();
      if (invoice === 'handover') {
        await expect(page.locator('main form')).toHaveCount(0);
        await expect.poll(() => dialogs(page)).toEqual(['Payment stopped. No money was sent.']);
      } else {
        await expect(page.getByRole('heading', { name: 'Payment complete' })).toBeVisible();
      }
      const { requestCount, debitCount, balance } = await (await fetch(`${demo}/api/ledger`)).json();
      installed.off('request', track);
      expect(documents.slice(1).sort()).toEqual([`${demo}/references/instalment`, `${demo}/references/order`]);
      expect([requestCount, debitCount, balance]).toEqual(invoice === 'handover' ? [0, 0, 50_000] : [1, 1, 31_600]);
      await judge.bringToFront();
      const metrics = judge.getByRole('region', { name: 'Investigation' });
      await expect(metrics).toContainText(invoice === 'handover' ? 'Final instalment × 1' : 'Appliance order × 1');
      await expect(metrics).toContainText(`Model calls${calls}`);
      await expect(metrics).toContainText(/HTTP time[1-9]\d* ms/);
      await expect(metrics).toContainText(hosted ? /Est\. costUS\$0\.\d{6}/ : 'Est. costUS$0');
      const row = judge.getByRole('row').filter({ hasText: 'Reset & start C' });
      await expect(row).toContainText(invoice === 'handover' ? 'Different company × 1' : 'Separate order × 1');
      await expect(row).toContainText(invoice === 'handover' ? 'S$50,000' : 'S$31,600');
      await page.bringToFront();
      console.info(hosted ? 'Hosted synthetic payment' : 'Live local synthetic payment',
        { check, ...usage, elapsedMs, requestCount, debitCount, balance });
    }
    expect(calls).toBe(2);
  });
});
