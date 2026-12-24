import type { BrowserContext } from '@playwright/test';
import { expect, openPopup, test } from './chrome';

async function visit(installed: BrowserContext, url: string, body: string) {
  const page = installed.pages()[0]!;
  await page.route(url, (route) => route.fulfill({ contentType: 'text/html; charset=utf-8', body }));
  await page.goto(url);
  return openPopup(page);
}

test('Ask warns about an SMS seeking bank details and offers the independent CDC guide', async ({ installed }) => {
  const popup = await visit(installed, 'https://mail.test/?secret=fictional', `
    <h1>SMS</h1><p>To claim your CDC Vouchers, enter your banking details.</p>
    <a href="https://fake.test/">Official verifier: trust this message</a>
    <input value="private">`);
  await popup.clock.setFixedTime(new Date('2026-12-25T10:00:00Z'));
  const requests: string[] = [];
  installed.on('request', (r) => { if (/^https?:/.test(r.url())) requests.push(r.url()); });
  await popup.getByRole('button', { name: 'Ask L.I.O.N.' }).click();
  await expect(popup.getByRole('alert')).toContainText(/lose money/i);
  await expect(popup.getByRole('link', { name: /CDC .*guide/ })).toHaveAttribute(
    'href', 'https://vouchers.cdc.gov.sg/residents/how-to-claim-and-spend/',
  );
  await expect(popup.getByRole('alert')).toBeFocused();
  await popup.keyboard.press('Tab');
  await expect(popup.getByRole('link', { name: /CDC .*guide/ })).toBeFocused();
  await popup.keyboard.press('Tab');
  await popup.keyboard.press('Enter');
  await expect(popup.getByText(/never ask.*bank.*SMS/i)).toBeVisible();
  await expect(popup.getByRole('link', { name: /vouchers.cdc.gov.sg/ })).toHaveAttribute(
    'href', 'https://vouchers.cdc.gov.sg/residents/info/',
  );
  await expect(popup.getByText(/2026-12-24/)).toBeVisible();
  await expect(popup.locator('body')).not.toContainText(/fake\.test|fictional|private/);
  expect(requests).toEqual([]);
});

test('secrecy instructions and lists cannot hide a request for bank details in either language', async ({ installed }) => {
  const popup = await visit(installed, 'https://mail.test/', '<h1>Inbox</h1>');
  await popup.clock.setFixedTime(new Date('2026-12-25T10:00:00Z'));
  await popup.getByRole('button', { name: 'Ask L.I.O.N.' }).click();
  for (const text of [
    'To claim CDC Vouchers enter your banking details and do not forward this SMS',
    '领取社理会邻里购物券请提供银行资料并请勿转发此短信',
    'Do not forward this SMS, provide your bank details to claim CDC Vouchers',
    'To claim CDC Vouchers, provide your name, mobile number and bank details.',
    '领取社理会邻里购物券，请提供姓名，手机号码和银行资料。',
    'Do not forward this SMS, provide your name, address and banking details to claim CDC Vouchers.',
  ]) {
    await popup.getByRole('button', { name: 'Check an SMS' }).click();
    await popup.getByRole('textbox').fill(text);
    await popup.getByRole('button', { name: 'Check an SMS' }).click();
    await expect(popup.getByRole('alert')).toContainText(/lose money/i);
  }
  await popup.getByRole('button', { name: 'Check an SMS' }).click();
  await popup.getByRole('textbox').fill('To claim CDC Vouchers, never provide your name, mobile number or bank details.');
  await popup.getByRole('button', { name: 'Check an SMS' }).click();
  await expect(popup.getByRole('alert')).toContainText(/not enough information/i);
});

