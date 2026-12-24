import { once } from 'node:events';
import type { Page } from '@playwright/test';
import { createDemo } from '../../demo/src/server.ts';
import { expect, openPopup, test as chrome } from './chrome.ts';

export const test = chrome.extend<{ demo: string }>({
  demo: async ({}, use) => {
    const server = createDemo().listen(0, '127.0.0.1');
    await once(server, 'listening');
    try {
      const address = server.address();
      if (!address || typeof address === 'string') throw new Error('Missing simulator address');
      await use(`http://127.0.0.1:${address.port}`);
    } finally {
      server.close();
      server.closeAllConnections();
    }
  },
});

export async function payDeposit(page: Page) {
  const [question] = await Promise.all([
    page.context().waitForEvent('page', { timeout: 5000 }),
    page.getByRole('button', { name: /Accept & pay|同意合约并支付/ }).click(),
  ]);
  await expect(page.getByRole('heading', { name: /Deposit paid|定金已付/ })).toBeVisible();
  await expect(question).toHaveURL(/^chrome-extension:\/\/[^/]+\/confirm\.html/);
  return question;
}

export async function confirmDeposit(page: Page) {
  const question = await payDeposit(page);
  await Promise.all([
    question.waitForEvent('close'),
    question.getByRole('button', { name: /Yes, same company|是，同一家公司/ }).click(),
  ]);
}

export async function openMemory(page: Page) {
  const popup = await openPopup(page);
  await popup.getByRole('button', { name: /Settings|设置/ }).click();
  await popup.getByText(/^(Memory|记忆)$/).click();
  return popup;
}
