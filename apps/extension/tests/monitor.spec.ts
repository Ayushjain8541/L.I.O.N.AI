import { approveSite, expect } from './chrome';
import { judgePage } from './judge';
import { test } from './renovation';

test('judge counts only connected simulator pages and their local scans', async ({ installed, demo }) => {
  const judge = await judgePage(installed, demo);
  const panel = judge.getByRole('region', { name: 'Background monitor' });
  await expect(panel).toContainText('Waiting for permission');
  await approveSite(installed, demo);
  await judge.getByRole('button', { name: 'Allow simulator access' }).click();
  const page = await installed.newPage();
  await page.goto(demo + '/ledger');
  await judge.bringToFront();
  await expect(panel).toContainText('Monitor connected');
  const count = panel.locator('b').last();
  const before = Number(await count.innerText());
  expect(before).toBeGreaterThan(0);
  await page.bringToFront();
  await page.evaluate(async () => {
    document.body.append(document.createElement('aside'));
    await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
  });
  await judge.bringToFront();
  await expect.poll(async () => Number(await count.innerText())).toBeGreaterThan(before);
  await page.close();
  await expect(panel).toContainText('No simulator page connected');
  await expect(count).toHaveText('0');
});