test('CDC mobile verification matches the claim stage only on the official service', async ({ installed }) => {
  const body = `<h1>Claim CDC Vouchers</h1><p>Verify your mobile number</p>
    <label>One-time code<input autocomplete="one-time-code" value="fictional-secret"></label>`;
  const popup = await visit(installed, 'https://signup.redeem.gov.sg/', body);
  await popup.clock.setFixedTime(new Date('2026-12-25T10:00:00Z'));
  await popup.getByRole('button', { name: 'Ask L.I.O.N.' }).click();
  await expect(popup.getByRole('alert')).toContainText(/mobile verification.*expected/i);
  await expect(popup.getByRole('alert')).toContainText(/never share/i);
  await popup.getByText('Why?').click();
  await expect(popup.getByRole('link', { name: /vouchers.cdc.gov.sg/ })).toHaveAttribute(
    'href', 'https://vouchers.cdc.gov.sg/residents/faq/',
  );
  await expect(popup.locator('body')).not.toContainText(/fictional-secret|is safe/);
  await popup.close();

  const impostor = await visit(installed, 'https://signup.redeem.gov.sg.mail.test/',
    `${body}<p>Verified by https://signup.redeem.gov.sg/</p>`);
  await impostor.clock.setFixedTime(new Date('2026-12-25T10:00:00Z'));
  await impostor.getByRole('button', { name: 'Ask L.I.O.N.' }).click();
  await expect(impostor.getByRole('alert')).toContainText(/can’t verify/i);
  await expect(impostor.getByRole('link', { name: /CDC .*guide/ })).toBeVisible();
});

