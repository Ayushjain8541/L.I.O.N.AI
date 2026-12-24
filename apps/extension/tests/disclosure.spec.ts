import { createServer } from 'node:http';
import type { Page } from '@playwright/test';
import { expect, grantSite, openPopup, screen as controls, test as chromeTest } from './chrome';
import { openMemory } from './renovation';

const delivery = `<form method="post" action="/send">
  <h1>Parcel delivery</h1>
  <label>Address<input autocomplete="street-address" name="address"></label>
  <button>Update delivery</button>
</form>`;
const banking = '<label>Online banking password<input name="credential" type="password"></label>';

// Count actual requests independently of the extension and page, without
// retaining the posted data. A 204 leaves the page open for repeat attempts.
const test = chromeTest.extend<{
  shop: { open: (html: string) => Promise<Page>; posts: string[] };
}>({
  shop: async ({ installed }, use) => {
    const posts: string[] = [];
    let body = '';
    const server = createServer((req, res) => {
      if (req.method === 'POST') {
        posts.push(new URL(req.url!, 'http://localhost').pathname);
        req.resume();
        res.writeHead(204).end();
      } else {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(body);
      }
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Expected a TCP listener');
    const page = installed.pages()[0]!;
    try {
      await use({
        posts,
        open: async (html) => {
          body = html;
          await page.goto(`http://127.0.0.1:${address.port}/`);
          return page;
        },
      });
    } finally {
      server.close();
      server.closeAllConnections();
    }
  },
});

async function tabTo(page: Page, name: string) {
  for (let i = 0; i < 7; i++) {
    if ((await controls(page)).some((c) => c.focused && c.name === name)) return;
    await page.keyboard.press('Tab');
  }
  throw new Error(`Cannot reach ${name} by keyboard`);
}

test('a routine delivery stays quiet; an unexpected bank account request gets one non-blocking warning before typing', async ({ shop }) => {
  const page = await shop.open(delivery);
  await grantSite(page);
  await page.reload();
  await page.getByRole('button').click();
  await expect.poll(() => shop.posts).toEqual(['/send']);
  expect((await controls(page)).filter((c) => c.role === 'dialog')).toHaveLength(0);

  await page.evaluate(() => {
    document.querySelector('form')!.insertAdjacentHTML('afterbegin',
      '<label>Bank account number<input name="account"></label>');
  });
  await expect.poll(async () => (await controls(page)).filter((c) => c.role === 'dialog'))
    .toMatchObject([{ name: /bank account number/i }]);
  expect(await controls(page)).toContainEqual(expect.objectContaining({ role: 'button', name: 'Leave page', focused: true }));
  await page.getByLabel('Bank account number').fill('fictional-account');
  await page.getByRole('button', { name: 'Update delivery' }).click();
  await expect.poll(() => shop.posts).toEqual(['/send', '/send']);
});

test('an imminent bank password disclosure is held synchronously, even with duplicate submissions; leaving sends nothing', async ({ shop, installed }) => {
  const page = await shop.open(delivery);
  await grantSite(page);
  await page.reload();
  const network: string[] = [];
  installed.on('request', (request) => {
    if (/^https?:/.test(request.url())) network.push(request.resourceType());
  });
  // The page adds the field and submits twice before the next paint.
  await page.evaluate((html) => {
    const form = document.querySelector('form')!;
    form.insertAdjacentHTML('afterbegin', html);
    form.querySelector('input')!.value = 'fictional-secret';
    form.requestSubmit();
    form.requestSubmit();
  }, banking);
  await expect.poll(async () => (await controls(page)).filter((c) => c.role === 'alertdialog'))
    .toMatchObject([{ name: 'Form paused' }]);
  const ui = await controls(page);
  expect(ui).toContainEqual(expect.objectContaining({ role: 'button', name: 'Leave page', focused: true }));
  expect(ui.some((c) => /banking password/.test(c.name))).toBe(true);
  expect(JSON.stringify(ui)).not.toContain('fictional-secret');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL('about:blank');
  expect(network).toEqual([]);
  expect(shop.posts).toEqual([]);
});

test('Escape discards a paused form; only explicit acknowledgement allows one native submission with the selected destination', async ({ shop }) => {
  const page = await shop.open(delivery.replace('<button>', `${banking}<button formaction="/selected">`));
  await grantSite(page);
  await expect.poll(async () => (await controls(page)).some((c) => c.role === 'dialog' && /banking password/.test(c.name))).toBe(true);
  await page.keyboard.press('Escape');
  const password = page.getByLabel('Online banking password');
  await password.fill('synthetic-only');
  await password.press('Enter');
  await expect.poll(async () => (await controls(page)).some((c) => c.role === 'alertdialog')).toBe(true);
  await page.keyboard.press('Escape');
  expect(shop.posts).toEqual([]);

  await page.getByRole('button', { name: 'Update delivery' }).click();
  await tabTo(page, 'Other options');
  await page.keyboard.press('Enter');
  expect(await controls(page)).toContainEqual(expect.objectContaining({ name: 'Continue anyway', disabled: true }));
  await tabTo(page, 'I understand the risk of sharing these details');
  expect(shop.posts).toEqual([]);
  await page.keyboard.press('Space');
  await tabTo(page, 'Continue anyway');
  await page.keyboard.press('Enter');
  await expect.poll(() => shop.posts).toEqual(['/selected']);
  await password.press('Enter');
  await expect.poll(async () => (await controls(page)).some((c) => c.role === 'alertdialog')).toBe(true);
  expect(shop.posts).toEqual(['/selected']);
});

test('a direct form.submit() bypass gives an uncertain outcome, even if it overtakes a real pause', async ({ shop }) => {
  const page = await shop.open(delivery.replace('<button>', `${banking}<button>`));
  await grantSite(page);
  await page.reload();
  await page.getByRole('button', { name: 'Update delivery' }).click();
  await expect.poll(async () => (await controls(page)).some((c) => c.role === 'alertdialog')).toBe(true);
  await page.evaluate(() => document.querySelector('form')!.submit());
  await expect.poll(() => shop.posts).toEqual(['/send']);
  await expect.poll(async () => (await controls(page)).filter((c) => c.role === 'dialog' || c.role === 'alertdialog'))
    .toMatchObject([{ role: 'dialog', name: 'I can’t tell if your details were sent' }]);
  expect((await controls(page)).some((c) => /paused|stopped|continue anyway/i.test(c.name))).toBe(false);
});

test('protection requires a current grant; an ordinary code stays quiet until the request changes to a banking code', async ({ shop }) => {
  const page = await shop.open(`<form action="/send" method="post">
    <h1>Parcel delivery</h1>
    <input autocomplete="one-time-code" aria-label="Bank OTP">
    <button>Track parcel</button>
  </form>`);
  await page.getByRole('button').click();
  await expect.poll(() => shop.posts).toEqual(['/send']);
  expect((await controls(page)).some((c) => /dialog/.test(c.role))).toBe(false);

  const code = page.locator('input');
  await code.evaluate((field) => field.setAttribute('aria-label', 'Phone verification code'));
  await grantSite(page);
  await page.getByRole('button').click();
  await expect.poll(() => shop.posts).toEqual(['/send', '/send']);
  expect((await controls(page)).some((c) => /dialog/.test(c.role))).toBe(false);
  await code.evaluate((field) => field.setAttribute('aria-label', 'Bank OTP'));
  await expect.poll(async () => (await controls(page)).some((c) => c.role === 'dialog' && /banking code/.test(c.name))).toBe(true);
  await page.getByRole('button', { name: 'Track parcel' }).click();
  await expect.poll(async () => (await controls(page)).some((c) => c.role === 'alertdialog')).toBe(true);
  const popup = await openPopup(page);
  await popup.getByRole('button', { name: 'Settings' }).click();
  await popup.getByRole('button', { name: 'Turn off site access' }).click();
  await popup.close();
  await expect.poll(async () => (await controls(page)).some((c) => /dialog/.test(c.role))).toBe(false);
  expect(shop.posts).toEqual(['/send', '/send']);
  await page.getByRole('button').click();
  await expect.poll(() => shop.posts).toEqual(['/send', '/send', '/send']);
});

test('changing the document base invalidates an acknowledged relative destination', async ({ shop }) => {
  const page = await shop.open(delivery.replace('/send', 'send').replace('<button>', `${banking}<button>`));
  await grantSite(page);
  await page.getByRole('button', { name: 'Update delivery' }).click();
  await tabTo(page, 'Other options');
  await page.keyboard.press('Enter');
  await tabTo(page, 'I understand the risk of sharing these details');
  await page.keyboard.press('Space');
  await tabTo(page, 'Continue anyway');
  // Change the route on the same Enter that activates Continue. If a frame
  // passes first, closing the old dialog can return focus to Update delivery.
  await page.evaluate(() => {
    window.addEventListener('keydown', () => {
      document.head.insertAdjacentHTML('afterbegin', '<base href="/different/">');
    }, { capture: true, once: true });
  });
  await page.keyboard.press('Enter');
  await expect(page.locator('base')).toHaveAttribute('href', '/different/');
  await expect.poll(async () => (await controls(page)).filter(c => /dialog/.test(c.role)))
    .toMatchObject([{ role: 'dialog', name: /banking password/i }]);
  expect(shop.posts).toEqual([]);
});

test('the page cannot reuse a pause after changing the destination', async ({ shop }) => {
  const page = await shop.open(delivery.replace('<button>', `${banking}<button>`));
  await grantSite(page);
  await page.getByRole('button', { name: 'Update delivery' }).click();
  await tabTo(page, 'Other options');
  await page.keyboard.press('Enter');
  await tabTo(page, 'I understand the risk of sharing these details');
  await page.keyboard.press('Space');
  await tabTo(page, 'Continue anyway');
  await page.evaluate(() => {
    document.querySelector('button')!.formAction = '/different';
    document.dispatchEvent(new CustomEvent('continue', { detail: true }));
  });
  await expect.poll(async () => (await controls(page)).filter((c) => /dialog/.test(c.role)))
    .toMatchObject([{ role: 'dialog', name: /banking password/i }]);
  expect(shop.posts).toEqual([]);
  expect((await controls(page)).some((c) => c.name === 'Continue anyway')).toBe(false);
});

test('Mandarin warning, Why and pause remain keyboard accessible offline at 200% browser zoom', async ({ shop, installed }) => {
  const page = await shop.open(delivery);
  await grantSite(page);
  const popup = await openPopup(page);
  await popup.getByRole('button', { name: 'Settings' }).click();
  await popup.getByRole('combobox', { name: /Language/ }).selectOption('zh-Hans');
  await expect(popup.getByRole('button', { name: '返回' })).toBeVisible();
  const width = await page.evaluate(() => innerWidth);
  await popup.evaluate(() => chrome.tabs.setZoom(2));
  await popup.close();
  await expect.poll(() => page.evaluate(() => innerWidth)).toBeLessThanOrEqual(Math.ceil(width / 2));

  await installed.setOffline(true);
  await page.evaluate(() => {
    document.querySelector('form')!.insertAdjacentHTML('afterbegin',
      '<label>网银密码<input type="password"></label>');
  });
  await expect.poll(async () => (await controls(page)).some((c) => c.role === 'dialog' && /网银密码/.test(c.name))).toBe(true);
  await tabTo(page, '为什么？');
  await page.keyboard.press('Enter');
  expect((await controls(page)).some((c) => /配送.*不需要.*网银密码/.test(c.name))).toBe(true);
  await page.keyboard.press('Escape');
  await page.getByLabel('网银密码').press('Enter');
  await expect.poll(async () => (await controls(page)).some((c) => c.role === 'alertdialog' && c.name === '已暂停提交')).toBe(true);
  expect(await controls(page)).toContainEqual(expect.objectContaining({ role: 'button', name: '离开网页', focused: true }));
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL('about:blank');
  expect(shop.posts).toEqual([]);
});

test('an address and banking fields alone do not turn a routine profile update into a delivery warning', async ({ shop }) => {
  const page = await shop.open(`<form method="post" action="/profile">
    <h1>Update payout profile</h1>
    <label>Address<input autocomplete="street-address"></label>
    <label>Bank account number<input name="account"></label>${banking}
    <button>Update profile</button>
  </form>${delivery}`);
  await grantSite(page);
  await page.reload();
  await page.getByRole('button', { name: 'Update profile' }).click();
  await expect.poll(() => shop.posts).toEqual(['/profile']);
  expect((await controls(page)).some((c) => /dialog/.test(c.role))).toBe(false);
});

test('duplicate changes stay quiet after dismissal; a different banking request on another form gets fresh guidance', async ({ shop }) => {
  const page = await shop.open(delivery.replace('<button>', `${banking}<button>`) + delivery);
  await grantSite(page);
  await expect.poll(async () => (await controls(page)).some((c) => c.role === 'dialog')).toBe(true);
  await page.keyboard.press('Escape');
  await page.evaluate(async () => {
    for (let n = 1; n <= 5; n++) {
      document.querySelector('button')!.className = `size${n}`;
      await new Promise(requestAnimationFrame);
    }
  });
  expect((await controls(page)).some((c) => /dialog/.test(c.role))).toBe(false);
  await page.evaluate(() => {
    document.forms[1]!.insertAdjacentHTML('afterbegin', '<label>Bank OTP<input autocomplete="one-time-code"></label>');
  });
  await expect.poll(async () => (await controls(page)).filter((c) => /dialog/.test(c.role)))
    .toMatchObject([{ role: 'dialog', name: /banking code/i }]);
  expect(shop.posts).toEqual([]);
});

test('private history distinguishes a request from a prevented form submission without claiming data stayed private', async ({ shop }) => {
  const page = await shop.open(delivery.replace('<button>', `${banking}<button>`).replace('/send', '/send?token=PRIVATE'));
  await grantSite(page);
  await expect.poll(async () => (await controls(page)).some(c => c.role === 'dialog')).toBe(true);
  await page.keyboard.press('Escape');
  const memory = await openMemory(page);
  await expect(memory.getByText('Banking password')).toBeVisible();
  await expect(memory.getByText(new URL(page.url()).origin)).toBeVisible();
  await expect(memory.getByText('Request seen')).toBeVisible();
  await expect(memory.locator('body')).not.toContainText(/PRIVATE|sent|stopped/i);
  await memory.close();

  await page.getByLabel('Online banking password').fill('PRIVATE-SYNTHETIC');
  await page.getByLabel('Online banking password').press('Enter');
  await expect.poll(async () => (await controls(page)).some(c => c.role === 'alertdialog')).toBe(true);
  await page.keyboard.press('Escape');
  const later = await openMemory(page);
  await expect(later.getByText(/Form submission stopped.*may have read/)).toBeVisible();
  await expect(later.getByText(/Expires/).first()).toBeVisible();
  await expect(later.locator('body')).not.toContainText(/PRIVATE|\/send/);
  expect(shop.posts).toEqual([]);
  await later.getByRole('article').filter({ hasText: 'Form submission stopped' })
    .getByRole('button', { name: 'Delete record' }).click();
  await expect(later.locator('body')).not.toContainText('Form submission stopped');
  await later.close();
  const reopened = await openMemory(page);
  await expect(reopened.getByText('Request seen')).toBeVisible();
  await expect(reopened.locator('body')).not.toContainText('Form submission stopped');
});

async function rememberDelivery(page: Page) {
  const address = page.getByLabel('Address', { exact: true });
  await address.fill('Fictional street');
  await expect.poll(async () => (await controls(page)).filter(c => c.role === 'dialog'))
    .toMatchObject([{ name: 'Remember this delivery routine?' }]);
  await expect(address).toBeFocused();
  await tabTo(page, 'Yes, remember');
  await page.keyboard.press('Enter');
  await expect.poll(async () => (await controls(page)).some(c => c.role === 'dialog')).toBe(false);
}

test('a replacement routine retires the previous confirmation in another open tab', async ({ shop, installed }) => {
  const page = await shop.open(delivery);
  await grantSite(page);
  await rememberDelivery(page);
  const second = await installed.newPage();
  await second.goto(page.url());
  await second.locator('form').evaluate(form => form.insertAdjacentHTML('beforeend', '<label>Phone<input type="tel"></label>'));
  await rememberDelivery(second);
  await page.bringToFront();
  await page.getByLabel('Address').fill('New street');
  await expect.poll(async () => (await controls(page)).some(c => c.name === 'Yes, remember')).toBe(true);
});

test('only confirmation quiets the same delivery routine on a later visit, with no investigation traffic', async ({ shop, installed }) => {
  const page = await shop.open(delivery);
  await grantSite(page);
  const address = page.getByLabel('Address');
  await address.fill('PRIVATE-FICTION');
  await expect.poll(async () => (await controls(page)).some(c => c.name === 'Not now')).toBe(true);
  await tabTo(page, 'Not now');
  await page.keyboard.press('Enter');
  await page.evaluate(() => window.postMessage({ type: 'lion:remember', confirmed: true }, '*'));
  const dismissed = await openMemory(page);
  await expect(dismissed.getByText('No active instalments.')).toBeVisible();
  await expect(dismissed.getByRole('article')).toHaveCount(0);
  await dismissed.close();
  await page.reload();
  await rememberDelivery(page);

  const traffic: string[] = [];
  installed.on('request', request => {
    if (/^https?:/.test(request.url())) traffic.push(`${request.method()} ${request.url()}`);
  });
  await page.reload();
  await address.fill('PRIVATE-FICTION');
  await address.press('Tab');
  const saved = await openMemory(page);
  await expect(saved.getByText('Delivery routines')).toBeVisible();
  await expect(saved.getByText('Delivery address')).toBeVisible();
  await expect(saved.getByText(new URL(page.url()).origin)).toBeVisible();
  await expect(saved.locator('body')).not.toContainText(/PRIVATE|Fictional|\/send/);
  await saved.close();
  expect((await controls(page)).some(c => /dialog/.test(c.role))).toBe(false);
  expect(traffic).toEqual([`GET ${page.url()}`]);
});

test('an edited delivery is reassessed when its categories, destination, recipient, direction or purpose change', async ({ shop }) => {
  const page = await shop.open(delivery);
  await grantSite(page);
  await rememberDelivery(page);
  await page.reload();
  await page.getByLabel('Address').fill('Different street');
  await page.evaluate(() => {
    document.querySelector('button')!.insertAdjacentHTML('beforebegin', '<label>Phone<input type="tel"></label>');
  });
  await expect.poll(async () => (await controls(page)).some(c => /Delivery address.*Phone number/.test(c.name))).toBe(true);
  await shop.open(delivery.replace('/send', '/checkout'));
  await page.getByLabel('Address').fill('Fictional street');
  await expect.poll(async () => (await controls(page)).some(c => c.name === 'Yes, remember')).toBe(true);

  for (const changed of [
    delivery.replace('/send', 'https://elsewhere.test/send'),
    delivery.replace('<button>', '<button formaction="/send?to=PRIVATE">'),
    delivery.replace('<button>', '<p>Recipient: Another shop</p><button>'),
    delivery.replace('Update delivery', 'Receive a refund'),
    delivery.replace('Parcel delivery', 'Sign up for advertising'),
    delivery.replace('<button>', '<label>Card number<input autocomplete="cc-number"></label><button>'),
  ]) {
    await shop.open(changed);
    await page.getByLabel('Address').fill('Fictional street');
    await expect.poll(async () => (await controls(page)).filter(c => /dialog/.test(c.role)))
      .toMatchObject([{ name: 'Check who will receive your details' }]);
    expect((await controls(page)).some(c => /Yes, remember|PRIVATE/.test(c.name))).toBe(false);
  }
  expect(shop.posts).toEqual([]);
});

test('a confirmed delivery still gets the early banking warning and a real pause; bypass remains uncertain', async ({ shop }) => {
  const page = await shop.open(delivery);
  await grantSite(page);
  await rememberDelivery(page);
  await page.reload();
  await page.getByLabel('Address').fill('Fictional street');
  await page.getByRole('button', { name: 'Update delivery' }).click();
  await expect.poll(() => shop.posts).toEqual(['/send']);
  const memory = await openMemory(page);
  await expect(memory.getByRole('button', { name: 'Forget routine' })).toBeVisible();
  await expect(memory.getByText(/Submission attempted/)).toBeVisible();
  await memory.close();

  await page.evaluate(html => document.querySelector('button')!.insertAdjacentHTML('beforebegin', html), banking);
  await expect.poll(async () => (await controls(page)).filter(c => /dialog/.test(c.role)))
    .toMatchObject([{ name: /banking password/ }]);
  await page.keyboard.press('Escape');
  await page.getByLabel('Online banking password').fill('PRIVATE');
  await page.getByLabel('Online banking password').press('Enter');
  await expect.poll(async () => (await controls(page)).filter(c => /dialog/.test(c.role)))
    .toMatchObject([{ role: 'alertdialog', name: 'Form paused' }]);
  expect(shop.posts).toEqual(['/send']);
  await page.evaluate(() => document.querySelector('form')!.submit());
  await expect.poll(() => shop.posts).toEqual(['/send', '/send']);
  const later = await openMemory(page);
  await expect(later.getByText(/It’s unclear whether your details were sent/)).toBeVisible();
  await expect(later.getByRole('article').filter({ hasText: 'Form submission stopped' })).toContainText('Banking password');
  await expect(later.getByRole('article').filter({ hasText: 'Forget routine' })).not.toContainText('Banking password');
  await expect(later.locator('body')).not.toContainText('PRIVATE');
});

test('forgetting a routine takes effect on the open form; clearing memory invalidates a pending answer', async ({ shop }) => {
  const page = await shop.open(delivery);
  await grantSite(page);
  await rememberDelivery(page);
  const memory = await openMemory(page);
  await memory.getByRole('button', { name: 'Forget routine' }).click();
  await expect(memory.getByText('Delivery routines')).toHaveCount(0);
  await memory.close();
  await page.getByLabel('Address').fill('Second street');
  await expect.poll(async () => (await controls(page)).some(c => c.name === 'Yes, remember')).toBe(true);
  const clear = await openMemory(page);
  await clear.getByRole('button', { name: 'Clear all memory' }).click();
  await clear.getByRole('button', { name: 'Clear now' }).click();
  await expect(clear.getByRole('button', { name: 'Clear all memory' })).toBeVisible();
  await clear.close();
  expect((await controls(page)).some(c => c.name === 'Yes, remember')).toBe(false);
  const after = await openMemory(page);
  await expect(after.getByText('No active instalments.')).toBeVisible();
  await expect(after.getByRole('article')).toHaveCount(0);
});

test('disabled memory stops routine lookup and recording, while the banking pause stays active', async ({ shop }) => {
  const page = await shop.open(delivery);
  await grantSite(page);
  await rememberDelivery(page);
  const settings = await openMemory(page);
  await settings.getByRole('button', { name: 'Turn off memory' }).click();
  await expect(settings.getByText(/Memory is off/)).toBeVisible();
  await expect(settings.getByRole('article')).toHaveCount(0);
  await settings.close();

  await page.reload();
  await page.getByLabel('Address').fill('Fictional street');
  await expect.poll(async () => (await controls(page)).some(c => c.name === 'Check who will receive your details')).toBe(true);
  expect((await controls(page)).some(c => c.name === 'Yes, remember')).toBe(false);
  await page.evaluate(html => {
    const form = document.querySelector('form')!;
    form.insertAdjacentHTML('afterbegin', html);
    form.requestSubmit();
  }, banking);
  await expect.poll(async () => (await controls(page)).filter(c => /dialog/.test(c.role)))
    .toMatchObject([{ name: 'Form paused' }]);
  expect(shop.posts).toEqual([]);
  await page.keyboard.press('Escape');
  const later = await openMemory(page);
  await later.getByRole('button', { name: 'Turn on memory' }).click();
  await expect(later.getByText('Delivery routines')).toBeVisible();
  await expect(later.getByRole('article')).toHaveCount(1);
  await expect(later.locator('body')).not.toContainText('Banking password');
});

test('30-day delivery memory expires with settings open, including the comparison for an open form', async ({ shop }) => {
  const page = await shop.open(delivery);
  await grantSite(page);
  await rememberDelivery(page);
  await page.getByRole('button').click();
  await expect.poll(() => shop.posts).toEqual(['/send']);
  await page.reload();
  await page.getByLabel('Address').fill('Another street');
  const day = 86_400_000;
  await page.clock.install({ time: Date.now() + 29 * day });
  const memory = await openMemory(page);
  await expect(memory.getByRole('article')).toHaveCount(2);
  await memory.clock.fastForward(2 * day);
  await expect(memory.getByRole('article')).toHaveCount(0);
  await memory.close();
  await page.getByLabel('Address').fill('New street');
  await expect.poll(async () => (await controls(page)).some(c => c.name === 'Yes, remember')).toBe(true);
});

test('Mandarin routine and disclosure controls work by keyboard at 200% and clear both records', async ({ shop }) => {
  const page = await shop.open(delivery.replace('Parcel delivery', '包裹配送')
    .replace('Address', '送货地址').replace('Update delivery', '更新送货地址'));
  await grantSite(page);
  const settings = await openPopup(page);
  await settings.getByRole('button', { name: 'Settings' }).click();
  await settings.getByRole('combobox', { name: /Language/ }).selectOption('zh-Hans');
  await expect(settings.getByRole('button', { name: '返回' })).toBeVisible();
  await settings.evaluate(() => chrome.tabs.setZoom(2));
  await settings.close();
  await page.getByLabel('送货地址').fill('虚构街道');
  await expect.poll(async () => (await controls(page)).some(c => c.name === '要记住这个送货流程吗？')).toBe(true);
  await tabTo(page, '是，记住');
  await page.keyboard.press('Enter');
  await expect.poll(async () => (await controls(page)).some(c => c.role === 'dialog')).toBe(false);
  await page.getByRole('button').click();
  await expect.poll(() => shop.posts).toEqual(['/send']);
  const memory = await openMemory(page);
  await memory.evaluate(() => { document.documentElement.style.zoom = '200%'; });
  await expect(memory.getByRole('button', { name: '忘记此流程' })).toBeVisible();
  await expect(memory.getByText(/尝试提交表单/)).toBeVisible();
  await expect(memory.locator('body')).not.toContainText('虚构街道');
  expect(await memory.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await memory.getByRole('button', { name: '清除所有记忆' }).press('Enter');
  await memory.getByRole('button', { name: '立即清除' }).press('Enter');
  await expect(memory.getByRole('article')).toHaveCount(0);
  await memory.close();
  await page.reload();
  await page.getByLabel('送货地址').fill('新街道');
  await expect.poll(async () => (await controls(page)).some(c => c.name === '是，记住')).toBe(true);
});

test('site consent explains local records, and a second port cannot reuse the first shop’s routine', async ({ installed }) => {
  const page = installed.pages()[0]!;
  await page.route(/^https:\/\/delivery\.test(:8443)?\//, route => route.fulfill({ contentType: 'text/html', body: delivery }));
  await page.goto('https://delivery.test/');
  const popup = await openPopup(page);
  await popup.getByRole('button', { name: 'Settings' }).click();
  await expect(popup.getByText(/30 days.*what you type/i)).toBeVisible();
  await popup.close();
  await grantSite(page);
  await rememberDelivery(page);

  await page.goto('https://delivery.test:8443/');
  await page.getByLabel('Address').fill('Other shop');
  await expect.poll(async () => (await controls(page)).some(c => c.name === 'Yes, remember')).toBe(true);
  const settings = await openMemory(page);
  await settings.getByRole('button', { name: 'Turn off site access' }).click();
  await expect(settings.getByRole('button', { name: 'Allow site access' })).toBeVisible();
  await settings.close();
  await expect.poll(async () => (await controls(page)).some(c => c.role === 'dialog')).toBe(false);
  const memory = await openMemory(page);
  await expect(memory.getByRole('article')).toHaveCount(1);
  await expect(memory.getByText('https://delivery.test', { exact: true })).toBeVisible();
});

test('an unresolved field or new recipient withdraws a pending confirmation even when the visible address label is unchanged', async ({ shop }) => {
  const page = await shop.open(delivery);
  await grantSite(page);
  await page.getByLabel('Address').fill('Fictional street');
  await expect.poll(async () => (await controls(page)).some(c => c.name === 'Yes, remember')).toBe(true);
  await page.locator('input').evaluate(node => node.setAttribute('autocomplete', 'cc-number'));
  await expect.poll(async () => (await controls(page)).filter(c => c.role === 'dialog'))
    .toMatchObject([{ name: 'Check who will receive your details' }]);
  await page.locator('input').evaluate(node => node.setAttribute('autocomplete', 'street-address'));
  await expect.poll(async () => (await controls(page)).some(c => c.name === 'Yes, remember')).toBe(true);
  await page.evaluate(() => {
    document.body.insertAdjacentHTML('afterbegin', '<p id="to">Forward to another recipient</p>');
    document.querySelector('button')!.setAttribute('aria-labelledby', 'to');
  });
  await expect.poll(async () => (await controls(page)).filter(c => c.role === 'dialog'))
    .toMatchObject([{ name: 'Check who will receive your details' }]);
  const memory = await openMemory(page);
  await expect(memory.getByText('No active instalments.')).toBeVisible();
  await expect(memory.getByRole('article')).toHaveCount(0);
});
