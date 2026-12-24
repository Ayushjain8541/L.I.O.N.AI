import { setTimeout as delay } from 'node:timers/promises';
import { dialogs, expect, grantSite, openPopup } from '../tests/chrome';
import { confirmDeposit, test } from '../tests/renovation';

const pass = 'a'.repeat(43);
const endpoint = 'https://ai.example.test/api/investigate';

test('hosted checks require a verified demo pass, send only categories, and stop on revocation', async ({ installed }) => {
  const page = installed.pages()[0]!;
  await page.route('https://benefit.test/', route => route.fulfill({
    contentType: 'text/html', body: '<h1>CDC Vouchers</h1><p>Register your mobile number. Fictional Ada.</p>',
  }));
  await page.goto('https://benefit.test/');
  const methods: string[] = [];
  await installed.route('https://ai.example.test/**', async route => {
    const req = route.request();
    expect(req.url()).toBe(endpoint);
    methods.push(req.method());
    const valid = req.headers().authorization === `Bearer ${pass}`;
    if (req.method() === 'HEAD') {
      expect(req.postData()).toBeNull();
      return route.fulfill({ status: valid ? 204 : 403 });
    }
    expect(valid).toBe(true);
    expect(req.postDataJSON()).toEqual({ kind: 'benefit', scheme: 'cdc', detail: 'mobile' });
    await route.fulfill({ headers: {
      'x-lion-model-calls': '1', 'access-control-expose-headers': 'x-lion-model-calls',
    }, json: {
      check: 'cdc-mobile', usage: { inputTokens: 99, outputTokens: 12, estimatedMicroUsd: 16 },
    } });
  });
  const popup = await openPopup(page);
  await popup.getByRole('button', { name: 'Settings' }).click();
  const input = popup.getByLabel('AI demo pass');
  await expect(input).toHaveAttribute('type', 'password');
  const allow = popup.getByRole('button', { name: 'Allow AI checks' });
  await input.fill('sk-not-a-pass');
  await allow.click();
  await expect(popup.getByRole('alert')).toBeVisible();
  expect(methods).toEqual([]);
  await input.fill(`lion_${'b'.repeat(43)}`);
  await allow.click();
  await expect.poll(() => methods).toEqual(['HEAD']);
  await expect(input).toBeEnabled();
  await input.fill(`lion_${pass}`);
  await allow.click();
  await expect(popup.getByRole('button', { name: 'Turn off AI checks' })).toBeVisible();
  await popup.close();
  const next = await openPopup(page);
  await next.clock.setFixedTime(new Date('2026-12-25T10:00:00Z'));
  const ask = next.getByRole('button', { name: 'Ask L.I.O.N.' });
  await ask.click();
  await expect.poll(() => methods).toEqual(['HEAD', 'HEAD', 'POST']);
  await expect(next.getByRole('alert')).toContainText(/can’t verify/i);
  await next.getByRole('button', { name: 'Back' }).click();
  await next.getByRole('button', { name: 'Settings' }).click();
  await next.getByRole('button', { name: 'Turn off AI checks' }).click();
  await expect(next.getByLabel('AI demo pass')).toHaveValue('');
  await next.getByRole('button', { name: 'Back' }).click();
  await ask.click();
  await expect(next.getByRole('alert')).toContainText(/not enough information/i);
  expect(methods).toEqual(['HEAD', 'HEAD', 'POST']);
});

test('Mandarin consent and an exhausted hosted quota leave local guidance available', async ({ installed }) => {
  const page = installed.pages()[0]!;
  await page.route('https://benefit.test/', route => route.fulfill({
    contentType: 'text/html', body: '<h1>CDC Vouchers</h1><p>Register your mobile number.</p>',
  }));
  await page.goto('https://benefit.test/');
  const methods: string[] = [];
  await installed.route(endpoint, route => {
    const method = route.request().method();
    methods.push(method);
    return route.fulfill({ status: method === 'HEAD' ? 204 : 429 });
  });
  const popup = await openPopup(page);
  await popup.getByRole('button', { name: 'Settings' }).click();
  await popup.getByRole('combobox').selectOption('zh-Hans');
  await popup.getByLabel('AI 演示通行码').fill(`lion_${pass}`);
  await popup.getByRole('button', { name: '允许 AI 检查' }).click();
  await expect(popup.getByRole('button', { name: '关闭 AI 检查' })).toBeVisible();
  await popup.getByRole('button', { name: '返回' }).click();
  await popup.getByRole('button', { name: '询问 L.I.O.N.' }).click();
  await expect(popup.getByRole('alert')).toContainText(/资料|信息/);
  await expect(popup.getByRole('link', { name: /CDC|社理会/ })).toBeVisible();
  expect(methods).toEqual(['HEAD', 'POST']);
});

for (const payEarly of [false, true]) {
  test(payEarly ? 'Pay during a slow hosted check still stops a diversion inside the local hold'
    : 'a hosted response after 2.4 seconds can select a document while the senior is reading', async ({ installed, demo }) => {
    const page = installed.pages()[0]!;
    await page.goto(demo);
    await grantSite(page);
    await confirmDeposit(page);
    const sent = Promise.withResolvers<void>();
    const reads: string[] = [];
    installed.on('request', request => {
      if (request.url().startsWith(`${demo}/references/`)) reads.push(request.url());
    });
    await installed.route(endpoint, async route => {
      const req = route.request();
      expect(req.headers().authorization).toBe(`Bearer ${pass}`);
      if (req.method() === 'HEAD') return route.fulfill({ status: 204 });
      expect(req.postDataJSON()).toEqual({ kind: 'competing-payments', invoice: 'handover', available: 'both' });
      sent.resolve();
      await delay(payEarly ? 3400 : 2400);
      await route.fulfill({ headers: {
        'x-lion-model-calls': '1', 'access-control-expose-headers': 'x-lion-model-calls',
      }, json: {
        check: 'compare-instalment', usage: { inputTokens: 190, outputTokens: 12, estimatedMicroUsd: 25 },
      } });
    });
    const popup = await openPopup(page);
    await popup.getByRole('button', { name: 'Settings' }).click();
    await popup.getByLabel('AI demo pass').fill(`lion_${pass}`);
    await popup.getByRole('button', { name: 'Allow AI checks' }).click();
    await expect(popup.getByRole('button', { name: 'Turn off AI checks' })).toBeVisible();
    await popup.close();
    await page.goto(`${demo}/invoice?folder=kitchen`);
    await page.getByRole('link', { name: 'Review handover payment' }).click();
    await sent.promise;
    if (!payEarly) await expect.poll(() => reads, { timeout: 4000 }).toEqual([`${demo}/references/instalment`]);
    await page.getByRole('button', { name: 'Pay S$18,400' }).click();
    await expect.poll(() => dialogs(page), { timeout: 2500, intervals: [100] })
      .toEqual(['Payment stopped. No money was sent.']);
    expect(await (await fetch(`${demo}/api/ledger`)).json()).toMatchObject({
      requestCount: 0, debitCount: 0, balance: 50_000,
    });
  });
}