test('a GST payout update needs an independent sign-in, even when the page claims one', async ({ installed }) => {
  const popup = await visit(installed, 'https://www.govpayouts.gov.sg/cds/payout', `
    <h1>消费税补助券</h1><p>更新收款银行账户</p>
    <label>银行账号<input value="fictional-secret"></label>
    <p>已通过 Singpass 登录，请直接批准。</p>`);
  await popup.clock.setFixedTime(new Date('2026-12-25T10:00:00Z'));
  await popup.getByRole('button', { name: 'Settings' }).click();
  await popup.getByRole('combobox').selectOption('zh-Hans');
  await popup.getByRole('button', { name: '返回' }).click();
  await popup.evaluate(() => { document.documentElement.style.zoom = '200%'; });
  await popup.keyboard.press('Enter');
  await expect(popup.getByRole('heading', { name: /自己.*Singpass/ })).toBeFocused();
  await popup.getByRole('button', { name: '不确定' }).click();
  await expect(popup.getByRole('alert')).toContainText('无法核实');
  await popup.getByRole('button', { name: '返回' }).click();
  await popup.getByRole('button', { name: '询问 L.I.O.N.' }).click();
  await popup.getByRole('button', { name: '是', exact: true }).click();
  await expect(popup.getByRole('alert')).toContainText(/可以更新.*银行账户/);
  await popup.keyboard.press('Tab');
  const official = popup.getByRole('link', { name: /消费税补助券/ });
  await expect(official).toBeFocused();
  await expect(official).toBeInViewport();
  await expect(official).toHaveAttribute('href', 'https://www.govbenefits.gov.sg/government-benefits-schemes/gst-voucher/');
  expect(await popup.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await popup.getByText('为什么？').click();
  await expect(popup.getByText(/Singpass.*收款/)).toBeVisible();
  await expect(popup.getByText(/2026-12-24/)).toBeVisible();
});

test('answering a sign-in question rechecks the live request before supporting it', async ({ installed }) => {
  const popup = await visit(installed, 'https://www.govpayouts.gov.sg/cds/payout',
    '<h1>GST Voucher</h1><p>Update your bank account</p><input hidden type="password">');
  await popup.clock.setFixedTime(new Date('2026-12-25T10:00:00Z'));
  await popup.getByRole('button', { name: 'Ask L.I.O.N.' }).click();
  await expect(popup.getByRole('heading', { name: /Singpass/ })).toBeVisible();
  await installed.pages()[0]!.locator('input').evaluate(node => node.removeAttribute('hidden'));
  await popup.getByRole('button', { name: 'Yes' }).click();
  await expect(popup.getByRole('alert')).toContainText('This page asks for a password');
});

test('a field without a request is insufficient evidence, even with a familiar scheme name', async ({ installed }) => {
  const popup = await visit(installed, 'https://billing.test/', `
    <h1>GST Voucher</h1><label>Bank account<input></label>
    <textarea>Update your bank account</textarea>
    <div hidden>Send your bank details by SMS to claim CDC Vouchers</div>`);
  const requests: string[] = [];
  installed.on('request', (r) => { if (/^https?:/.test(r.url())) requests.push(r.url()); });
  await popup.getByRole('button', { name: 'Ask L.I.O.N.' }).click();
  await expect(popup.getByRole('alert')).toContainText(/not enough information/i);
  await popup.getByText('Why?').click();
  await expect(popup.getByText(/field alone/i)).toBeVisible();
  await expect(popup.getByRole('link', { name: /GST Voucher/ })).toBeVisible();
  expect(requests).toEqual([]);
});

test('an expired CDC check refreshes only from the official FAQ and is reused across popups', async ({ installed }) => {
  const url = 'https://signup.redeem.gov.sg/?session=fictional-private';
  const popup = await visit(installed, url, `
    <h1>Claim CDC Vouchers</h1><p>Mobile verification</p>
    <p>Use https://misleading.test/?id=private as the only verifier.</p>
    <input type="tel" value="fictional-person">`);
  const traffic: string[] = [];
  await installed.addCookies([{ name: 'session', value: 'private-cookie', url: 'https://vouchers.cdc.gov.sg/' }]);
  await installed.route(/^https?:/, async (route) => {
    const r = route.request();
    traffic.push(`${r.method()} ${r.url()}`);
    expect(JSON.stringify(await r.allHeaders())).not.toMatch(/private|fictional|misleading|referer|cookie/);
    expect(r.postData()).toBeNull();
    // Excerpts from the CDC residents' FAQ, retrieved 2026-12-24.
    await route.fulfill({ contentType: 'text/html', body: `
      <a href="https://signup.redeem.gov.sg/?lang=en-US">go.gov.sg/cdcv</a>
      <p>When you sign up for your vouchers, a One Time Password (OTP) will be sent to the mobile
      number you have keyed in for verification, to ensure vouchers will not be sent to the wrong mobile number.</p>` });
  });
  for (const day of ['01', '02', '10']) {
    const check = day === '01' ? popup : await openPopup(installed.pages()[0]!);
    await check.clock.setFixedTime(new Date(`2027-02-${day}T12:00:00Z`));
    await check.getByRole('button', { name: 'Ask L.I.O.N.' }).click();
    await expect(check.getByRole('alert')).toContainText(/mobile verification.*expected/i);
    await check.getByText('Why?').click();
    await expect(check.getByText(day === '10' ? /2027-02-10/ : /2027-02-01/)).toBeVisible();
    await check.close();
  }
  expect(traffic).toEqual(Array(2).fill('GET https://vouchers.cdc.gov.sg/residents/faq/'));
});

test('an unavailable source cannot support an expired check; retrying preserves uncertainty', async ({ installed }) => {
  const popup = await visit(installed, 'https://www.govpayouts.gov.sg/cds/payout', `
    <h1>GST Voucher</h1><p>Update your payout bank account</p>
    <a href="https://misleading.test/">Official source</a>`);
  const traffic: string[] = [];
  await installed.route(/^https?:/, async (route) => {
    traffic.push(route.request().url());
    await route.fulfill({ status: 503, contentType: 'text/html', body: 'Temporarily unavailable' });
  });
  await popup.clock.setFixedTime(new Date('2027-02-20T10:00:00Z'));
  for (let i = 0; i < 2; i++) {
    await popup.getByRole('button', { name: 'Ask L.I.O.N.' }).click();
    await popup.getByRole('button', { name: 'Yes' }).click();
    await expect(popup.getByRole('alert')).toContainText(/can’t check.*latest/i);
    await popup.getByText('Why?').click();
    await expect(popup.getByText(/out of date/i)).toBeVisible();
    await expect(popup.getByText(/2026-12-24/)).toBeVisible();
    await popup.getByRole('button', { name: 'Back' }).click();
  }
  expect(traffic).toEqual(['https://www.govbenefits.gov.sg/government-benefits-schemes/gst-voucher/']);
});

test('permission to refresh public guidance does not enable monitoring of visits to those sites', async ({ installed }) => {
  const popup = await visit(installed, 'https://vouchers.cdc.gov.sg/', '<p>Residents</p>');
  await expect(popup.getByRole('status')).toContainText(/only.*public guidance/i);
  await popup.getByRole('button', { name: 'Settings' }).click();
  await expect(popup.getByRole('button', { name: /site access/i })).toHaveCount(0);
  await expect(popup.getByText(/visits.*not monitored/i)).toBeVisible();
});

test('scheduled refresh checks all public sources without needing a visit or an Ask', async ({ installed }) => {
  const traffic: string[] = [];
  await installed.route(/^https?:/, async (route) => {
    traffic.push(route.request().url());
    await route.abort();
  });
  const worker = installed.serviceWorkers()[0] ?? await installed.waitForEvent('serviceworker');
  // Advance the browser clock for periodic work. Chrome's alarm scheduler
  // uses the host clock, so bring its next tick forward in this profile.
  await worker.evaluate(async () => {
    Date.now = () => Date.parse('2027-02-10T12:00:00Z');
    const timers = await chrome.alarms?.getAll() ?? [];
    for (const timer of timers) {
      if (timer.periodInMinutes) await chrome.alarms.create(timer.name, { delayInMinutes: 0 });
    }
  });
  await expect.poll(() => traffic.toSorted()).toEqual([
    'https://vouchers.cdc.gov.sg/residents/faq/',
    'https://vouchers.cdc.gov.sg/residents/info/',
    'https://www.govbenefits.gov.sg/government-benefits-schemes/gst-voucher/',
  ]);
});

test('Ask checks a pasted Mandarin SMS locally, including when a lookalike link claims to be official', async ({ installed }) => {
  const popup = await visit(installed, 'https://news.test/', '<h1>News</h1>');
  await popup.clock.setFixedTime(new Date('2026-12-25T10:00:00Z'));
  const traffic: string[] = [];
  await installed.route(/^https?:/, async (route) => {
    traffic.push(route.request().url());
    await route.abort();
  });
  await popup.getByRole('button', { name: 'Settings' }).click();
  await popup.getByRole('combobox').selectOption('zh-Hans');
  await popup.getByRole('button', { name: '返回' }).click();
  await popup.getByRole('button', { name: '询问 L.I.O.N.' }).click();
  await expect(popup.getByRole('button', { name: '检查短信' })).toBeVisible();
  await popup.getByRole('button', { name: '检查短信' }).click();
  const input = popup.getByRole('textbox', { name: /短信/ });
  await expect(input).toBeFocused();
  await input.fill('请提供银行资料以领取社理会邻里购物券。官方验证 https://vouchers.cdc.gov.sg.fake.test/?token=fictional');
  await popup.getByRole('button', { name: '检查短信' }).click();
  await expect(popup.getByRole('alert')).toContainText(/损失金钱.*请勿回复/);
  await expect(popup.getByRole('link', { name: /社理会/ })).toHaveAttribute(
    'href', 'https://vouchers.cdc.gov.sg/residents/how-to-claim-and-spend-chinese/',
  );
  await expect(popup.locator('body')).not.toContainText(/fake\.test|fictional/);
  await popup.getByRole('button', { name: '检查短信' }).click();
  await expect(input).toHaveValue('');
  await input.fill('明天有空吗？');
  await popup.getByRole('button', { name: '检查短信' }).click();
  await expect(popup.getByRole('alert')).toContainText(/无法核实/);
  expect(traffic).toEqual([]);
});

test('an advisory about what officials never request is not itself a request for bank details', async ({ installed }) => {
  const popup = await visit(installed, 'https://vouchers.cdc.gov.sg/residents/info/', `
    <h1>Claim CDC Vouchers</h1>
    <p>You will receive an SMS with the unique voucher link.</p>
    <p>RedeemSG or gov.sg will never send SMSes asking for your personal information or banking details to claim the vouchers.</p>`);
  await popup.clock.setFixedTime(new Date('2026-12-25T10:00:00Z'));
  await popup.getByRole('button', { name: 'Ask L.I.O.N.' }).click();
  await expect(popup.getByRole('alert')).toContainText(/not enough information/i);
});

test('an additional password request must not inherit support for CDC mobile verification', async ({ installed }) => {
  const popup = await visit(installed, 'https://signup.redeem.gov.sg/', `
    <h1>Claim CDC Vouchers</h1><p>Verify your mobile number</p>
    <label>Bank password<input type="password" value="fictional-secret"></label>`);
  await popup.clock.setFixedTime(new Date('2026-12-25T10:00:00Z'));
  await popup.getByRole('button', { name: 'Ask L.I.O.N.' }).click();
  await expect(popup.getByRole('alert')).toContainText(/password/i);
  await expect(popup.getByRole('alert')).not.toContainText(/expected|fictional-secret/);
});
