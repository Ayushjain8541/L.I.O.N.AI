import { withLocalModel } from './companion';
import { expect, openPopup, test } from '../tests/chrome';

test('consented Ask reaches the local gemma2:9b via the production Next API', async ({ installed }) => {
  const page = installed.pages()[0]!;
  await page.route('https://benefit.test/', (route) => route.fulfill({
    contentType: 'text/html', body: '<h1>CDC Vouchers</h1><p>Register your mobile number.</p>',
  }));
  await page.goto('https://benefit.test/');
  const popup = await openPopup(page);
  await popup.clock.setFixedTime(new Date('2026-12-25T10:00:00Z'));
  await withLocalModel(popup, async endpoint => {
    await popup.getByRole('button', { name: 'Settings' }).click();
    await popup.getByRole('button', { name: 'Allow AI checks' }).click();
    await expect(popup.getByRole('button', { name: 'Turn off AI checks' })).toBeVisible();
    await popup.getByRole('button', { name: 'Back' }).click();
    const started = performance.now();
    const [response] = await Promise.all([
      popup.waitForResponse(endpoint, { timeout: 15_000 }),
      popup.getByRole('button', { name: 'Ask L.I.O.N.' }).click(),
    ]);
    expect(response.status()).toBe(200);
    const { check, usage } = await response.json();
    expect(check).toBe('cdc-mobile');
    expect(usage.inputTokens).toBeGreaterThan(0);
    expect(usage.outputTokens).toBeGreaterThan(0);
    expect(usage.estimatedMicroUsd).toBe(0);
    await expect(popup.getByRole('alert')).toContainText(/can’t verify/i);
    await popup.getByText('Why?').click();
    await expect(popup.getByRole('link', { name: /vouchers.cdc.gov.sg/ })).toHaveAttribute(
      'href', 'https://vouchers.cdc.gov.sg/residents/faq/',
    );
    console.info('Live Ollama synthetic check', { check, ...usage, elapsedMs: Math.round(performance.now() - started) });
  });
});
