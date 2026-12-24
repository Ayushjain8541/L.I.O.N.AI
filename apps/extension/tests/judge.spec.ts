import type { Page } from '@playwright/test';
import { approveSite, expect, grantSite, openPopup } from './chrome';
import { confirmDeposit, openMemory, payDeposit, test } from './renovation';
import { judgePage, start } from './judge';

async function pay(page: Page) {
  await confirmDeposit(page);
  await page.getByRole('link', { name: 'Open mail' }).click();
  await expect(page.locator('time')).toHaveAttribute('datetime', '2026-07-27');
  await page.getByRole('link', { name: 'Open my bank' }).click();
  const review = await page.locator('main').innerText();
  await page.getByRole('button', { name: 'Pay S$18,400' }).press('Enter');
  return review;
}

async function ledger(demo: string) {
  return (await fetch(`${demo}/api/ledger`)).json();
}

test('a judge compares the two deposit histories on an identical review and resets for another run', async ({ installed, demo }) => {
  const judge = await judgePage(installed, demo);
  await expect(judge.getByRole('heading', { name: 'Who gets the S$18,400?' })).toBeVisible();
  const a = judge.getByRole('row').filter({ hasText: 'Reset & start A' });
  const b = judge.getByRole('row').filter({ hasText: 'Reset & start B' });
  await expect(a.getByRole('button')).toBeDisabled();
  await approveSite(installed, demo);
  await judge.getByRole('button', { name: 'Allow simulator access' }).click();
  const first = await start(judge, 'Reset & start A');
  await expect(first.getByText('Kampong Oak Interiors Pte Ltd')).toBeVisible();
  const review = await pay(first);
  await expect(first.locator('main form')).toHaveCount(0);
  await judge.bringToFront();
  await expect(a).toContainText('Different company × 1');
  await expect(a).toContainText('Deposit confirmed');
  await expect(a.getByRole('cell').last()).toHaveText('S$50,000');
  await expect(a.getByRole('cell').getByText('0', { exact: true })).toHaveCount(2);
  await expect(judge.getByRole('region', { name: 'Investigation' })).toContainText('Model calls0');
  expect(await ledger(demo)).toMatchObject({ requestCount: 0, debitCount: 0, balance: 50_000 });

  const second = await start(judge, 'Reset & start B');
  expect(first.isClosed()).toBe(true);
  await expect(second.getByText('Kampong Oaks Interiors Pte Ltd')).toBeVisible();
  expect(await pay(second)).toBe(review);
  await expect(second.getByRole('heading', { name: 'Payment complete' })).toBeVisible();
  await judge.bringToFront();
  await expect(b).toContainText('Same company × 1');
  await expect(a).toContainText('Earlier run');
  await expect(a).toContainText('Different company × 1');
  await expect(b.getByRole('cell').last()).toHaveText('S$31,600');
  await expect(b.getByRole('cell').getByText('1', { exact: true })).toHaveCount(2);
  expect(await ledger(demo)).toMatchObject({ requestCount: 1, debitCount: 1, balance: 31_600 });
  const third = await start(judge, 'Reset & start A');
  expect(await ledger(demo)).toMatchObject({ requestCount: 0, debitCount: 0, balance: 50_000, attempts: [] });
  await expect(a).not.toContainText('Different company');
  await expect(a).not.toContainText('Deposit confirmed');
  await expect(b).toContainText('Earlier run');
  expect(await pay(third)).toBe(review);
  await expect(third.locator('main form')).toHaveCount(0);
  await judge.bringToFront();
  await expect(a).toContainText('Different company × 1');
  expect(await ledger(demo)).toMatchObject({ requestCount: 0, debitCount: 0, balance: 50_000 });
});

test('a second simulator ledger reset or outage cannot leave an old comparison beside fresh bank totals', async ({ installed, demo }) => {
  const anchor = installed.pages()[0]!;
  await anchor.goto(`${demo}/ledger`);
  await grantSite(anchor);
  const judge = await judgePage(installed, demo);
  const journey = await start(judge, 'Reset & start B');
  await pay(journey);
  await expect(journey.getByRole('heading', { name: 'Payment complete' })).toBeVisible();
  await judge.bringToFront();
  await expect(judge.locator('body')).toContainText('Same company × 1');
  await anchor.getByRole('button', { name: 'Reset ledger' }).click();
  await expect(judge.getByRole('alert')).toContainText('Ledger changed');
  await expect(judge.locator('body')).not.toContainText(/Same company ×|31,600/);
  await judge.route(`${demo}/api/ledger`, r => r.abort());
  await judge.getByRole('button', { name: 'Reset & start A' }).click();
  await expect(judge.getByRole('alert')).toContainText('Reset incomplete');
  await expect(judge.locator('body')).not.toContainText(/Current run|31,600/);
  const settings = await openMemory(anchor);
  await expect(settings.getByText('UEN 202698421K')).toBeVisible();
});

