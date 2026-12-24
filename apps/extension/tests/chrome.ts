import { resolve } from 'node:path';
import { chromium, test as base, type BrowserContext, type Page } from '@playwright/test';

export async function launchExtension(profile: string, options: { hasTouch?: boolean; args?: string[] } = {}) {
  // Chrome labels real toolbar popups as "other" targets.
  process.env.PW_CHROMIUM_ATTACH_TO_OTHER = '1';
  const path = resolve('.output/chrome-mv3');
  return chromium.launchPersistentContext(profile, {
    channel: 'chromium',
    hasTouch: options.hasTouch,
    args: [
      ...(options.args ?? []),
      '--enable-unsafe-extension-debugging',
      `--disable-extensions-except=${path}`,
      `--load-extension=${path}`,
    ],
  });
}

export async function openPopup(page: Page) {
  await page.bringToFront();
  const context = page.context();
  const cdp = await context.browser()!.newBrowserCDPSession();
  try {
    const { targetInfos } = await cdp.send('Target.getTargets', { filter: [{ type: 'tab' }] });
    const tab = targetInfos.find((item) => item.url === page.url() && item.embedderData?.tabActive);
    if (!tab) throw new Error('Chrome has no active tab for this page');
    const { extensions } = await cdp.send('Extensions.getExtensions');
    const extension = extensions.find((item) => item.name === 'L.I.O.N.');
    if (!extension) throw new Error('Chrome did not install L.I.O.N.');
    const [popup] = await Promise.all([
      context.waitForEvent('page', { timeout: 3000 }),
      cdp.send('Extensions.triggerAction', { id: extension.id, targetId: tab.targetId }),
    ]);
    await popup.waitForURL(`chrome-extension://${extension.id}/popup.html`);
    return popup;
  } finally {
    await cdp.detach();
  }
}

// Pre-approve the native prompt via Chrome's extensions manager. The extension
// must still request the optional origin before Chrome will grant access.
export async function approveSite(context: BrowserContext, url: string) {
  const { hostname, protocol } = new URL(url);
  const manager = await context.newPage();
  const cdp = await context.browser()!.newBrowserCDPSession();
  try {
    const { extensions } = await cdp.send('Extensions.getExtensions');
    const extension = extensions.find((item) => item.name === 'L.I.O.N.');
    if (!extension) throw new Error('Chrome did not install L.I.O.N.');
    await manager.goto('chrome://extensions/');
    await manager.evaluate(async ({ id, host }) => {
      const api = (chrome as unknown as {
        developerPrivate: { addHostPermission(id: string, host: string): Promise<void> };
      }).developerPrivate;
      await api.addHostPermission(id, host);
    }, { id: extension.id, host: `${protocol}//${hostname}/*` });
  } finally {
    await cdp.detach();
    await manager.close();
  }
}

export async function grantSite(page: Page) {
  await approveSite(page.context(), page.url());
  const popup = await openPopup(page);
  await popup.getByRole('button', { name: 'Settings' }).click();
  await popup.getByRole('button', { name: 'Allow site access' }).click();
  await popup.getByRole('button', { name: 'Turn off site access' }).waitFor();
  await popup.close();
}

// Closed-shadow warnings are exposed to assistive technology, not page scripts.
export async function screen(page: Page) {
  const session = await page.context().newCDPSession(page);
  try {
    const { nodes } = await session.send('Accessibility.getFullAXTree');
    return nodes.filter(node => !node.ignored).map(node => ({
      role: node.role?.value, name: node.name?.value,
      focused: node.properties?.some(p => p.name === 'focused' && p.value.value),
      disabled: node.properties?.some(p => p.name === 'disabled' && p.value.value),
    }));
  } finally {
    await session.detach();
  }
}

export async function dialogs(page: Page) {
  return (await screen(page)).filter(node => /dialog/.test(node.role)).map(node => node.name);
}

export const test = base.extend<{ installed: BrowserContext }>({
  installed: async ({}, use) => {
    const context = await launchExtension('');
    try {
      await use(context);
    } finally {
      await context.close();
    }
  },
});

export { expect } from '@playwright/test';
