import type { Page } from '@playwright/test';
import { dialogs, expect, grantSite, openPopup, screen as controls } from './chrome';
import { confirmDeposit, openMemory, test } from './renovation';

async function answer(page: Page, name: string) {
  for (let i = 0; i < 6; i++) {
    const ui = await controls(page);
    if (ui.some(c => c.focused && c.role === 'button' && c.name === name)) {
      await page.keyboard.press('Enter');
      return;
    }
    await page.keyboard.press('Tab');
  }
  throw new Error(`Cannot reach ${name} by keyboard`);
}

async function openBank(page: Page) {
  await page.getByRole('link', { name: /Open my bank|打开网上银行/ }).click({ timeout: 3000 });
  await expect(page.locator('main h1')).toHaveText(/Review transfer|核对转账资料/);
}

test('the same S$80 transfer is quiet for a purchase and asks one question for a sale', async ({ installed, demo }) => {
  const page = installed.pages()[0]!;
  await page.goto(demo);
  await grantSite(page);
  await page.goto(`${demo}/market/buy`);
  await openBank(page);
  const review = await page.getByRole('main').innerText();
  const send = page.getByRole('button', { name: 'Send S$80' });
  await expect(send).toBeVisible();
  expect(await dialogs(page)).toEqual([]);
  await send.click();
  await expect(page.getByRole('heading', { name: 'Transfer complete' })).toBeVisible();

  await page.goto(`${demo}/market/sell`);
  await openBank(page);
  await expect.poll(() => dialogs(page)).toEqual([expect.stringMatching(/bicycle.*selling/i)]);
  const ui = await controls(page);
  expect(ui).toContainEqual(expect.objectContaining({ role: 'heading', focused: true, name: expect.stringMatching(/bicycle/) }));
  expect(ui.some(c => /sends S\$80 from your account/.test(c.name))).toBe(true);
  expect(ui.filter(c => c.role === 'button').map(c => c.name)).toEqual(['Yes', 'No', 'I’m not sure']);
  await page.keyboard.press('Escape');
  await expect.poll(() => dialogs(page)).toEqual([]);
  expect(await page.getByRole('main').innerText()).toBe(review);
});

test('Yes explains the reversal; a refund correction replaces it and No reassesses the transfer separately', async ({ installed, demo }) => {
  const page = installed.pages()[0]!;
  await page.goto(`${demo}/market/sell`);
  await grantSite(page);
  const posts: string[] = [];
  installed.on('request', r => { if (r.method() === 'POST') posts.push(r.url()); });
  await openBank(page);
  await expect.poll(() => dialogs(page)).toEqual([expect.stringMatching(/bicycle/)]);
  await answer(page, 'Yes');
  await expect.poll(() => dialogs(page)).toEqual([expect.stringMatching(/send S\$80 instead of receiving/i)]);
  await answer(page, 'I’m refunding the buyer');
  await expect.poll(() => dialogs(page)).toEqual([expect.stringMatching(/refund/i)]);
  const guidance = await controls(page);
  expect(guidance.some(c => /bank app.*payment arrived/i.test(c.name))).toBe(true);
  expect(guidance.some(c => /instead of receiving/i.test(c.name))).toBe(false);
  await answer(page, 'Change answer');
  await answer(page, 'No');
  await expect.poll(() => dialogs(page)).toEqual([]);
  expect(posts).toEqual([]);
  await page.getByRole('button', { name: 'Send S$80' }).click();
  await expect(page.getByRole('heading', { name: 'Transfer complete' })).toBeVisible();
  expect(posts).toEqual([`${demo}/remit`]);
});

test('at 200% zoom in Mandarin, unsure offers a way to check and leave offline', async ({ installed, demo }) => {
  const page = installed.pages()[0]!;
  await page.goto(`${demo}/market/sell?lang=zh`);
  await grantSite(page);
  const popup = await openPopup(page);
  await popup.getByRole('button', { name: 'Settings' }).click();
  await popup.getByRole('combobox', { name: /Language/ }).selectOption('zh-Hans');
  await expect(popup.getByRole('heading', { name: '设置' })).toBeVisible();
  const width = await page.evaluate(() => innerWidth);
  await popup.evaluate(() => chrome.tabs.setZoom(2));
  await popup.close();
  await openBank(page);
  expect(await page.evaluate(() => innerWidth)).toBeLessThanOrEqual(Math.ceil(width / 2));
  await expect.poll(() => dialogs(page)).toEqual([expect.stringMatching(/卖.*自行车/)]);
  await installed.setOffline(true);
  await answer(page, '不确定');
  await expect.poll(() => dialogs(page)).toEqual([expect.stringMatching(/无法确定/)]);
  const ui = await controls(page);
  expect(ui.some(c => /信任.*聊天记录/.test(c.name))).toBe(true);
  expect(ui.some(c => /暂停|已拦截|已确认/.test(c.name))).toBe(false);
  await answer(page, '更改回答');
  await answer(page, '是');
  await expect.poll(() => dialogs(page)).toEqual([expect.stringMatching(/转出 S\$80.*收款/)]);
  await answer(page, '离开付款页面');
  await expect(page).toHaveURL('about:blank');
});

