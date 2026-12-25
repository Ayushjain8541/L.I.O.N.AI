import { expect, grantSite, openPopup, test } from './chrome';

test('without ongoing site access, Ask gives a limited check for just this visit', async ({ installed }) => {
  const page = installed.pages()[0]!;
  await page.route('https://shop.test/', (route) => route.fulfill({
    contentType: 'text/html',
    body: '<h1>Welcome</h1>',
  }));
  await page.goto('https://shop.test/');
  const popup = await openPopup(page);
  await expect.poll(() => popup.locator('h1 img').evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  await expect(popup.getByRole('status')).toHaveText('Site access is off for shop.test.');
  await popup.getByRole('button', { name: 'Ask L.I.O.N.' }).click();
  await expect(popup.getByRole('alert')).toContainText('I can’t tell what this page is asking for.');
  await expect(popup.getByRole('status')).toHaveText('Site access is off for shop.test.');
});

test('site access can be reviewed and revoked from settings', async ({ installed }) => {
  const page = installed.pages()[0]!;
  await page.route('https://shop.test/', (route) => route.fulfill({ body: 'Home' }));
  await page.goto('https://shop.test/');
  await grantSite(page);
  const popup = await openPopup(page);
  await expect(popup.getByRole('status')).toContainText('shop.test');
  await popup.getByRole('button', { name: 'Settings' }).click();
  await popup.getByRole('button', { name: 'Turn off site access' }).click();
  await expect(popup.getByRole('button', { name: 'Allow site access' })).toBeVisible();
  await expect(popup.getByText(/check.*shop\.test.*device/)).toBeVisible();
  await popup.getByRole('button', { name: 'Back' }).click();
  await expect(popup.getByRole('status')).toHaveText('Site access is off for shop.test.');
});

test('permitted visits keep checking locally through repeated changes without interrupting', async ({ installed }) => {
  const page = installed.pages()[0]!;
  await page.route('https://shop.test/**', (route) => route.fulfill({
    contentType: 'text/html', body: '<main><h1>Groceries</h1><p>0 items</p></main>',
  }));
  await page.goto('https://shop.test/');
  await grantSite(page);
  const prompts: string[] = [];
  const requests: string[] = [];
  installed.on('dialog', async (dialog) => {
    prompts.push(dialog.type());
    await dialog.dismiss();
  });
  installed.on('page', () => prompts.push('new page'));
  installed.on('request', (request) => {
    if (/^https?:/.test(request.url()) && request.url() !== 'https://shop.test/bag') {
      requests.push(request.resourceType());
    }
  });
  await page.goto('https://shop.test/bag');
  await page.evaluate(async () => {
    for (let count = 1; count <= 20; count++) {
      document.querySelector('p')!.textContent = `${count} items`;
      await new Promise(requestAnimationFrame);
    }
  });
  await expect(page.locator('body > *')).toHaveCount(1);
  await expect(page.locator('body')).toHaveText('Groceries20 items');
  expect(prompts).toEqual([]);
  const popup = await openPopup(page);
  await expect(popup.getByRole('status')).toHaveText('Checking requests on shop.test.');
  await expect(popup.getByRole('alert')).toHaveCount(0);
  expect(requests).toEqual([]);
});

test('Ask describes a visible request offline without echoing a private value or contacting a service', async ({ installed }) => {
  const page = installed.pages()[0]!;
  await page.route('https://shop.test/**', (route) => route.fulfill({
    contentType: 'text/html',
    body: `<input hidden type="password">
      <label>Mobile number<input type="tel" value="Fictional-private-value"></label>`,
  }));
  await page.goto('https://shop.test/?token=private');
  const requests: string[] = [];
  installed.on('request', (request) => {
    if (/^https?:/.test(request.url())) requests.push(request.resourceType());
  });
  await installed.setOffline(true);
  const popup = await openPopup(page);
  await popup.getByRole('button', { name: 'Ask L.I.O.N.' }).click();
  await expect(popup.getByRole('alert')).toContainText('This page asks for a phone number.');
  await expect(popup.locator('body')).not.toContainText(/private|password/);
  expect(requests).toEqual([]);
});

test('keyboard users can ask at 200%, switch to Mandarin and keep their choice', async ({ installed }) => {
  const page = installed.pages()[0]!;
  await page.route('https://shop.test/', (route) => route.fulfill({
    contentType: 'text/html', body: '<label>Email<input type="email"></label>',
  }));
  await page.goto('https://shop.test/');
  const popup = await openPopup(page);
  const ask = popup.getByRole('button', { name: 'Ask L.I.O.N.' });
  await expect(ask).toBeFocused();
  await popup.evaluate(() => { document.documentElement.style.zoom = '200%'; });
  await popup.keyboard.press('Enter');
  await expect(popup.getByRole('alert')).toContainText('email address');
  await expect(popup.getByRole('link', { name: 'I’ve been scammed' })).toBeVisible();
  expect(await popup.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await popup.keyboard.press('Tab');
  await expect(popup.getByRole('link', { name: 'I’ve been scammed' })).toBeFocused();
  await popup.keyboard.press('Tab');
  await expect(popup.getByRole('button', { name: 'Settings' })).toBeFocused();
  await popup.keyboard.press('Enter');
  await expect(popup.getByRole('button', { name: 'Back' })).toBeFocused();
  await popup.getByRole('combobox', { name: /Language/ }).selectOption('zh-Hans');
  await popup.getByRole('button', { name: '返回' }).click();
  await expect(popup.getByRole('button', { name: '询问 L.I.O.N.' })).toBeInViewport();
  expect(await popup.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await popup.close();

  const reopened = await openPopup(page);
  await expect(reopened.locator('html')).toHaveAttribute('lang', 'zh-Hans');
  await expect(reopened.getByRole('button', { name: '询问 L.I.O.N.' })).toBeFocused();
  await reopened.keyboard.press('Enter');
  await expect(reopened.getByRole('alert')).toContainText('电子邮箱');
  await expect(reopened.getByRole('link', { name: '我被骗了' })).toBeVisible();
  await reopened.getByRole('button', { name: '设置' }).click();
  await reopened.getByRole('combobox', { name: /语言/ }).selectOption('en');
  await expect(reopened.getByRole('button', { name: 'Back' })).toBeVisible();
});

test('home shortcuts work before and after monitoring is granted', async ({ installed }) => {
  const page = installed.pages()[0]!;
  await page.route('https://shop.test/**', route => route.fulfill({contentType: 'text/html', body: '<h1>Shop</h1>'}));
  await page.goto('https://shop.test/');
  const popup = await openPopup(page);
  await expect(popup.getByText('On-demand checks only')).toBeVisible();
  await expect(popup.getByRole('link', {name: 'Check a link or screenshot'})).toHaveAttribute('href', /\/#en$/);
  await expect(popup.getByRole('link', {name: 'Trusted Circle'})).toHaveAttribute('href', '/circle.html');
  await popup.getByRole('button', {name: 'Check an SMS'}).click();
  await expect(popup.getByRole('textbox')).toBeFocused();
  await popup.close();
  await grantSite(page);
  const live = await openPopup(page);
  await expect(live.getByText('Background checks on')).toBeVisible();
  await expect(live.getByRole('status')).toContainText('shop.test');
});
