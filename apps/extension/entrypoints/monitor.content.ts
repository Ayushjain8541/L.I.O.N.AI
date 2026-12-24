import { defineContentScript } from 'wxt/utils/define-content-script';
import { visibleRequest } from '../check';
import { protectDisclosures } from '../disclosure/protect';
import { watchDeposit } from '../commitments/deposit';
import { watchJourneys } from '../clarification/watch';
import { protectPayment } from '../payments/protect';

export default defineContentScript({
  registration: 'runtime',
  noScriptStartedPostMessage: true,
  main(ctx) {
    const pattern = `${location.protocol}//${location.hostname}/*`;
    const disclosures = protectDisclosures();
    const stopDeposit = watchDeposit();
    const stopJourneys = watchJourneys();
    const payment = protectPayment();
    let latest = visibleRequest();
    let frame = 0;
    function check() {
      frame = 0;
      latest = visibleRequest();
      disclosures.check();
      payment?.check?.();
    }

    const observer = new MutationObserver(() => {
      if (!frame) frame = requestAnimationFrame(check);
    });
    observer.observe(document, {
      subtree: true, childList: true, attributes: true, characterData: true,
      attributeFilter: ['type', 'autocomplete', 'hidden', 'disabled', 'readonly', 'class', 'style',
        'aria-label', 'aria-labelledby', 'placeholder', 'for', 'id', 'form', 'action', 'formaction'],
    });
    function stop() {
      disclosures.stop();
      stopDeposit?.();
      stopJourneys?.();
      payment?.stop();
      observer.disconnect();
      cancelAnimationFrame(frame);
      chrome.runtime.onMessage.removeListener(receive);
    }
    function receive(message: { type: string; removed?: string[] }, _: chrome.runtime.MessageSender, respond: (value: unknown) => void) {
      if (message.type === 'lion:revoke' && message.removed?.includes(pattern)) stop();
      if (message.type === 'lion:request') respond(frame ? visibleRequest() : latest);
    }
    chrome.runtime.onMessage.addListener(receive);
    ctx.onInvalidated(stop);
  },
});