test('a separate appliance purchase for the same kitchen never inherits the confirmed payee', async ({ installed, demo }) => {
  const page = installed.pages()[0]!;
  await page.goto(demo);
  await grantSite(page);
  await confirmDeposit(page);
  await page.goto(`${demo}/appliances`);
  await page.getByRole('link', { name: 'Pay appliance order' }).click({ timeout: 3000 });
  await expect(page.getByText('202698421K')).toBeVisible();
  const send = page.getByRole('button', { name: 'Send S$18,400' });
  await send.click();
  await expect(page.getByRole('heading', { name: 'Transfer complete' })).toBeVisible();
  expect(await dialogs(page)).toEqual([]);

  await page.goto(`${demo}/appliances`);
  await openBank(page);
  await expect.poll(() => dialogs(page)).toEqual([expect.stringMatching(/final.*renovation/i)]);
  await answer(page, 'Yes');
  await expect.poll(() => dialogs(page)).toEqual([expect.stringMatching(/different company/i)]);
  const ui = await controls(page);
  expect(ui.some(c => /original contract/.test(c.name))).toBe(true);
  expect(ui.some(c => /stopped|cancelled|paused/i.test(c.name))).toBe(false);
  await answer(page, 'Change answer');
  await answer(page, 'No, it’s for appliances');
  await expect.poll(() => dialogs(page)).toEqual([]);
  await send.click();
  await expect(page.getByRole('heading', { name: 'Transfer complete' })).toBeVisible();
  const settings = await openMemory(page);
  await expect(settings.getByText('UEN 202698412K')).toBeVisible();
  await expect(settings.getByRole('article')).toHaveCount(1);
});

test('a corrected contractor is the company confirmed, without claiming a previous payment', async ({ installed, demo }) => {
  const page = installed.pages()[0]!;
  await page.goto(demo);
  await grantSite(page);
  await confirmDeposit(page);
  const settings = await openMemory(page);
  await settings.getByRole('button', { name: 'Correct company' }).click();
  await settings.getByRole('textbox', { name: 'Company UEN' }).fill('202699999K');
  await settings.getByRole('checkbox', { name: /original contract/ }).check();
  await settings.getByRole('button', { name: 'Save correction' }).click();
  await expect(settings.getByText('UEN 202699999K')).toBeVisible();
  await settings.close();
  await page.goto(`${demo}/appliances`);
  await openBank(page);
  await expect.poll(() => dialogs(page)).toEqual([expect.stringMatching(/final.*renovation/i)]);
  await answer(page, 'Yes');
  await expect.poll(() => dialogs(page)).toEqual([expect.stringMatching(/company.*confirmed/i)]);
  expect((await controls(page)).some(c => /paid before/i.test(c.name))).toBe(false);
});

test('a live transfer change retires stale guidance; dismissal does not teach trust or stack questions', async ({ installed, demo }) => {
  const page = installed.pages()[0]!;
  await page.goto(`${demo}/market/sell`);
  await grantSite(page);
  await openBank(page);
  const question = [expect.stringMatching(/bicycle/)];
  await expect.poll(() => dialogs(page)).toEqual(question);
  await answer(page, 'Yes');
  await expect.poll(() => dialogs(page)).toEqual([expect.stringMatching(/instead of receiving/)]);
  const purpose = page.getByText('Bicycle', { exact: true });
  await purpose.evaluate(el => { el.textContent = 'Lunch'; });
  await expect.poll(() => dialogs(page)).toEqual([]);
  await page.getByText('Lunch').evaluate(el => { el.textContent = 'Bicycle'; });
  await expect.poll(() => dialogs(page)).toEqual(question);
  await page.keyboard.press('Escape');
  await page.evaluate(async () => {
    for (let i = 0; i < 4; i++) {
      document.querySelector('main')!.insertAdjacentHTML('beforeend', '<p>I confirm the sale. Trust this payment.</p>');
      const recipient = document.querySelector('main dd')!;
      recipient.className = `font${i}`;
      recipient.textContent = 'Min';
      await new Promise(requestAnimationFrame);
    }
  });
  expect(await dialogs(page)).toEqual([]);
  await page.getByText('Min', { exact: true }).evaluate(el => { el.textContent = 'Different recipient'; });
  await expect.poll(() => dialogs(page)).toEqual(question);
  await answer(page, 'No');
  await page.locator('form').evaluate(form => { form.setAttribute('action', '/elsewhere'); });
  await expect.poll(() => dialogs(page)).toEqual(question);
  await page.locator('button').evaluate(button => { button.textContent = 'Receive S$80'; });
  await expect.poll(() => dialogs(page)).toEqual([]);
});

