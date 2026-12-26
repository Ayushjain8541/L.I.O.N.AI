import { defineContentScript } from 'wxt/utils/define-content-script';
import { mountLeo } from '../leo';
import { visibleRequest } from '../check';
import { protectDisclosures } from '../disclosure/protect';
import { watchRoutines } from '../routines/monitor';
import { watchDeposit } from '../commitments/deposit';
import { watchJourneys } from '../clarification/watch';
import { protectPayment } from '../payments/protect';

export default defineContentScript({
  registration: 'runtime',
  noScriptStartedPostMessage: true,
  main(ctx) {
    const pattern = `${location.protocol}//${location.hostname}/*`;
    const routines = watchRoutines();
    const disclosures = protectDisclosures(routines.onDisclosure);
    const stopDeposit = watchDeposit();
    const stopJourneys = watchJourneys();
    const payment = protectPayment(({ incidentId, at }) =>
      chrome.runtime.sendMessage({ type: 'lion:cancelled', incidentId, at }));
    let latest = visibleRequest();
    let scans = 1;
    let frame = 0;
    function check() {
      frame = 0;
      latest = visibleRequest();
      scans++;
      disclosures.check();
      routines.check();
      payment?.check?.();
    }

    const observer = new MutationObserver(() => {
      if (!frame) frame = requestAnimationFrame(check);
    });
    observer.observe(document, {
      subtree: true, childList: true, attributes: true, characterData: true,
      attributeFilter: ['type', 'autocomplete', 'hidden', 'disabled', 'readonly', 'class', 'style',
        'aria-label', 'aria-labelledby', 'placeholder', 'for', 'id', 'form', 'action', 'formaction',
        'method', 'formmethod', 'target', 'formtarget', 'enctype', 'formenctype', 'href'],
    });
    const removeLeo = mountLeo();
    function stop() {
      removeLeo();
      disclosures.stop();
      routines.stop();
      stopDeposit?.();
      stopJourneys?.();
      payment?.stop();
      observer.disconnect();
      cancelAnimationFrame(frame);
      chrome.runtime.onMessage.removeListener(receive);
    }
    function receive(message: { type: string; removed?: string[] }, _: chrome.runtime.MessageSender, respond: (value: unknown) => void) {
      if (message.type === 'lion:revoke' && message.removed?.includes(pattern)) stop();
      if (message.type === 'lion:reset-routines') routines.reset();
      if (message.type === 'lion:monitor-stats') respond({ scans });
      if (message.type === 'lion:request') respond(frame ? visibleRequest() : latest);
    }
    chrome.runtime.onMessage.addListener(receive);
    ctx.onInvalidated(stop);
  },
});
