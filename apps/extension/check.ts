import type { Site } from './site';

// Chrome copies this function into the isolated world. Never return page text or values.
export function visibleRequest() {
  const fields = Array.from(document.querySelectorAll<HTMLInputElement>('input:enabled'))
    .filter((input) => !input.readOnly && input.checkVisibility({ visibilityProperty: true, opacityProperty: true }));
  if (fields.some((input) => input.matches('[autocomplete~="one-time-code"]'))) return 'otp';
  if (fields.some((input) => input.type === 'password')) return 'password';
  if (fields.some((input) => input.type === 'tel' || input.matches('[autocomplete~="tel"]'))) return 'phone';
  if (fields.some((input) => input.type === 'email' || input.matches('[autocomplete~="email"]'))) return 'email';
  return 'unknown';
}

export type Finding = ReturnType<typeof visibleRequest> | 'unavailable';

export async function ask(site: Site): Promise<Finding> {
  try {
    if (site.monitoring) {
      const finding = await chrome.tabs.sendMessage<{ type: string }, Finding | undefined>(
        site.tabId, { type: 'lion:request' },
      );
      return finding ?? 'unavailable';
    }
    const [frame] = await chrome.scripting.executeScript({
      target: { tabId: site.tabId },
      func: visibleRequest,
    });
    return frame?.result ?? 'unavailable';
  } catch {
    // Chrome can withhold access even on an HTTP(S) URL.
    return 'unavailable';
  }
}
