import { expect, grantSite, openPopup } from '../tests/chrome';
import { judgePage, start } from '../tests/judge';
import { confirmDeposit, test } from '../tests/renovation';

const endpoint = `http://127.0.0.1:${process.env.LION_AI_TEST_PORT ?? '43114'}/api/investigate`;

test('pending model usage is unknown and a late choice cannot enter the next control', async ({ installed, demo }) => {
  const anchor = installed.pages()[0]!;
  await anchor.goto(`${demo}/ledger`);
  await grantSite(anchor);
  const popup = await openPopup(anchor);
  await popup.getByRole('button', { name: 'Settings' }).click();
  await popup.getByRole('button', { name: 'Allow AI checks' }).click();
  await expect(popup.getByRole('button', { name: 'Turn off AI checks' })).toBeVisible();
  await popup.close();
  const judge = await judgePage(installed, demo);
  const metrics = judge.getByRole('region', { name: 'Investigation' });
  const release = Promise.withResolvers<void>();
  await installed.route(endpoint, async route => {
    await release.promise;
    await route.fulfill({
      headers: { 'x-lion-model-calls': '1' },
      json: { check: 'compare-instalment', usage: { inputTokens: 150, outputTokens: 10, estimatedMicroUsd: 19 } },
    }).catch(() => {});
  });
  const journey = await start(judge, 'Reset & start C');
  await confirmDeposit(journey);
  await journey.goto(`${demo}/invoice?folder=kitchen`);
  await Promise.all([
    installed.waitForEvent('request', r => r.url() === endpoint),
    journey.getByRole('link', { name: 'Review handover payment' }).click(),
  ]);
  await judge.bringToFront();
  try {
    await expect(metrics).toContainText('Pending', { timeout: 1600 });
    await expect(metrics).toContainText('Est. costUnknown');
    const control = await start(judge, 'Reset & start B');
    release.resolve();
    await confirmDeposit(control);
    await control.getByRole('link', { name: 'Open mail' }).click();
    await control.getByRole('link', { name: 'Open my bank' }).click();
    await control.getByRole('button', { name: 'Pay S$18,400' }).click();
    await expect(control.getByRole('heading', { name: 'Payment complete' })).toBeVisible();
    await judge.bringToFront();
    await expect(judge.locator('body')).toContainText('Same company × 1');
    await expect(metrics).toContainText('API requests0');
    await expect(metrics).toContainText('Model calls0');
    await expect(metrics).not.toContainText(/Pending|Final instalment ×|Unknown/);
  } finally {
    release.resolve();
  }
});

test('the judge sees the real completed read, HTTP time and fee separately from the independent payment outcome', async ({ installed, demo }) => {
  const anchor = installed.pages()[0]!;
  await anchor.goto(`${demo}/ledger`);
  await grantSite(anchor);
  const popup = await openPopup(anchor);
  await popup.getByRole('button', { name: 'Settings' }).click();
  await popup.getByRole('button', { name: 'Allow AI checks' }).click();
  await expect(popup.getByRole('button', { name: 'Turn off AI checks' })).toBeVisible();
  await popup.close();
  const judge = await judgePage(installed, demo);
  const metrics = judge.getByRole('region', { name: 'Investigation' });
  const requests: unknown[] = [];
  await installed.route(endpoint, async route => {
    requests.push(route.request().postDataJSON());
    if (requests.length > 1) return route.abort();
    await route.fulfill({
      headers: { 'x-lion-model-calls': '1' },
      json: { check: 'compare-order', usage: { inputTokens: 156, outputTokens: 9, estimatedMicroUsd: 20 } },
    });
  });
  const page = await start(judge, 'Reset & start C');
  await confirmDeposit(page);
  await page.getByRole('link', { name: 'Bank ledger' }).click();
  await page.getByRole('link', { name: 'Kitchen bills' }).click();
  await page.getByRole('link', { name: 'Review delivery payment' }).click();
  await page.getByRole('button', { name: 'Pay S$18,400' }).click();
  await expect(page.getByRole('heading', { name: 'Payment complete' })).toBeVisible();
  await judge.bringToFront();
  await expect(metrics).toContainText('Controlled service');
  await expect(metrics).toContainText('Appliance order × 1');
  await expect(metrics).toContainText('Model calls1');
  await expect(metrics).toContainText('US$0.000020');
  await expect(metrics).toContainText(/HTTP time\d+ ms/);
  await expect(judge.getByRole('row').filter({ hasText: 'Reset & start C' })).toContainText('Separate order × 1');
  expect(await (await fetch(`${demo}/api/ledger`)).json()).toMatchObject({ requestCount: 1, debitCount: 1 });
  expect(requests).toEqual([{ kind: 'competing-payments', invoice: 'delivery', available: 'both' }]);

  const retry = await start(judge, 'Reset & start C');
  await confirmDeposit(retry);
  await retry.goto(`${demo}/invoice?folder=kitchen`);
  await retry.getByRole('link', { name: 'Review handover payment' }).click();
  await expect.poll(() => requests.length).toBe(2);
  await judge.bringToFront();
  await expect(metrics).toContainText('API requests1');
  await expect(metrics).toContainText('Model callsUnknown');
  await expect(metrics).toContainText('Est. costUnknown');
  await expect(metrics).not.toContainText('Appliance order × 1');
  await expect(judge.locator('body')).not.toContainText(/Separate order ×|INV-2607|20269841|attemptId/);

  const control = await start(judge, 'Reset & start A');
  await confirmDeposit(control);
  await control.getByRole('link', { name: 'Open mail' }).click();
  await control.getByRole('link', { name: 'Open my bank' }).click();
  await control.getByRole('button', { name: 'Pay S$18,400' }).click();
  await expect(control.locator('main form')).toHaveCount(0);
  await judge.bringToFront();
  await expect(metrics).toContainText('API requests0');
  await expect(metrics).toContainText('Model calls0');
  await expect(metrics).toContainText('Est. costUS$0');
  await expect(metrics).toContainText('HTTP time0 ms');
  expect(requests).toHaveLength(2);
});
