const id = 'lion-monitor';
const js = ['content-scripts/monitor.js'];

export async function syncSites(changed: string[] = []) {
  const { origins = [] } = await chrome.permissions.getAll();
  const required = chrome.runtime.getManifest().host_permissions ?? [];
  const matches = origins.filter((host) => /^https?:\/\/[^/*]+\/\*$/.test(host) && !required.includes(host));
  const tabs = changed.length ? await chrome.tabs.query({}) : [];

  // Removing registration only affects future documents. Stop already open
  // pages too, even when Chrome has stopped disclosing their URL to us.
  const removed = changed.filter((host) => !matches.includes(host));
  if (removed.length) {
    await Promise.all(tabs.map((tab) => tab.id == null ? undefined :
      chrome.tabs.sendMessage(tab.id, { type: 'lion:revoke', removed }).catch(() => {})));
  }

  const [existing] = await chrome.scripting.getRegisteredContentScripts({ ids: [id] });
  if (!matches.length) {
    if (existing) await chrome.scripting.unregisterContentScripts({ ids: [id] });
    return;
  }
  const script = { id, matches, js, runAt: 'document_start' as const };
  if (existing) await chrome.scripting.updateContentScripts([script]);
  else await chrome.scripting.registerContentScripts([script]);

  for (const tab of tabs) {
    if (!tab.url || tab.id == null) continue;
    const { protocol, hostname } = new URL(tab.url);
    const pattern = `${protocol}//${hostname}/*`;
    if (changed.includes(pattern) && matches.includes(pattern)) {
      await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: js }).catch(() => {});
    }
  }
}