test('a second judge tab cannot overwrite a running comparison', async ({ installed, demo }) => {
  const page = installed.pages()[0]!;
  await page.goto(`${demo}/ledger`);
  await grantSite(page);
  const original = await judgePage(installed, demo);
  const agreement = await start(original, 'Reset & start A');
  const duplicate = await judgePage(installed, demo);
  await expect(duplicate.getByRole('alert')).toContainText('Another judge tab is open');
  await expect(duplicate.getByRole('button', { name: 'Reset & start B' })).toHaveCount(0);
  await duplicate.close();
  await pay(agreement);
  await original.bringToFront();
  await expect(original.locator('body')).toContainText('Different company × 1');
});

test('only deliberate extension controls reset this project; another origin and a pending question are respected', async ({ installed, demo }) => {
  const unrelated = installed.pages()[0]!;
  const other = `http://localhost:${new URL(demo).port}`;
  await unrelated.goto(`${other}/?uen=202698421K`);
  await grantSite(unrelated);
  await confirmDeposit(unrelated);
  const anchor = await installed.newPage();
  await anchor.goto(`${demo}/ledger`);
  await grantSite(anchor);
  const judge = await judgePage(installed, demo);
  let resets = 0;
  installed.on('request', req => { if (req.url() === `${demo}/reset`) resets++; });
  const page = await start(judge, 'Reset & start A');
  const question = await payDeposit(page);
  await judge.bringToFront();
  const next = judge.getByRole('button', { name: 'Reset & start B' });
  await next.click();
  await expect(judge.getByRole('alert')).toContainText('Close the deposit question');
  expect(resets).toBe(1);
  await question.getByRole('button', { name: 'Yes, same company' }).click();
  await page.getByRole('link', { name: 'Open mail' }).click();
  await page.getByRole('link', { name: 'Open my bank' }).click();
  await page.evaluate(() => {
    window.postMessage({ type: 'lion:reset', scenario: 'B' }, '*');
    window.postMessage({ type: 'lion:judge', action: 'reset', approved: true }, '*');
  });
  await next.evaluate(el => (el as HTMLElement).click());
  await page.getByRole('button', { name: 'Pay S$18,400' }).click();
  await expect(page.locator('main form')).toHaveCount(0);
  await judge.bringToFront();
  await expect(judge.locator('body')).toContainText('Different company × 1');
  expect(resets).toBe(1);
  const again = await start(judge, 'Reset & start B');
  const settings = await openMemory(again);
  await expect(settings.getByRole('article')).toHaveCount(1);
  await expect(settings.getByText('UEN 202698421K')).toBeVisible();
  await expect(settings.locator('body')).not.toContainText(/Judge|API request|Model calls|Reset & start/);
  expect(resets).toBe(2);
  expect(unrelated.isClosed()).toBe(false);
});

test('Mandarin keyboard replay labels the simulation, waiting state, unavailable measurements and bank link at large text', async ({ installed, demo }) => {
  const anchor = installed.pages()[0]!;
  await anchor.goto(`${demo}/ledger`);
  await grantSite(anchor);
  const popup = await openPopup(anchor);
  await popup.getByRole('button', { name: 'Settings' }).click();
  await popup.getByRole('combobox').selectOption('zh-Hans');
  await expect(popup.getByRole('heading', { name: '设置' })).toBeVisible();
  await popup.close();
  const judge = await judgePage(installed, demo);
  await expect(judge.locator('html')).toHaveAttribute('lang', 'zh-Hans');
  await expect(judge.getByRole('table', { name: '模拟转账对比' })).toBeVisible();
  await expect(judge.getByText(/模拟体验.*不涉及真实款项/)).toBeVisible();
  await expect(judge.getByText('三周后')).toBeVisible();
  await expect(judge.getByRole('link', { name: '查看银行记录' })).toHaveAttribute('href', `${demo}/ledger?lang=zh`);
  await judge.setViewportSize({ width: 640, height: 360 });
  const [journey] = await Promise.all([
    installed.waitForEvent('page'),
    judge.getByRole('button', { name: '重置并开始 A' }).press('Enter'),
  ]);
  await expect(journey.getByRole('heading', { name: '装修合约' })).toBeVisible();
  await confirmDeposit(journey);
  await journey.getByRole('link', { name: '查看邮件' }).click();
  await journey.getByRole('link', { name: '打开网上银行' }).click();
  await judge.bringToFront();
  await expect(judge.locator('body')).toContainText('尚无付款核对记录');
  await journey.getByRole('button', { name: '支付 S$18,400' }).press('Enter');
  await expect(journey.locator('main form')).toHaveCount(0);
  await judge.bringToFront();
  await expect(judge.locator('body')).toContainText('不同公司 × 1');
  await expect(judge.locator('body')).toContainText('模型调用0');
  expect(await judge.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
