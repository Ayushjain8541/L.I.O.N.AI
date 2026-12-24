import { setTimeout as hold } from 'node:timers/promises';
import type { BrowserContext, Page } from '@playwright/test';
import { acknowledgeInCompanion, pairTabs } from '../circle-tests/flows.ts';
import { approveSite, expect, launchExtension, openPopup, screen } from '../tests/chrome.ts';
import { start } from '../tests/judge.ts';
import { confirmDeposit } from '../tests/renovation.ts';

// One run per launcher process. Never log URLs, request bodies or sessions.
const traffic = { unexpected: 0, transfers: 0, investigations: 0, alerts: 0, simulatedEmails: 0 };
const documentReads: string[] = [];

export function launch() {
  return launchExtension('', {
    hasTouch: true,
    args: ['--no-proxy-server', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'],
  });
}

// The Circle demo hands the provider request to this in-process sink. Never forward it.
export async function simulateEmail(request: Request) {
  if (request.url !== 'https://api.resend.com/emails' || request.method !== 'POST') {
    traffic.unexpected++;
    return new Response(null, { status: 403 });
  }
  traffic.simulatedEmails++;
  return Response.json({ id: crypto.randomUUID() });
}

export async function watchTraffic(browser: BrowserContext, bank: string, companion: string, circle: string) {
  const allowed = new Set([bank, companion, circle]);
  browser.setDefaultTimeout(6000);
  await browser.route(/^https?:/, route =>
    allowed.has(new URL(route.request().url()).origin) ? route.continue() : route.abort());
  browser.on('request', request => {
    const url = new URL(request.url());
    if (/^https?:$/.test(url.protocol) && !allowed.has(url.origin)) traffic.unexpected++;
    if (url.origin === bank && url.pathname.startsWith('/references/')) {
      if (request.method() !== 'GET' || url.search) traffic.unexpected++;
      documentReads.push(url.pathname);
    }
    if (request.method() !== 'POST') return;
    if (url.href === `${bank}/transfer`) traffic.transfers++;
    if (url.href === `${companion}/api/investigate`) traffic.investigations++;
    if (url.href === `${circle}/api/circle-alert`) traffic.alerts++;
  });
}

async function finalBill(judge: Page, history: 'A' | 'B') {
  const page = await start(judge, `Reset & start ${history}`);
  await expect(page.getByText(history === 'A' ? '202698412K' : '202698421K')).toBeVisible();
  await confirmDeposit(page);
  await page.getByRole('link', { name: 'Open mail' }).click();
  await expect(page.locator('time')).toHaveAttribute('datetime', '2026-07-27');
  await page.getByRole('link', { name: 'Open my bank' }).click();
  await expect(page.getByText('202698421K')).toBeVisible();
  return page;
}

async function evidence(judge: Page, history: 'A' | 'B' | 'C', check: string) {
  await judge.bringToFront();
  const row = judge.getByRole('row').filter({ hasText: `Reset & start ${history}` });
  await expect(row).toContainText('Deposit confirmed');
  await expect(row).toContainText(`${check} × 1`);
  const metrics = judge.getByRole('region', { name: 'Investigation' });
  const calls = history === 'C' ? 1 : 0;
  await expect(metrics).toContainText(`API requests${calls}`);
  await expect(metrics).toContainText(`Model calls${calls}`);
  await expect(metrics).toContainText('Est. costUS$0');
  expect(traffic.investigations).toBe(calls);
  const totals = history === 'A' ? ['0', '0', 'S$50,000'] : ['1', '1', 'S$31,600'];
  await expect(row.getByRole('cell')).toHaveText([/Kampong/, /Current run/, ...totals]);
  const [statement] = await Promise.all([
    judge.waitForEvent('popup'),
    judge.getByRole('link', { name: 'View bank ledger' }).click(),
  ]);
  await expect(statement.getByRole('heading', { name: 'Transfer ledger' })).toBeVisible();
  await expect(statement.locator('main dd')).toHaveText(totals);
  await expect(statement.getByRole('cell')).toHaveText(totals);
  await statement.close();
  console.log(`${history}: ${check}; ledger requests / debits / balance: ${totals.join(' / ')}; model calls: ${calls}`);
}

export async function run(judge: Page, senior: Page, contact: Page, bank: string) {
  const setup = performance.now();
  await approveSite(judge.context(), bank);
  await judge.bringToFront();
  await judge.getByRole('button', { name: 'Allow simulator access' }).click();
  const settings = await openPopup(judge);
  await settings.getByRole('button', { name: 'Settings' }).click();
  await settings.getByRole('button', { name: 'Allow AI checks' }).click();
  await expect(settings.getByRole('button', { name: 'Turn off AI checks' })).toBeVisible();
  await settings.close();
  await pairTabs(senior, contact);
  await judge.bringToFront();
  const metrics = judge.getByRole('region', { name: 'Investigation' });
  await expect(metrics).toContainText('AI enabled · Live Ollama configured · gemma2:9b');
  const started = performance.now();
  console.log(`Automated UI setup: ${Math.round(started - setup)} ms. Starting timed rehearsal.`);
  function mark(label: string) {
    const elapsed = performance.now() - started;
    console.log(`+${Math.round(elapsed)} ms: ${label}`);
    return elapsed;
  }

  const a = await finalBill(judge, 'A');
  const review = await a.locator('main').innerText();
  mark('Deposit confirmed, 6 → 27 July, bank review');
  const pay = (page: Page) => page.getByRole('button', { name: 'Pay S$18,400' }).click();
  expect(traffic.alerts).toBe(0);
  await pay(a);
  const warning = async () => (await screen(a)).map(node => node.name).join(' ');
  await expect.poll(warning).toContain('Payment stopped. No money was sent.');
  expect(await warning()).toMatch(/different company.*original contract/);
  await expect(a.locator('main form')).toHaveCount(0);
  mark('Pay stopped; holding the primary warning for 12 seconds');
  await hold(12_000);
  await a.keyboard.press('Tab');
  await a.keyboard.press('Tab');
  await a.keyboard.press('Enter');
  await expect.poll(warning).toMatch(/cancelled.*202698412K.*202698421K.*Simulation · Sent by email/s);
  expect(traffic.alerts).toBe(1);
  await evidence(judge, 'A', 'Different company');
  await a.bringToFront();
  await a.keyboard.press('Shift+Tab');
  await a.keyboard.press('Enter');
  await expect(a).toHaveURL('about:blank');
  expect(traffic.transfers).toBe(0);
  mark('Why, ledger and Leave payment');

  const b = await finalBill(judge, 'B');
  expect(await b.locator('main').innerText()).toBe(review);
  await pay(b);
  await expect(b.getByRole('heading', { name: 'Payment complete' })).toBeVisible();
  await evidence(judge, 'B', 'Same company');
  mark('Identical bank review, matching deposit');

  const c = await start(judge, 'Reset & start C');
  expect(documentReads).toEqual([]);
  await confirmDeposit(c);
  await c.getByRole('link', { name: 'Bank ledger' }).click();
  await c.getByRole('link', { name: 'Kitchen bills' }).click();
  const endpoint = new URL('/api/investigate', contact.url()).href;
  const [response] = await Promise.all([
    c.context().waitForEvent('response', r => r.url() === endpoint && r.request().method() === 'POST'),
    c.getByRole('link', { name: 'Review delivery payment' }).click(),
  ]);
  expect(response.request().postDataJSON()).toEqual({ kind: 'competing-payments', invoice: 'delivery', available: 'both' });
  expect(response.status()).toBe(200);
  expect(await response.headerValue('x-lion-model-calls')).toBe('1');
  const { check, usage } = await response.json();
  expect(check).toBe('compare-order');
  expect(usage.inputTokens).toBeGreaterThan(0);
  expect(usage.outputTokens).toBeGreaterThan(0);
  expect(usage.estimatedMicroUsd).toBe(0);
  await expect.poll(() => documentReads).toEqual(['/references/order']);
  await pay(c);
  await expect(c.getByRole('heading', { name: 'Payment complete' })).toBeVisible();
  await evidence(judge, 'C', 'Separate order');
  expect(documentReads.slice(1).sort()).toEqual(['/references/instalment', '/references/order']);
  console.log('C: agent selected the delivery note; Pay compared both public payment documents again.');
  await expect(metrics).toContainText('Appliance order × 1');
  await expect(metrics).toContainText(/HTTP time[1-9]\d* ms/);
  const http = await metrics.getByText(/^\d+ ms$/).innerText();
  console.log(`Live local ${check}: ${usage.inputTokens} in, ${usage.outputTokens} out, HTTP ${http}, US$0 API fee`);
  mark('Competing bills resolved and ledger checked');

  await contact.bringToFront();
  await contact.getByRole('button', { name: 'Refresh' }).tap();
  await expect(contact.getByText(/different company.*No money was sent.*Please call/)).toBeVisible();
  await expect(contact.locator('main')).not.toContainText(/2026984|18,400|Kampong|TP-2607/);
  await acknowledgeInCompanion(contact);
  await senior.bringToFront();
  await senior.getByRole('button', { name: 'Refresh' }).click();
  await expect(senior.getByRole('status', { name: 'Payment stopped' })).toContainText('Acknowledged');
  const elapsed = mark('Original alert acknowledged on both surfaces');
  console.log('Observed traffic', traffic);
  expect(traffic).toEqual({ unexpected: 0, transfers: 2, investigations: 1, alerts: 1, simulatedEmails: 1 });
  expect(elapsed).toBeLessThan(180_000);
}
