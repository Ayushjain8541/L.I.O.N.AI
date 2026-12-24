import { defineBackground } from 'wxt/utils/define-background';
import { syncSites } from '../registration';
import { registerDeposits } from '../commitments/worker';

export default defineBackground(() => {
  registerDeposits();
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
