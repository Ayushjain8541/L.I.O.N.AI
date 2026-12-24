import { createServer } from 'node:http';
import type { Page } from '@playwright/test';
import { expect, grantSite, openPopup, test as chromeTest } from './chrome';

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

// Read Chrome's accessibility tree as a screen reader would, including
// controls that the host page cannot access inside the extension's shadow.
async function controls(page: Page) {
  const session = await page.context().newCDPSession(page);
  try {
    const { nodes } = await session.send('Accessibility.getFullAXTree');
    return nodes.filter((node) => !node.ignored).map((node) => ({
      role: node.role?.value,
      name: node.name?.value,
      focused: node.properties?.some((p) => p.name === 'focused' && p.value.value),
      disabled: node.properties?.some((p) => p.name === 'disabled' && p.value.value),
    }));
  } finally {
    await session.detach();
  }
}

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
