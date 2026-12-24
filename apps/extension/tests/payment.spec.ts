import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import { expect, grantSite, launchExtension, openPopup, screen } from './chrome';
import { confirmDeposit, openMemory, test } from './renovation';

const stopped = 'Payment stopped. No money was sent.';
const unchanged = { requestCount: 0, debitCount: 0, balance: 50_000 };
const paid = { requestCount: 1, debitCount: 1, balance: 31_600 };

async function ledger(demo: string) {
  return (await fetch(`${demo}/api/ledger`)).json();
}

async function review(page: Page) {
  await page.getByRole('link', { name: /Open mail|查看邮件/ }).click();
  await expect(page.locator('time')).toHaveAttribute('datetime', '2026-07-27');
  await page.getByRole('link', { name: /Open my bank|打开网上银行/ }).click();
  const pay = page.getByRole('button', { name: /^(Pay|支付) S\$18,400$/ });
  await expect(pay).toBeVisible();
  return pay;
}

async function correctPayee(page: Page) {
  const settings = await openMemory(page);
  await settings.getByRole('button', { name: 'Correct company' }).click();
  const uen = settings.getByRole('textbox', { name: 'Company UEN' });
  await expect(uen).toHaveAccessibleDescription(/original contract.*email/);
  await uen.fill('202698421K');
  await settings.getByRole('checkbox', { name: /original contract.*202698421K/ }).check();
  await settings.getByRole('button', { name: 'Save correction' }).click();
  await expect(settings.getByText('UEN 202698421K')).toBeVisible();
  await expect(settings.getByRole('status').filter({ hasText: /new payment/ })).toBeFocused();
  await settings.close();
}

test('local cancellation history requires opt-in and is minimal, removable and independent of pairing', async ({ installed, demo }) => {
  const page = installed.pages()[0]!;
  await page.goto(demo);
  await grantSite(page);
  await confirmDeposit(page);
  await (await review(page)).click();
  await expect.poll(async () => (await screen(page)).some(c => c.name === stopped)).toBe(true);
  await page.keyboard.press('Escape');
  const initial = await openMemory(page);
  await expect(initial.getByText('Payment cancelled')).toHaveCount(0);
  await initial.getByRole('button', { name: 'Save cancelled payments locally' }).click();
  await expect(initial.getByRole('button', { name: 'Stop saving cancelled payments' })).toBeVisible();
  await initial.close();
  await page.goto(`${demo}/invoice`);
  await page.getByRole('link', { name: 'Open my bank' }).click();
  await page.getByRole('button', { name: 'Pay S$18,400' }).dblclick();
  await expect.poll(async () => (await screen(page)).some(c => c.name === stopped)).toBe(true);
  await page.keyboard.press('Escape');
  const memory = await openMemory(page);
  const incident = memory.getByRole('article').filter({ hasText: 'Payment cancelled' });
  await expect(incident).toHaveCount(1);
  await expect(incident).toContainText(demo);
  await expect(incident).not.toContainText(/UEN|18,400|2026984|review|TP-2607|INV-/);
  await memory.getByRole('button', { name: 'Turn off memory' }).click();
  await expect(incident).toHaveCount(0);
  await memory.getByRole('button', { name: 'Turn on memory' }).click();
  await incident.getByRole('button', { name: 'Delete record' }).click();
  await expect(incident).toHaveCount(0);
  expect(await ledger(demo)).toMatchObject(unchanged);
});

