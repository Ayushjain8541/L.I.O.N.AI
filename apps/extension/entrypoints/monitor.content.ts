import { defineContentScript } from 'wxt/utils/define-content-script';
import { visibleRequest } from '../check';
import { watchDeposit } from '../commitments/deposit';

export default defineContentScript({
  registration: 'runtime',
  noScriptStartedPostMessage: true,
  main(ctx) {
    const pattern = `${location.protocol}//${location.hostname}/*`;
    const stopDeposit = watchDeposit();
    let latest = visibleRequest();
    let frame = 0;
    function check() {
      frame = 0;
      latest = visibleRequest();
    }

    const observer = new MutationObserver(() => {
      if (!frame) frame = requestAnimationFrame(check);
    });
    observer.observe(document, {
      subtree: true, childList: true, attributes: true,
      attributeFilter: ['type', 'autocomplete', 'hidden', 'disabled', 'readonly', 'class', 'style'],
    });
    function stop() {
      stopDeposit?.();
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
