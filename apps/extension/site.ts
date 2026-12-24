export interface Site {
  tabId: number;
  hostname: string;
  pattern: string;
  allowed: boolean;
  monitoring: boolean;
  guidanceOnly: boolean;
}

export async function currentSite(): Promise<Site | null> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab?.id == null || !tab.url) return null;
  const { protocol, hostname } = new URL(tab.url);
  if (!['http:', 'https:'].includes(protocol) || hostname === 'chromewebstore.google.com') return null;
  const pattern = `${protocol}//${hostname}/*`;
  const { origins } = await chrome.permissions.getAll();
  // Required access to a public source is not a grant to monitor a visit.
  const guidanceOnly = chrome.runtime.getManifest().host_permissions?.includes(pattern) ?? false;
  const allowed = !guidanceOnly && (origins?.includes(pattern) ?? false);
  const monitoring = allowed && !!await chrome.tabs.sendMessage(tab.id, { type: 'lion:request' }).catch(() => null);
  return { tabId: tab.id, hostname, pattern, allowed, monitoring, guidanceOnly };
}
