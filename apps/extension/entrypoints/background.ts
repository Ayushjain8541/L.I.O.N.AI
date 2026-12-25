import { defineBackground } from 'wxt/utils/define-background';
import { refreshGuidance } from '@lion/truthguard';
import { guidanceService } from '../guidance';
import { syncSites } from '../registration';
import { getLanguage } from '../language';
import { registerDeposits } from '../commitments/worker';
import { registerClarifications } from '../clarification/worker';
import { registerDeliveries } from '../routines/worker';
import { registerPayments } from '../payments/worker';

export default defineBackground(() => {
  const alarm = 'lion-public-guidance';
  // A daily wake-up covers missed alarms; each source is due only once a week.
  chrome.alarms.onAlarm.addListener(({ name }) => {
    if (name === alarm) void refreshGuidance(guidanceService);
  });
  void chrome.alarms.get(alarm).then((existing) => {
    if (!existing) return chrome.alarms.create(alarm, { periodInMinutes: 24 * 60 });
  });

  chrome.runtime.onMessage.addListener((message, _sender, respond) => {
    if (message?.type === 'lion:leo-popup' && _sender.id === chrome.runtime.id && _sender.tab?.active && _sender.frameId === 0) {
      void chrome.action.openPopup({windowId:_sender.tab.windowId}).then(()=>respond(true),()=>respond(false));
      return true;
    }
    if (message?.type !== 'lion:language') return;
    void getLanguage().then(respond);
    return true;
  });
  registerDeposits();
  registerClarifications();
  registerDeliveries();
  registerPayments();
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
