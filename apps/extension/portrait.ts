import { mountPortrait } from '../../packages/leo/view';

// The extension's manual pause applies to every extension surface. The companion
// separately follows the user's OS-level motion preference.
export function leoPortrait(node: HTMLSpanElement | null, bust = true) {
  return mountPortrait(node, pause => {
    let current = true;
    const change = (data: Record<string, chrome.storage.StorageChange>, area: string) => {
      if (area !== 'local' || !data.leoPaused) return;
      current = false;
      pause(Boolean(data.leoPaused.newValue));
    };
    chrome.storage.onChanged.addListener(change);
    void chrome.storage.local.get('leoPaused').then(prefs => {
      if (current) pause(Boolean(prefs.leoPaused));
    }).catch(() => {});
    return () => {
      current = false;
      chrome.storage.onChanged.removeListener(change);
    };
  }, bust);
}

export function leoInWindow(node: HTMLSpanElement | null) {
  return leoPortrait(node, false);
}