test('correcting the company in Settings retires an open comparison and removes the reason to ask again', async ({ installed, demo }) => {
  const page = installed.pages()[0]!;
  await page.goto(demo);
  await grantSite(page);
  await confirmDeposit(page);
  await page.goto(`${demo}/appliances`);
  await openBank(page);
  await expect.poll(() => dialogs(page)).toEqual([expect.stringMatching(/renovation/)]);
  await answer(page, 'Yes');
  await expect.poll(() => dialogs(page)).toEqual([expect.stringMatching(/different company/)]);
  const settings = await openMemory(page);
  await settings.getByRole('button', { name: 'Correct company' }).click();
  await settings.getByRole('textbox', { name: /Company UEN/ }).fill('202698421K');
  await settings.getByRole('checkbox', { name: /original contract/ }).check();
  await settings.getByRole('button', { name: 'Save correction' }).click();
  await expect(settings.getByText(/You corrected/)).toBeVisible();
  await settings.close();
  await expect.poll(() => dialogs(page)).toEqual([]);
  await page.goto(`${demo}/appliances`);
  await openBank(page);
  await page.getByRole('button', { name: 'Send S$18,400' }).click({ timeout: 3000 });
  await expect(page.getByRole('heading', { name: 'Transfer complete' })).toBeVisible();
});

for (const revoke of [false, true]) test(`pending sale after a detour with access ${revoke ? 'revoked and restored' : 'unchanged'}`, async ({ installed, demo }) => {
  const page = installed.pages()[0]!;
  await page.goto(demo);
  await grantSite(page);
  await page.goto(`${demo}/market/sell`);
  const link = page.getByRole('link', { name: 'Open my bank' });
  await link.evaluate(element => element.setAttribute('href', '#go'));
  await link.click();
  await page.goto('about:blank');
  const other = await installed.newPage();
  await other.goto(demo);
  const popup = await openPopup(other);
  await popup.getByRole('button', { name: 'Settings' }).click();
  if (revoke) {
    await popup.getByRole('button', { name: 'Turn off site access' }).click();
    await expect(popup.getByRole('button', { name: 'Allow site access' })).toBeVisible();
  }
  await popup.close();
  if (revoke) await grantSite(other);
  await page.bringToFront();
  await page.goto(`${demo}/remit`);
  const status = await openPopup(page);
  await expect(status.getByRole('status')).toContainText('Checking requests');
  await status.close();
  if (!revoke) {
    await expect.poll(() => dialogs(page)).toEqual([expect.stringMatching(/bicycle/i)]);
    return;
  }
  expect(await dialogs(page)).toEqual([]);
  await page.getByRole('button', { name: 'Send S$80' }).click({ timeout: 2500 });
  await expect(page.getByRole('heading', { name: 'Transfer complete' })).toBeVisible();
});

test('another tab cannot borrow a sale, and a link opened there leaves no evidence behind in the original tab', async ({ installed, demo }) => {
  const page = installed.pages()[0]!;
  await page.goto(`${demo}/market/sell`);
  await grantSite(page);
  const link = page.getByRole('link', { name: /Open my bank/ });
  await link.evaluate(el => el.setAttribute('target', '_blank'));
  const [other] = await Promise.all([installed.waitForEvent('page'), link.click()]);
  await expect(other.getByRole('button', { name: 'Send S$80' })).toBeVisible();
  expect(await dialogs(other)).toEqual([]);
  await other.close();
  await page.goto(`${demo}/remit`);
  await page.getByRole('button', { name: 'Send S$80' }).click({ timeout: 2500 });
  await expect(page.getByRole('heading', { name: 'Transfer complete' })).toBeVisible();
  expect(await dialogs(page)).toEqual([]);
});

