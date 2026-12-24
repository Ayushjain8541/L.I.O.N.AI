import { expect, grantSite } from '../tests/chrome';
import { judgePage, start } from '../tests/judge';
import { confirmDeposit, test } from '../tests/renovation';
import { acknowledgeInCompanion, pair } from './flows';

test('the judge can replay another history while the original cancellation still awaits the paired contact', async ({ installed, page, demo }) => {
  const anchor = installed.pages()[0]!;
  const senior = await pair(anchor, page);
  await anchor.goto(`${demo}/ledger`);
  await grantSite(anchor);
  const judge = await judgePage(installed, demo);
  let alerts = 0;
  installed.on('request', r => {
    if (r.url().endsWith('/api/circle-alert') && r.method() === 'POST') alerts++;
  });
  for (const history of ['A', 'B']) {
    const journey = await start(judge, `Reset & start ${history}`);
    await confirmDeposit(journey);
    await journey.getByRole('link', { name: 'Open mail' }).click();
    await journey.getByRole('link', { name: 'Open my bank' }).click();
    await journey.getByRole('button', { name: 'Pay S$18,400' }).click();
    if (history === 'A') {
      await expect(journey.locator('main form')).toHaveCount(0);
      await expect.poll(() => alerts).toBe(1);
    } else {
      await expect(journey.getByRole('heading', { name: 'Payment complete' })).toBeVisible();
    }
    await judge.bringToFront();
    await expect(judge.locator('body')).toContainText(history === 'A' ? 'Different company × 1' : 'Same company × 1');
  }
  await expect(judge.locator('body')).not.toContainText(/contact@example|senior@example|pairing|incidentId/);
  await page.getByRole('button', { name: 'Refresh' }).tap();
  await expect(page.getByText(/different company.*No money was sent.*Please call/)).toHaveCount(1);
  await acknowledgeInCompanion(page);
  await senior.reload();
  await expect(senior.getByRole('status', { name: 'Payment stopped' })).toContainText('Acknowledged');
  expect(alerts).toBe(1);
  await senior.getByRole('button', { name: 'Stop sharing' }).click();
  await expect(senior.getByText(/No trusted contact/)).toBeVisible();
});
