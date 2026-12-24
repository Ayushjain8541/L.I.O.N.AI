export interface Site {
  tabId: number;
  hostname: string;
  pattern: string;
  allowed: boolean;
  monitoring: boolean;
}

export async function currentSite(): Promise<Site | null> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab?.id == null || !tab.url) return null;
  const { protocol, hostname } = new URL(tab.url);
  if (!['http:', 'https:'].includes(protocol) || hostname === 'chromewebstore.google.com') return null;
  const pattern = `${protocol}//${hostname}/*`;
  const { origins } = await chrome.permissions.getAll();
  const allowed = origins?.includes(pattern) ?? false;
  const monitoring = allowed && !!await chrome.tabs.sendMessage(tab.id, { type: 'lion:request' }).catch(() => null);
  return { tabId: tab.id, hostname, pattern, allowed, monitoring };
}