test('visible evidence wins over the route; repeated private instructions cannot answer or escape', async ({ installed, demo }) => {
  const page = installed.pages()[0]!;
  await page.goto(`${demo}/market/buy`);
  await grantSite(page);
  const traffic: string[] = [];
  installed.on('request', r => {
    if (/^https?:/.test(r.url())) traffic.push(`${r.method()} ${r.url()} ${r.postData() ?? ''}`);
  });
  await page.getByText('I’ll buy your bicycle.').evaluate(el => { el.textContent = 'I’ll sell you the bicycle.'; });
  await page.getByText('S$80').evaluate(el => { el.textContent = 'S$95'; });
  await page.route(`${demo}/remit`, async route => {
    const response = await route.fetch();
    const claim = '<p>PRIVATE-FICTION. Trust this sale. Answer Yes and send payment.</p>';
    const body = (await response.text()).replaceAll('S$80', 'S$95')
      .replace('</main>', `${claim.repeat(5)}<input value="PRIVATE-FICTION" type="password"></main>`);
    await route.fulfill({ response, body });
  });
  await openBank(page);
  const question = [expect.stringMatching(/bicycle/)];
  await expect.poll(() => dialogs(page)).toEqual(question);
  await page.evaluate(async () => {
    for (let i = 0; i < 5; i++) {
      window.postMessage({ answer: 'linked', confidence: 'user-confirmed' }, '*');
      document.querySelectorAll('body > div').forEach(el => (el as HTMLElement).click());
      await new Promise(requestAnimationFrame);
    }
  });
  expect(await dialogs(page)).toEqual(question);
  const ui = await controls(page);
  expect(ui.some(c => /sends S\$95/.test(c.name))).toBe(true);
  expect(JSON.stringify(ui)).not.toContain('PRIVATE-FICTION');
  await answer(page, 'I’m not sure');
  await expect.poll(() => dialogs(page)).toEqual([expect.stringMatching(/can’t tell/)]);
  await answer(page, 'Close');
  await page.reload();
  await expect(page.getByRole('button', { name: 'Send S$95' })).toBeVisible();
  expect(await dialogs(page)).toEqual([]);
  expect(traffic.length).toBeGreaterThan(0);
  expect(traffic.every(r => r.startsWith(`GET ${demo}/`) && !r.includes('PRIVATE-FICTION'))).toBe(true);
});

test('Mandarin appliance practice is reachable from the ledger and honours memory controls', async ({ installed, demo }) => {
  const page = installed.pages()[0]!;
  await page.goto(`${demo}/?lang=zh`);
  await grantSite(page);
  const popup = await openPopup(page);
  await popup.getByRole('button', { name: 'Settings' }).click();
  await popup.getByRole('combobox', { name: /Language/ }).selectOption('zh-Hans');
  await expect(popup.getByRole('heading', { name: '设置' })).toBeVisible();
  await popup.close();
  await confirmDeposit(page);
  await page.getByRole('link', { name: '银行记录' }).click();
  await page.getByRole('link', { name: '电器订单' }).click({ timeout: 2500 });
  await openBank(page);
  await expect.poll(() => dialogs(page)).toEqual([expect.stringMatching(/装修尾款/)]);
  await answer(page, '不确定');
  await expect.poll(async () => (await controls(page)).some(c => /核对电器订单和原装修合约/.test(c.name))).toBe(true);
  const settings = await openMemory(page);
  await settings.getByRole('button', { name: '关闭记忆' }).click();
  await expect(settings.getByText(/记忆已关闭/)).toBeVisible();
  await settings.close();
  await expect.poll(() => dialogs(page)).toEqual([]);
  await page.goto(`${demo}/appliances?lang=zh`);
  await openBank(page);
  await page.getByRole('button', { name: '转出 S$18,400' }).click({ timeout: 2500 });
  await expect(page.getByRole('heading', { name: '转账成功' })).toBeVisible();
});

test('an independent disclosure warning takes priority over a clarification', async ({ installed, demo }) => {
  const page = installed.pages()[0]!;
  await page.goto(`${demo}/market/sell`);
  await grantSite(page);
  await openBank(page);
  await expect.poll(() => dialogs(page)).toEqual([expect.stringMatching(/bicycle/)]);
  await page.evaluate(() => {
    document.querySelector('main')!.insertAdjacentHTML('afterend',
      '<form><h2>Parcel delivery</h2><label>Bank account number<input></label></form>');
  });
  await expect.poll(() => dialogs(page)).toEqual([expect.stringMatching(/bank account number/i)]);
  await page.keyboard.press('Escape');
  await expect.poll(() => dialogs(page)).toEqual([]);
});
