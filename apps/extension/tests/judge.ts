import type { BrowserContext, Page } from '@playwright/test';
import { expect } from './chrome.ts';

export async function judgePage(installed: BrowserContext, demo: string) {
  const worker = installed.serviceWorkers()[0] ?? await installed.waitForEvent('serviceworker');
  const judge = await installed.newPage();
  await judge.goto(new URL(`/judge.html?port=${new URL(demo).port}`, worker.url()).href);
  return judge;
}

export async function start(judge: Page, name: string) {
  await judge.bringToFront();
  const [page] = await Promise.all([
    judge.context().waitForEvent('page', { timeout: 4500 }),
    judge.getByRole('button', { name, exact: true }).click({ timeout: 4000 }),
  ]);
  await expect(page.locator('time')).toHaveAttribute('datetime', '2026-07-06');
  return page;
}
