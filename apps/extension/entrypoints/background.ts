import { defineBackground } from 'wxt/utils/define-background';
import { syncSites } from '../registration';
import { getLanguage } from '../language';
import { registerDeposits } from '../commitments/worker';
import { registerClarifications } from '../clarification/worker';

export default defineBackground(() => {
  chrome.runtime.onMessage.addListener((message, _sender, respond) => {
    if (message?.type !== 'lion:language') return;
    void getLanguage().then(respond);
    return true;
  });
  registerDeposits();
  registerClarifications();
  // Serialize Chrome's permission events so a quick revoke always wins.
  let pending = Promise.resolve();
  function sync(change?: chrome.permissions.Permissions) {
    pending = pending.then(() => syncSites(change?.origins)).catch(() => {
      // Report actual availability via the popup's live check. Don't log URLs.
    });
  }
  chrome.runtime.onInstalled.addListener(() => sync());
  chrome.runtime.onStartup.addListener(() => sync());
  chrome.permissions.onAdded.addListener(sync);
  chrome.permissions.onRemoved.addListener(sync);
});
