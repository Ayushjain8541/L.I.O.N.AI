import { allowChecks, hosted, withLiveModel } from './companion';
import { expect, openPopup, test } from '../tests/chrome';

test('consented Ask reaches the selected live provider via the production Next API', async ({ installed }) => {
  const page = installed.pages()[0]!;
  await page.route('https://benefit.test/', (route) => route.fulfill({
    contentType: 'text/html', body: '<h1>CDC Vouchers</h1><p>Register your mobile number.</p>',
  }));
  await page.goto('https://benefit.test/');
  const popup = await openPopup(page);
  await popup.clock.setFixedTime(new Date('2026-12-25T10:00:00Z'));
  await withLiveModel(popup, async endpoint => {
    await allowChecks(popup);
    await popup.getByRole('button', { name: 'Back' }).click();
    const started = performance.now();
    const [response] = await Promise.all([
      popup.waitForResponse(endpoint, { timeout: 15_000 }),
      popup.getByRole('button', { name: 'Ask L.I.O.N.' }).click(),
    ]);
    expect(response.status()).toBe(200);
    expect(response.request().postDataJSON()).toEqual({ kind: 'benefit', scheme: 'cdc', detail: 'mobile' });
    expect(await response.headerValue('x-lion-model-calls')).toBe('1');
    const { check, usage } = await response.json();
    expect(check).toBe('cdc-mobile');
    expect(usage.inputTokens).toBeGreaterThan(0);
    expect(usage.outputTokens).toBeGreaterThan(0);
    expect(usage.estimatedMicroUsd).toBe(hosted ? Math.ceil((usage.inputTokens + 5 * usage.outputTokens) / 10) : 0);
    await expect(popup.getByRole('alert')).toContainText(/can’t verify/i);
    await popup.getByText('Why?').click();
    await expect(popup.getByRole('link', { name: /vouchers.cdc.gov.sg/ })).toHaveAttribute(
      'href', 'https://vouchers.cdc.gov.sg/residents/faq/',
    );
    console.info(hosted ? 'Hosted synthetic check' : 'Live Ollama synthetic check',
      { check, ...usage, elapsedMs: Math.round(performance.now() - started) });
  });
});