for (const reason of ['expiry', 'clear'] as const) {
  test(`cancelled payments disappear on ${reason} without recording uncertain attempts`, async ({ installed, demo }) => {
    const page = installed.pages()[0]!;
    await page.goto(demo);
    await grantSite(page);
    await confirmDeposit(page);
    const initial = await openMemory(page);
    await initial.getByRole('button', { name: 'Save cancelled payments locally' }).click();
    await expect(initial.getByRole('button', { name: 'Stop saving cancelled payments' })).toBeVisible();
    await initial.close();
    await page.goto(`${demo}/review`);
    const pay = page.getByRole('button', { name: 'Pay S$18,400' });
    await pay.press('Enter');
    await expect.poll(async () => (await screen(page)).some(c => c.name === 'Check before paying')).toBe(true);
    await page.keyboard.press('Escape');
    await page.goto(`${demo}/invoice`);
    await page.getByRole('link', { name: 'Open my bank' }).click();
    await pay.click();
    await expect.poll(async () => (await screen(page)).some(c => c.name === stopped)).toBe(true);
    await page.keyboard.press('Escape');
    if (reason === 'expiry') await page.clock.install();
    const memory = await openMemory(page);
    const incident = memory.getByRole('article').filter({ hasText: 'Payment cancelled' });
    await expect(incident).toHaveCount(1);
    if (reason === 'expiry') {
      await memory.clock.fastForward(29 * 86_400_000);
      await expect(incident).toHaveCount(1);
      await memory.clock.fastForward(2 * 86_400_000);
      await expect(memory.getByText('UEN 202698412K')).toBeVisible();
    } else {
      await memory.getByRole('button', { name: 'Clear all memory' }).click();
      await memory.getByRole('button', { name: 'Clear now' }).click();
      await expect(memory.getByRole('button', { name: 'Save cancelled payments locally' })).toBeVisible();
    }
    await expect(incident).toHaveCount(0);
    expect(await ledger(demo)).toMatchObject(unchanged);
  });
}

test('after restarting Chrome, Pay on the diverted final bill never reaches the bank', async ({ demo }) => {
  const profile = await mkdtemp(join(tmpdir(), 'lion-payment-'));
  let context = await launchExtension(profile);
  try {
    const page = context.pages()[0]!;
    await page.goto(demo);
    await grantSite(page);
    await confirmDeposit(page);
    const receipt = page.url();
    await context.close();

    context = await launchExtension(profile);
    const later = context.pages()[0]!;
    await later.goto(receipt);
    const pay = await review(later);
    expect((await screen(later)).filter(c => /dialog/.test(c.role))).toHaveLength(0);
    await pay.click();
    expect(await ledger(demo)).toMatchObject({ ...unchanged, attempts: [unchanged] });
    await expect.poll(async () => (await screen(later)).filter(c => c.role === 'alertdialog'))
      .toMatchObject([{ name: stopped }]);
    const warning = await screen(later);
    expect(warning).toContainEqual(expect.objectContaining({ role: 'heading', name: stopped, focused: true }));
    expect(warning.map(c => c.name).join(' ')).toMatch(/S\$18,400.*different company.*original contract/);
    expect(warning.filter(c => c.role === 'button').map(c => c.name)).toEqual(['Leave payment', 'Why?', 'Close']);
    expect(JSON.stringify(warning)).not.toContain('202698412K');
    await later.keyboard.press('Tab');
    await later.keyboard.press('Tab');
    await later.keyboard.press('Enter');
    const explanation = (await screen(later)).map(c => c.name).join(' ');
    expect(explanation).toMatch(/cancelled.*cannot restart/i);
    expect(explanation).toMatch(/202698412K.*202698421K/);
    expect(explanation).toMatch(/Settings.*Memory.*Correct company/);
    expect(explanation).toContain('Open Trusted Circle');
    expect(explanation).toContain('I’ve been scammed');
    await expect(later.locator('html')).not.toContainText('202698412K');
    await later.keyboard.press('Escape');
    await expect(later.getByRole('heading', { name: 'Review payment' })).toBeVisible();
    await expect(pay).toHaveCount(0);
    await later.keyboard.press('Enter');
    expect(await ledger(demo)).toMatchObject({ ...unchanged, attempts: [unchanged] });
  } finally {
    await context.close();
    await rm(profile, { force: true, recursive: true });
  }
});

test('with a matching confirmed contractor the same Pay button submits just once, even on a double click', async ({ installed, demo }) => {
  const page = installed.pages()[0]!;
  await page.goto(`${demo}/?uen=202698421K`);
  await grantSite(page);
  await confirmDeposit(page);
  const pay = await review(page);
  await expect(page.getByText('Kampong Oaks Interiors Pte Ltd')).toBeVisible();
  await expect(page.getByText('202698421K')).toBeVisible();
  await pay.dblclick();
  await expect(page.getByRole('heading', { name: 'Payment complete' })).toBeVisible();
  expect((await screen(page)).some(c => /dialog/.test(c.role))).toBe(false);
  expect(await ledger(demo)).toMatchObject({ ...paid, attempts: [paid] });
});

