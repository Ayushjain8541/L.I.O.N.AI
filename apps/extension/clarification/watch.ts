import { isSimulator } from '../commitments/deposit';
import { offerOnClick, questionFor } from './observe';
import { clarify } from './question';
import type { JourneyContext } from './worker';

const routing = ['action', 'formaction', 'method', 'formmethod', 'target', 'formtarget', 'form'];

function changedTransfer(change: MutationRecord, current: NonNullable<ReturnType<typeof questionFor>>) {
  if (change.attributeName) {
    return routing.includes(change.attributeName) &&
      (change.target === current.button || change.target === current.button.form);
  }
  if (!current.recipient.contains(change.target)) return false;
  if (change.type === 'characterData') return true;
  const text = (nodes: NodeList) => Array.from(nodes, n => n.textContent).join('').trim();
  return text(change.addedNodes) !== text(change.removedNodes);
}

export function watchJourneys() {
  if (!isSimulator(new URL(location.href))) return;
  let close: (() => void) | undefined;
  let observer: MutationObserver | undefined;
  const scope = new AbortController();
  let expiry: number | undefined;
  function start(event: MouseEvent) {
    const offer = offerOnClick(event);
    if (offer) void chrome.runtime.sendMessage({ type: 'lion:offer', offer }).catch(() => {});
  }
  function assess(context: JourneyContext) {
    const { offer, language, version, revision, expires } = context;
    if (scope.signal.aborted || Date.now() >= expires) return;
    expiry = window.setTimeout(stop, expires - Date.now());
    async function refresh() {
      const current = await chrome.runtime.sendMessage({
        type: 'lion:still-current', version, revision,
        projectRef: offer.item === 'appliances' ? offer.projectRef : undefined,
      }).catch(() => false);
      if (!current || Date.now() >= expires) stop();
      return !scope.signal.aborted;
    }
    window.addEventListener('focus', refresh, { signal: scope.signal });
    document.addEventListener('visibilitychange', refresh, { signal: scope.signal });
    window.addEventListener('pagehide', stop, { signal: scope.signal });
    function changed(message: { type: string }) {
      if (message.type === 'lion:memory-changed') void refresh();
    }
    chrome.runtime.onMessage.addListener(changed);
    scope.signal.addEventListener('abort', () => chrome.runtime.onMessage.removeListener(changed));
    let last: ReturnType<typeof questionFor>;
    function update(changes: MutationRecord[]) {
      if (scope.signal.aborted) return;
      const next = questionFor(offer);
      // Track elements and changes. Keep recipient names, URLs and form
      // values out of stored state. Ignore unrelated page churn.
      if (!last && !next) return;
      if (next && last?.subject === next.subject && last.button === next.button &&
          last.recipient === next.recipient && !changes.some(change => changedTransfer(change, next))) return;
      last = next;
      close?.();
      close = undefined;
      if (!next) return;
      close = clarify(language, next.subject, offer.amountSgd, async answer => {
        if (answer === 'dismissed' || !await refresh()) return 'quiet';
        // Re-read the actual action before applying any relationship.
        const current = questionFor(offer);
        if (Date.now() >= expires || current?.button !== next.button || current.recipient !== next.recipient)
          return 'quiet';
        switch (answer) {
          case 'separate': return 'quiet'; // No other local finding. Disclosure checks run independently.
          case 'change': return 'ask';
          case 'refund':
          case 'unsure': return answer;
          case 'linked': return current.subject === 'bicycle' ? 'reversal' :
            context.corrected ? 'corrected-company' : 'different-company';
        }
      });
    }
    observer = new MutationObserver(update);
    observer.observe(document, {
      childList: true, subtree: true, characterData: true, attributes: true,
      attributeFilter: [...routing, 'type', 'disabled', 'hidden', 'class', 'style', 'autocomplete', 'readonly',
        'aria-label', 'aria-labelledby', 'placeholder', 'for', 'id'],
    });
    update([]);
  }
  window.addEventListener('click', start, { signal: scope.signal });
  void chrome.runtime.sendMessage({ type: 'lion:next' }).then((context?: JourneyContext) => {
    if (!context || scope.signal.aborted) return;
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => assess(context), { once: true, signal: scope.signal });
    } else assess(context);
  }, () => {});
  function stop() {
    scope.abort();
    window.clearTimeout(expiry);
    observer?.disconnect();
    observer = undefined;
    close?.();
    close = undefined;
  }
  return stop;
}
