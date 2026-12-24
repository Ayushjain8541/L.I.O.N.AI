import { compareRoutine, confirmRoutine, recordDisclosure } from './memory';
import { getLanguage } from '../language';
import { validScope } from './scope';

export function registerDeliveries() {
  chrome.runtime.onMessage.addListener((message, sender, respond) => {
    if (!['lion:disclosure', 'lion:routine', 'lion:remember'].includes(message?.type) || sender.id !== chrome.runtime.id ||
        sender.frameId !== 0 || !sender.url || !sender.tab || sender.tab.incognito) return;
    const { origin, protocol, hostname } = new URL(sender.url);
    if (!['https:', 'http:'].includes(protocol)) return;
    async function handle() {
      const { origins } = await chrome.permissions.getAll();
      if (!origins?.includes(`${protocol}//${hostname}/*`)) return;
      if (message.type === 'lion:disclosure') {
        const { categories, outcome } = message;
        if (!Array.isArray(categories) || !categories.length || categories.length > 7 ||
            !categories.every(c => ['bank-account', 'bank-password', 'bank-code', 'address', 'email', 'phone', 'otp'].includes(c)) ||
            !['requested', 'attempted', 'paused', 'unknown'].includes(outcome)) return;
        return recordDisclosure(origin, categories, outcome);
      }
      if (!validScope(message.scope)) return;
      if (message.type === 'lion:remember') return confirmRoutine(origin, message.scope, message.version);
      const question = await compareRoutine(origin, message.scope).catch(() => ({ version: null }));
      if ('quietUntil' in question) return question;
      return { ...question, language: await getLanguage() };
    }
    void handle().then(respond, () => respond());
    return true;
  });
}