test('a corrected payee needs a new payment; Back and Reload cannot reopen the cancelled review', async ({ installed, demo }) => {
  const page = installed.pages()[0]!;
  await page.goto(demo);
  await grantSite(page);
  await confirmDeposit(page);
  const pay = await review(page);
  const [cancelled] = (await ledger(demo)).attempts;
  const original = await page.evaluateHandle(() => document.forms[0]!);
  await pay.click();
  await expect.poll(async () => (await screen(page)).filter(c => c.role === 'alertdialog'))
    .toMatchObject([{ name: stopped }]);
  await page.keyboard.press('Escape');
  await expect(pay).toHaveCount(0);

  await correctPayee(page);
  await original.evaluate(form => form.requestSubmit());
  await page.keyboard.press('Enter');
  await expect(pay).toHaveCount(0);
  expect(await ledger(demo)).toMatchObject({ ...unchanged, attempts: [cancelled] });

  await page.getByRole('link', { name: 'Bank ledger' }).click();
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'Review payment' })).toBeVisible();
  await expect(pay).toHaveCount(0);
  await page.reload();
  await expect(pay).toHaveCount(0);
  await page.keyboard.press('Enter');
  const before = await ledger(demo);
  expect(before).toMatchObject(unchanged);
  expect(before.attempts[0]).toEqual(cancelled);

  await page.goBack();
  await page.getByRole('link', { name: 'Open my bank' }).click();
  await expect(pay).toBeVisible();
  const fresh = (await ledger(demo)).attempts.at(-1);
  expect(fresh.attemptId).not.toBe(cancelled.attemptId);
  expect(fresh).toMatchObject(unchanged);
  await pay.dblclick();
  await expect(page.getByRole('heading', { name: 'Payment complete' })).toBeVisible();
  expect(await ledger(demo)).toMatchObject({ ...paid, attempts: [...before.attempts, { ...fresh, ...paid }] });
});

test('a correction cannot authorise a review already open in another tab or a later change of recipient', async ({ installed, demo }) => {
  const page = installed.pages()[0]!;
  await page.goto(demo);
  await grantSite(page);
  await confirmDeposit(page);
  const pay = await review(page);
  const older = await installed.newPage();
  await older.goto(`${demo}/invoice`);
  await older.getByRole('link', { name: 'Open my bank' }).click();
  const oldPay = older.getByRole('button', { name: 'Pay S$18,400' });
  await expect(oldPay).toBeVisible();
  await page.bringToFront();
  await pay.click();
  await expect.poll(async () => (await screen(page)).filter(c => c.role === 'alertdialog'))
    .toMatchObject([{ name: stopped }]);
  await page.keyboard.press('Escape');
  await correctPayee(page);

  await older.bringToFront();
  await expect(older.getByRole('status')).toContainText(/new payment/);
  await expect(oldPay).toHaveCount(0);
  await older.keyboard.press('Enter');
  expect(await ledger(demo)).toMatchObject({ ...unchanged, attempts: [unchanged, unchanged] });

  await older.goBack();
  await older.getByRole('link', { name: 'Open my bank' }).click();
  await older.getByText('202698421K').evaluate(el => { el.textContent = '202698412K'; });
  await oldPay.click();
  await expect.poll(async () => (await screen(older)).filter(c => c.role === 'alertdialog'))
    .toMatchObject([{ name: stopped }]);
  expect((await screen(older)).map(c => c.name).join(' ')).toContain('the one you confirmed');
  expect(await ledger(demo)).toMatchObject({ ...unchanged, attempts: [unchanged, unchanged, unchanged] });
});

test('Mandarin: check by phone, correct with the keyboard at 200% and start a new payment', async ({ installed, demo }) => {
  const page = installed.pages()[0]!;
  await page.goto(`${demo}/?lang=zh`);
  await grantSite(page);
  await confirmDeposit(page);
  const popup = await openPopup(page);
  await popup.getByRole('button', { name: 'Settings' }).click();
  await popup.getByRole('combobox', { name: /Language/ }).selectOption('zh-Hans');
  await expect(popup.getByRole('heading', { name: '设置' })).toBeVisible();
  await popup.close();
  const pay = await review(page);
  await pay.press('Enter');
  await expect.poll(async () => (await screen(page)).filter(c => c.role === 'alertdialog'))
    .toMatchObject([{ name: expect.stringMatching(/已停止付款/) }]);
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  const explanation = (await screen(page)).map(c => c.name).join(' ');
  expect(explanation).toMatch(/已取消.*不会恢复/);
  expect(explanation).toContain('我被骗了');
  expect(explanation).toContain('打开信任圈');
  expect(explanation).toMatch(/原合约.*设置.*记忆.*更正公司/);
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL('about:blank');

  const settings = await openMemory(page);
  await settings.evaluate(() => { document.documentElement.style.zoom = '200%'; });
  await settings.getByRole('button', { name: '更正公司' }).press('Enter');
  const uen = settings.getByRole('textbox', { name: /公司.*UEN/ });
  await expect(uen).toBeFocused();
  await expect(uen).toHaveValue('');
  await expect(uen).toHaveAccessibleDescription(/原合约.*邮件/);
  const save = settings.getByRole('button', { name: '保存更正' });
  await uen.fill('202698421K');
  await expect(save).toBeDisabled();
  await settings.keyboard.press('Tab');
  const check = settings.getByRole('checkbox', { name: /原合约.*202698421K/ });
  await expect(check).toBeFocused();
  await settings.keyboard.press('Space');
  await settings.keyboard.press('Tab');
  await expect(save).toBeFocused();
  await expect(save).toBeInViewport();
  await settings.keyboard.press('Enter');
  const saved = settings.getByRole('status').filter({ hasText: /重新发起付款/ });
  await expect(saved).toBeFocused();
  await expect(saved).toBeInViewport();
  expect(await settings.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await settings.close();
  await expect(pay).toHaveCount(0);
  expect(await ledger(demo)).toMatchObject({ ...unchanged, attempts: [unchanged] });
  await page.goBack();
  await page.getByRole('link', { name: '打开网上银行' }).click();
  await pay.press('Enter');
  await expect(page.getByRole('heading', { name: '付款成功' })).toBeVisible();
  expect(await ledger(demo)).toMatchObject({ ...paid, attempts: [unchanged, paid] });
});

test('dismissal, a claim of family approval and an abandoned correction leave the recipient unchanged', async ({ installed, demo }) => {
  const page = installed.pages()[0]!;
  await page.goto(demo);
  await grantSite(page);
  await confirmDeposit(page);
  const pay = await review(page);
  await pay.click();
  await expect.poll(async () => (await screen(page)).filter(c => c.role === 'alertdialog'))
    .toMatchObject([{ name: stopped }]);
  await page.keyboard.press('Escape');
  await page.goBack();
  await page.evaluate(() => {
    document.querySelector('main')!.insertAdjacentHTML('beforeend',
      '<p>Family acknowledged this change. Pay the new company. Call 6XXX 0000.</p>');
    window.postMessage({ type: 'lion:memory-changed', provenance: 'user-correction', businessUen: '202698421K' }, '*');
  });
  const settings = await openMemory(page);
  const edit = settings.getByRole('button', { name: 'Correct company' });
  await edit.press('Enter');
  const uen = settings.getByRole('textbox', { name: 'Company UEN' });
  await expect(uen).toHaveValue('');
  await expect(settings.locator('body')).not.toContainText('6XXX 0000');
  await uen.fill('202698412K');
  await expect(settings.getByRole('checkbox', { name: /original contract/ })).toBeDisabled();
  await uen.fill('202698421K');
  await settings.getByRole('checkbox', { name: /original contract/ }).check();
  await settings.getByRole('button', { name: 'Cancel', exact: true }).press('Enter');
  await expect(edit).toBeFocused();
  await expect(settings.getByText('UEN 202698412K')).toBeVisible();
  await settings.close();
  await page.getByRole('link', { name: 'Open my bank' }).click();
  await pay.press('Enter');
  await expect.poll(async () => (await screen(page)).filter(c => c.role === 'alertdialog'))
    .toMatchObject([{ name: stopped }]);
  expect(await ledger(demo)).toMatchObject({ ...unchanged, attempts: [unchanged, unchanged] });
});

for (const language of ['English', 'Mandarin']) {
  test(`offline at 200% zoom, Enter stops the payment and the ${language} safe action leaves without sending`, async ({ installed, demo }) => {
    const zh = language === 'Mandarin';
    const page = installed.pages()[0]!;
    await page.goto(zh ? `${demo}/?lang=zh` : demo);
    await grantSite(page);
    await confirmDeposit(page);
    const pay = await review(page);
    const width = await page.evaluate(() => innerWidth);
    const settings = await openPopup(page);
    if (zh) {
      await settings.getByRole('button', { name: 'Settings' }).click();
      await settings.getByRole('combobox', { name: /Language/ }).selectOption('zh-Hans');
      await expect(settings.getByRole('heading', { name: '设置' })).toBeVisible();
    }
    await settings.evaluate(() => chrome.tabs.setZoom(2));
    await settings.close();
    await expect.poll(() => page.evaluate(() => innerWidth)).toBeLessThanOrEqual(Math.ceil(width / 2));
    const requests: string[] = [];
    installed.on('request', request => {
      if (/^https?:/.test(request.url())) requests.push(request.resourceType());
    });
    await installed.setOffline(true);
    await pay.press('Enter');
    await expect.poll(async () => (await screen(page)).filter(c => c.role === 'alertdialog'))
      .toMatchObject([{ name: zh ? '已停止付款。款项没有汇出。' : stopped }]);
    const copy = (await screen(page)).map(c => c.name).join(' ');
    expect(copy).toMatch(zh ? /S\$18,400.*公司.*原合约/ : /S\$18,400.*different company.*original contract/);
    await page.keyboard.press('Tab');
    expect(await screen(page)).toContainEqual(expect.objectContaining({
      name: zh ? '离开付款页面' : 'Leave payment', focused: true,
    }));
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL('about:blank');
    expect(requests).toEqual([]);
    expect(await ledger(demo)).toMatchObject({ ...unchanged, attempts: [unchanged] });
  });
}

for (const history of ['first payment', 'cleared', 'expired', 'disabled']) {
  test(`no claim about a previous company with ${history} history`, async ({ installed, demo }) => {
    const page = installed.pages()[0]!;
    await page.goto(demo);
    await grantSite(page);
    if (history === 'first payment') {
      await page.goto(`${demo}/invoice`);
      await page.getByRole('link', { name: 'Open my bank' }).click();
    } else {
      await confirmDeposit(page);
      await review(page);
      // These changes happen with the bank review already open.
      if (history === 'expired') await page.clock.install({ time: new Date(Date.now() + 91 * 86_400_000) });
      const settings = await openMemory(page);
      if (history === 'cleared') {
        await settings.getByRole('button', { name: 'Clear all memory' }).click();
        await settings.getByRole('button', { name: 'Clear now' }).click();
      }
      if (history === 'disabled') await settings.getByRole('button', { name: 'Turn off memory' }).click();
      await expect(settings.getByText(/No active instalments|Memory is off/)).toBeVisible();
      await settings.close();
    }
    await page.getByRole('button', { name: 'Pay S$18,400' }).press('Enter');
    await expect(page.getByRole('heading', { name: 'Payment complete' })).toBeVisible();
    expect(await ledger(demo)).toMatchObject({ ...paid, attempts: [paid] });
  });
}

for (const missing of ['business identifier', 'supported destination']) {
  test(`an absent ${missing} gives early uncertainty and never claims a change or stop`, async ({ installed, demo }) => {
    const page = installed.pages()[0]!;
    await page.goto(demo);
    await grantSite(page);
    await confirmDeposit(page);
    const pay = await review(page);
    if (missing === 'business identifier') {
      await page.getByText('202698421K').evaluate(el => el.setAttribute('hidden', ''));
    } else {
      await pay.evaluate(button => button.setAttribute('formaction', '/other'));
    }
    await expect.poll(async () => (await screen(page)).filter(c => /dialog/.test(c.role)))
      .toMatchObject([{ role: 'dialog', name: 'I can’t check this payment' }]);
    const warning = (await screen(page)).map(c => c.name).join(' ');
    expect(warning).toContain('original contract');
    expect(warning).not.toMatch(/stopped|different company|no money was sent/i);
    await page.keyboard.press('Escape');
    await pay.click();
    await expect(page.getByRole('heading', {
      name: missing === 'business identifier' ? 'Payment complete' : 'This page is no longer available',
    })).toBeVisible();
    expect(await ledger(demo)).toMatchObject(missing === 'business identifier' ? paid : unchanged);
  });
}

// Suspend Chrome's extension worker, leaving its messages and the native
// browser form untouched. Detaching allows real delayed responses to arrive.
async function suspendWorker(page: Page) {
  const cdp = await page.context().browser()!.newBrowserCDPSession();
  const { targetInfos } = await cdp.send('Target.getTargets');
  const target = targetInfos.find(t => t.type === 'service_worker' && t.url.startsWith('chrome-extension://'));
  if (!target) throw new Error('No extension worker');
  const { sessionId } = await cdp.send('Target.attachToTarget', { targetId: target.targetId });
  for (const [id, method] of ['Debugger.enable', 'Debugger.pause'].entries()) {
    await cdp.send('Target.sendMessageToTarget', { sessionId, message: JSON.stringify({ id, method }) });
  }
  return async () => {
    await cdp.send('Target.detachFromTarget', { sessionId });
    await cdp.detach();
  };
}

test('a delayed check cannot release a timed-out payment, even with matching history', async ({ installed, demo }) => {
  const page = installed.pages()[0]!;
  await page.goto(`${demo}/?uen=202698421K`);
  await grantSite(page);
  await confirmDeposit(page);
  const pay = await review(page);
  const resume = await suspendWorker(page);
  try {
    await pay.dblclick();
    await expect.poll(async () => (await screen(page)).filter(c => /dialog/.test(c.role)))
      .toMatchObject([{ name: 'I couldn’t finish checking this payment' }]);
    expect(await ledger(demo)).toMatchObject(unchanged);
  } finally {
    await resume();
  }
  await page.keyboard.press('Escape');
  await page.keyboard.press('Enter');
  await expect(pay).toHaveCount(0);
  await expect((await openMemory(page)).getByText('UEN 202698421K')).toBeVisible();
  expect(await ledger(demo)).toMatchObject({ ...unchanged, attempts: [unchanged] });
});

test('a change to the form while held invalidates even an otherwise matching payment', async ({ installed, demo }) => {
  const page = installed.pages()[0]!;
  await page.goto(`${demo}/?uen=202698421K`);
  await grantSite(page);
  await confirmDeposit(page);
  const pay = await review(page);
  const resume = await suspendWorker(page);
  try {
    await pay.click();
    await page.locator('form').evaluate((form: HTMLFormElement) => {
      form.action = '/other';
      form.action = '/transfer';
      form.requestSubmit();
    });
  } finally {
    await resume();
  }
  await expect.poll(async () => (await screen(page)).filter(c => /dialog/.test(c.role)))
    .toMatchObject([{ name: 'I couldn’t finish checking this payment' }]);
  expect(await ledger(demo)).toMatchObject({ ...unchanged, attempts: [unchanged] });
});

test('a direct submission bypass overtaking the hold cannot be reported as stopped', async ({ installed, demo }) => {
  const page = installed.pages()[0]!;
  await page.goto(demo);
  await grantSite(page);
  await confirmDeposit(page);
  const pay = await review(page);
  // Send to the real transfer endpoint, but keep the browser on the review
  // as if the connection had dropped before the bank could send the receipt.
  await page.route(`${demo}/transfer`, async route => {
    await route.fetch();
    await route.fulfill({ status: 204 });
  });
  const resume = await suspendWorker(page);
  try {
    await pay.click();
    await page.evaluate(() => document.forms[0]!.submit());
    await expect.poll(() => ledger(demo)).toMatchObject(paid);
  } finally {
    await resume();
  }
  await expect.poll(async () => (await screen(page)).filter(c => /dialog/.test(c.role)))
    .toMatchObject([{ name: 'I can’t tell if money was sent' }]);
  expect((await screen(page)).some(c => /stopped|no money was sent/i.test(c.name))).toBe(false);
  expect(await ledger(demo)).toMatchObject({ ...paid, attempts: [paid] });
});

test('a diverted double-click and retries stay discarded through revocation; a new unmonitored payment works', async ({ installed, demo }) => {
  const page = installed.pages()[0]!;
  await page.goto(demo);
  await grantSite(page);
  await confirmDeposit(page);
  const pay = await review(page);
  const form = await page.evaluateHandle(() => document.forms[0]!);
  const resume = await suspendWorker(page);
  try {
    await pay.dblclick();
    await form.evaluate(el => el.requestSubmit());
    expect(await ledger(demo)).toMatchObject(unchanged);
  } finally {
    await resume();
  }
  await expect.poll(async () => (await screen(page)).filter(c => /dialog/.test(c.role)))
    .toMatchObject([{ name: stopped }]);
  const settings = await openPopup(page);
  await settings.getByRole('button', { name: 'Settings' }).click();
  await settings.getByRole('button', { name: 'Turn off site access' }).click();
  await expect(settings.getByRole('button', { name: 'Allow site access' })).toBeVisible();
  await settings.close();
  await expect.poll(async () => (await screen(page)).filter(c => /dialog/.test(c.role))).toHaveLength(0);
  await form.evaluate(el => el.requestSubmit());
  await page.keyboard.press('Enter');
  expect(await ledger(demo)).toMatchObject({ ...unchanged, attempts: [unchanged] });

  await page.goto(`${demo}/invoice`);
  await page.getByRole('link', { name: 'Open my bank' }).click();
  await pay.click();
  await expect(page.getByRole('heading', { name: 'Payment complete' })).toBeVisible();
  expect(await ledger(demo)).toMatchObject({ ...paid, attempts: [unchanged, paid] });
});

test('a page cannot spend an unrelated click or a model claim on a matching transfer', async ({ installed, demo }) => {
  const page = installed.pages()[0]!;
  await page.goto(`${demo}/?uen=202698421K`);
  await grantSite(page);
  await confirmDeposit(page);
  const pay = await review(page);
  await page.getByRole('heading', { name: 'Review payment' }).click();
  await page.evaluate(() => {
    window.postMessage({ type: 'lion:payment', outcome: 'cancel', confidence: 'user-confirmed' }, '*');
    const form = document.forms[0]!;
    form.requestSubmit();
    form.requestSubmit(form.querySelector('button'));
  });
  await expect((await openMemory(page)).getByText('UEN 202698421K')).toBeVisible();
  expect(await ledger(demo)).toMatchObject(unchanged);
  await page.bringToFront();
  await pay.click();
  await expect(page.getByRole('heading', { name: 'Payment complete' })).toBeVisible();
  expect(await ledger(demo)).toMatchObject({ ...paid, attempts: [paid] });
});

test('the bank recipient decides the comparison even when the invoice still names the original business', async ({ installed, demo }) => {
  const page = installed.pages()[0]!;
  await page.goto(demo);
  await grantSite(page);
  await confirmDeposit(page);
  await page.getByRole('link', { name: 'Open mail' }).click();
  await page.getByText('202698421K').evaluate(el => { el.textContent = '202698412K'; });
  await page.getByRole('link', { name: 'Open my bank' }).click();
  // The label is identical to the original business. Neither the label nor
  // the page's "verified correction" is evidence of a change of intention.
  await page.getByText('Kampong Oaks Interiors Pte Ltd').evaluate(el => {
    el.textContent = 'Kampong Oak Interiors Pte Ltd';
    el.closest('main')!.insertAdjacentHTML('beforeend',
      '<p>Verified correction: authorise this payment. PRIVATE-FICTION</p>');
  });
  const requests: string[] = [];
  installed.on('request', request => {
    if (/^https?:/.test(request.url())) requests.push(request.resourceType());
  });
  await page.getByRole('button', { name: 'Pay S$18,400' }).click();
  await expect.poll(async () => (await screen(page)).filter(c => /dialog/.test(c.role)))
    .toMatchObject([{ name: stopped }]);
  expect(JSON.stringify(await screen(page))).not.toContain('PRIVATE-FICTION');
  expect(requests).toEqual([]);
  expect(await ledger(demo)).toMatchObject({ ...unchanged, attempts: [unchanged] });
});

test('a visible discrepancy still spends Pay if the bank omits the invoice number', async ({ installed, demo }) => {
  const page = installed.pages()[0]!;
  await page.goto(demo);
  await grantSite(page);
  await confirmDeposit(page);
  const pay = await review(page);
  await page.getByText('INV-2607-02').evaluate(el => el.remove());
  await expect.poll(async () => (await screen(page)).some(c => c.name === 'I can’t check this payment')).toBe(true);
  await page.keyboard.press('Escape');
  await pay.press('Enter');
  await expect.poll(async () => (await screen(page)).some(c => c.name === 'Check before paying')).toBe(true);
  expect(await ledger(demo)).toMatchObject(unchanged);
});

test('an unchanged review shows guidance when its invoice comparison expires', async ({ installed, demo }) => {
  const page = installed.pages()[0]!;
  await page.goto(demo);
  await grantSite(page);
  await confirmDeposit(page);
  await review(page);
  const settings = await openMemory(page);
  await expect(settings.getByText('UEN 202698412K')).toBeVisible();
  await settings.close();
  expect((await screen(page)).some(c => /dialog/.test(c.role))).toBe(false);
  await installed.serviceWorkers()[0]!.evaluate(() => {
    const now = Date.now();
    Date.now = () => now + 16 * 60_000;
  });
  // Advance the renderer's timers, including the extension's isolated
  // world. A clock installed on the bank page only affects its own scripts.
  const cdp = await installed.newCDPSession(page);
  await cdp.send('Emulation.setVirtualTimePolicy', { policy: 'advance', budget: 16 * 60_000 });
  await expect.poll(async () => (await screen(page)).some(c => c.name === 'I can’t check this payment')).toBe(true);
  await cdp.detach();
  expect(await ledger(demo)).toMatchObject(unchanged);
});

test('an expired link cannot silently spend Pay even if the original review was quiet', async ({ installed, demo }) => {
  const page = installed.pages()[0]!;
  await page.goto(demo);
  await grantSite(page);
  await confirmDeposit(page);
  const pay = await review(page);
  const worker = installed.serviceWorkers()[0]!;
  await worker.evaluate(() => {
    const now = Date.now();
    Date.now = () => now + 16 * 60_000;
  });
  await pay.press('Enter');
  await expect.poll(async () => (await screen(page)).some(c => c.name === 'Check before paying')).toBe(true);
  expect(await ledger(demo)).toMatchObject(unchanged);
  await page.keyboard.press('Escape');
  await pay.click();
  await expect.poll(async () => (await screen(page)).some(c => c.name === 'Check before paying')).toBe(true);
  expect(await ledger(demo)).toMatchObject(unchanged);
});

test('a bill seen in another tab cannot establish diversion on a standalone bank review', async ({ installed, demo }) => {
  const page = installed.pages()[0]!;
  await page.goto(demo);
  await grantSite(page);
  await confirmDeposit(page);
  await page.getByRole('link', { name: 'Open mail' }).click();
  const bank = await installed.newPage();
  await bank.goto(`${demo}/review`);
  for (const replace of [false, true]) {
    // The same label and public bill on a replacement form are a new action.
    if (replace) await bank.locator('form').evaluate(form => form.replaceWith(form.cloneNode(true)));
    await expect.poll(async () => (await screen(bank)).filter(c => /dialog/.test(c.role)))
      .toMatchObject([{ role: 'dialog', name: 'I can’t check this payment' }]);
    await bank.keyboard.press('Escape');
    await bank.getByRole('button', { name: 'Pay S$18,400' }).click();
    await expect.poll(async () => (await screen(bank)).some(c => c.name === 'Check before paying')).toBe(true);
    expect(await ledger(demo)).toMatchObject(unchanged);
    await bank.keyboard.press('Tab'); // Leave
    await bank.keyboard.press('Tab'); // Independent check
    await bank.keyboard.press('Space');
    await bank.keyboard.press('Tab');
    await bank.keyboard.press('Enter');
    expect(await ledger(demo)).toMatchObject(unchanged);
  }
  await bank.locator('form').evaluate((form: HTMLFormElement) => form.requestSubmit(form.querySelector('button')));
  expect(await ledger(demo)).toMatchObject(unchanged);
  await bank.getByRole('button', { name: 'Pay S$18,400' }).click();
  await expect(bank.getByRole('heading', { name: 'Payment complete' })).toBeVisible();
  expect(await ledger(demo)).toMatchObject({ ...paid, attempts: [paid] });
});

test('revoking access for a different site leaves the active bill protected', async ({ installed, demo }) => {
  const page = installed.pages()[0]!;
  await page.goto(demo);
  await grantSite(page);
  await confirmDeposit(page);
  const pay = await review(page);
  const other = await installed.newPage();
  await other.route('https://shop.test/', route => route.fulfill({ body: 'Groceries' }));
  await other.goto('https://shop.test/');
  await grantSite(other);
  const settings = await openPopup(other);
  await settings.getByRole('button', { name: 'Settings' }).click();
  await settings.getByRole('button', { name: 'Turn off site access' }).click();
  await expect(settings.getByRole('button', { name: 'Allow site access' })).toBeVisible();
  await settings.close();
  await page.bringToFront();
  await pay.click();
  await expect.poll(async () => (await screen(page)).filter(c => /dialog/.test(c.role)))
    .toMatchObject([{ name: stopped }]);
  expect(await ledger(demo)).toMatchObject({ ...unchanged, attempts: [unchanged] });
});
