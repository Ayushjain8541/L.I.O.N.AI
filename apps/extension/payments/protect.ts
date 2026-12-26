import { leoMatch } from '../leo';
import { isSimulator, visible } from '../commitments/deposit';
import { clarify } from '../clarification/question';
import { isReview, readBill, readOrder, readPayment } from './bill';
import { checkBeforePaying, showIncomplete, showStop, showUncertain, showUnknown } from './warning';
import type { Language } from '../language';
import type { PaymentDecision } from './worker';
import type { Purchase } from './documents';

const checkLimitMs = 2_500;
const reviewWaitMs = 1_800;

// Keep the review readable, but destroy the native submission and its opaque
// attempt token. This is final even if the senior later revokes site access.
function discard(form: HTMLFormElement) {
  form.querySelectorAll('input,button').forEach(control => control.remove());
  form.replaceWith(...form.childNodes);
}

function closeReview(form: HTMLFormElement, language: Language) {
  const note = document.createElement('p');
  note.lang = language;
  note.role = 'status';
  note.textContent = language === 'zh-Hans'
    ? 'L.I.O.N.：此付款页面已关闭。核实收款公司后，请在银行重新发起付款。'
    : 'L.I.O.N.: This review is closed. After checking the company, start a new payment with your bank.';
  form.querySelector('h1')?.after(note);
  discard(form);
}

function observeInvoice() {
  function capture() {
    const section = document.querySelector('main section');
    const final = ['Final invoice', '尾款发票'].includes(visible(section?.querySelector('h2') ?? null));
    const bill = final ? readBill(section) : undefined;
    const order = readOrder(document.querySelectorAll('main section')[1]);
    void chrome.runtime.sendMessage({ type: 'lion:invoice', bill, order }).catch(() => {});
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', capture, { once: true });
  else capture();
  window.addEventListener('click', capture, true);
  return {
    stop() {
      document.removeEventListener('DOMContentLoaded', capture);
      window.removeEventListener('click', capture, true);
    },
  };
}

export interface CancelledPayment {
  incidentId: string;
  at: number;
  concern: 'payment-diversion';
  action: 'transfer';
  outcome: 'cancelled';
}

export function protectPayment(onCancelled?: (incident: CancelledPayment) => Promise<string | undefined> | void):
  { check?(): void; stop(): void } | undefined {
  if (!isSimulator(new URL(location.href))) return;
  if (location.pathname === '/invoice') return observeInvoice();
  if (location.pathname !== '/review') return;

  const review = { entry: window.navigation.currentEntry?.key, openedAt: performance.timeOrigin };
  let language: Language = 'en';
  void chrome.runtime.sendMessage({ type: 'lion:language' }).then(saved => {
    if (saved === 'zh-Hans') language = saved;
  }).catch(() => {});
  let attempted: HTMLFormElement | undefined;
  let abandon: ((bypassed?: boolean) => void) | undefined;
  let activated: HTMLButtonElement | undefined;
  let release: HTMLElement | undefined;
  let close: (() => void) | undefined;
  let observed: string | undefined;
  let action: { form: HTMLFormElement; button: HTMLButtonElement; destination: string } | undefined;
  function sameAction(form: HTMLFormElement, button: HTMLElement | null) {
    return action?.form === form && action.button === button && action.destination === form.action;
  }
  let pendingReview: Promise<PaymentDecision | undefined> | undefined;
  let investigated = false;
  // A verified proposal may suggest which document to read first, only
  // for this unchanged review. It cannot change the commitment or consent.
  let tentative: Purchase | undefined;
  let acknowledgement: { scope: string; until: number } | undefined;
  let expiry: number | undefined;
  function invalidate() {
    leoMatch();
    clearTimeout(expiry);
    tentative = undefined;
    acknowledgement = undefined;
    if (pendingReview && investigated) {
      void chrome.runtime.sendMessage({ type: 'lion:abort-review' }).catch(() => {});
    }
    pendingReview = undefined;
  }
  function advise(result: PaymentDecision | undefined, bill: NonNullable<ReturnType<typeof readPayment>>) {
    if ((result?.outcome === 'quiet' || result?.outcome === 'clarify') && result.expiresAt) {
      expiry = window.setTimeout(refresh, Math.max(1, result.expiresAt - Date.now()));
    }
    if (result?.outcome === 'quiet') {
      tentative = result.tentative;
      if (result.matched && result.expiresAt && result.expiresAt > Date.now()) {
        leoMatch(result.matched);
      }
    }
    if (result?.outcome === 'clarify') {
      close = clarify(result.language, 'renovation', bill.amountSgd, async answer => {
        if (answer === 'dismissed') return 'quiet';
        const form = document.querySelector<HTMLFormElement>('main form');
        const unchanged = () => form?.isConnected && sameAction(form, form.querySelector('button')) &&
          !attempted && Date.now() < result.expiresAt &&
          JSON.stringify(readPayment(form, form.querySelector('button'))) === JSON.stringify(bill);
        if (!unchanged()) {
          refresh();
          return 'quiet';
        }
        const fresh: PaymentDecision | undefined = await chrome.runtime.sendMessage({
          type: 'lion:answer', bill, review, answer,
        }).catch(() => undefined);
        if (!unchanged() || fresh?.outcome !== 'guidance') {
          refresh();
          return 'quiet';
        }
        return fresh.view;
      });
    } else if (!result || result.outcome === 'unlinked') close = showUncertain(bill.activity === 'kitchen');
  }
  function check() {
    if (attempted || document.readyState === 'loading') return;
    const form = document.querySelector<HTMLFormElement>('main form');
    const button = form?.querySelector('button') ?? null;
    const bill = form && isReview(form) ? readPayment(form, button) : null;
    const signature = JSON.stringify(bill) ?? 'incomplete';
    if (observed === signature && (!bill || (form && sameAction(form, button)))) return;
    action = form && button ? { form, button, destination: form.action } : undefined;
    observed = signature;
    invalidate();
    close?.();
    close = undefined;
    if (bill === null) return;
    if (!bill) {
      close = showUncertain();
      return;
    }
    // One opportunity per document, regardless of churn in the visible
    // rows. All later comparisons and every submit are local.
    const investigate = bill.activity === 'kitchen' && !investigated;
    if (investigate) investigated = true;
    const pending = chrome.runtime.sendMessage({ type: 'lion:review', bill, review, investigate }).catch(() => undefined);
    pendingReview = pending;
    void pending.then(result => {
      if (pendingReview !== pending) return;
      pendingReview = undefined;
      if (attempted || observed !== signature || !form) return;
      if (!form.isConnected || !sameAction(form, button) || JSON.stringify(readPayment(form, button)) !== signature) {
        return refresh();
      }
      if (result?.outcome === 'closed') {
        attempted = form;
        closeReview(form, result.language);
      } else advise(result, bill);
    });
  }
  function refresh() {
    observed = undefined;
    check();
  }
  function changed(message: { type: string }) {
    if (message.type === 'lion:memory-changed') refresh();
  }
  function restored(event: PageTransitionEvent) {
    if (event.persisted) refresh();
  }
  // requestSubmit() alone can also produce isTrusted submit events. Bind the
  // hold to native activation of Pay (including Enter or Space), for one turn.
  function activate(event: MouseEvent) {
    if (!event.isTrusted || !(event.target instanceof Element)) return;
    activated = event.target.closest('button') ?? undefined;
    window.setTimeout(() => { activated = undefined; }, 0);
  }
  function submit(event: SubmitEvent) {
    if (!event.isTrusted || !event.cancelable || event.defaultPrevented ||
        !(event.target instanceof HTMLFormElement)) return;
    const form = event.target;
    const { submitter } = event;
    if (release && release === submitter && attempted === form) {
      release = undefined;
      return;
    }
    if (attempted && (attempted === form || isReview(form))) {
      event.preventDefault();
      event.stopImmediatePropagation();
      return;
    }
    const bill = readPayment(form, submitter ?? form.querySelector('button'));
    if (!bill) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (!event.defaultPrevented || !navigator.userActivation.isActive || !submitter || submitter !== activated) return;
    activated = undefined;
    check();
    const checked = sameAction(form, submitter) && observed === JSON.stringify(bill) ? acknowledgement : undefined;
    acknowledgement = undefined;
    clearTimeout(expiry);
    leoMatch();
    attempted = form;
    close?.();
    const deadline = performance.now() + checkLimitMs;
    const timer = window.setTimeout(incomplete, checkLimitMs);
    // A destination can change and change back between checks. Watch the
    // whole native form without inspecting any submitted values.
    const changes = new MutationObserver(incomplete);
    changes.observe(form, { attributes: true, characterData: true, childList: true, subtree: true });
    function finish() {
      changes.disconnect();
      clearTimeout(timer);
      abandon = undefined;
    }
    function cancel(bypassed = false) {
      invalidate();
      finish();
      if (!bypassed) discard(form);
    }
    function incomplete() {
      if (abandon !== cancel) return;
      cancel();
      close = showIncomplete(language);
    }
    abandon = cancel;
    async function assess() {
      const pending = bill?.activity === 'kitchen' ? pendingReview : undefined;
      // Reserve time for independent reads even if the network or worker
      // stalls. A late review must never release an already held Pay.
      const advice = pending && await new Promise<PaymentDecision | undefined>(resolve => {
        const limit = window.setTimeout(() => {
          if (pendingReview === pending) invalidate();
          resolve(undefined);
        }, reviewWaitMs);
        void pending.then(result => {
          clearTimeout(limit);
          resolve(result);
        });
      });
      if (abandon !== cancel || performance.now() >= deadline) return;
      const result: PaymentDecision | undefined = await chrome.runtime.sendMessage({
        type: 'lion:payment', bill, review, tentative: advice?.outcome === 'quiet' ? advice.tentative : tentative,
      });
      if (!pending || result?.outcome === 'cancel' || result?.outcome === 'closed' || result?.outcome === 'unlinked') return result;
      if (advice?.outcome === 'clarify') return advice;
      if (advice?.outcome === 'quiet' && result?.outcome === 'quiet') return result;
      // A failed check cannot release a held click, even when local evidence
      // would have allowed a new appliance payment.
      return;
    }
    void assess().then((result: PaymentDecision | undefined) => {
      if (abandon !== cancel) return;
      if (performance.now() >= deadline || !form.isConnected || changes.takeRecords().length ||
          JSON.stringify(bill) !== JSON.stringify(readPayment(form, submitter))) return incomplete();
      if (result?.outcome === 'closed') {
        finish();
        closeReview(form, result.language);
      } else if (result?.outcome === 'cancel') {
        cancel();
        // A single final fact, with no form, resumption handle or evidence.
        const incident: CancelledPayment = {
          incidentId: crypto.randomUUID(), at: Date.now(),
          concern: 'payment-diversion', action: 'transfer', outcome: 'cancelled',
        };
        close = showStop(bill, result, Promise.resolve().then<string | void>(() => onCancelled?.(incident)));
      } else if (result?.outcome === 'clarify') {
        // The click is spent. A reply can only give guidance. Paying will
        // require another native activation and a fresh commitment check.
        finish();
        attempted = undefined;
        advise(result, bill);
      } else if (result?.outcome === 'unlinked' && (checked?.scope !== result.scope || performance.now() >= checked.until)) {
        finish();
        attempted = undefined;
        close = checkBeforePaying(result.language, () => {
          if (form.isConnected && sameAction(form, submitter) &&
              JSON.stringify(readPayment(form, submitter)) === JSON.stringify(bill)) {
            acknowledgement = { scope: result.scope, until: performance.now() + 60_000 };
          }
        });
      } else if (result?.outcome === 'quiet' || result?.outcome === 'unlinked') {
        finish();
        // Admit only the synchronous native event for this very button.
        // Never reopen the gate while the bank response is in flight.
        release = submitter;
        try {
          HTMLFormElement.prototype.requestSubmit.call(form, submitter);
        } finally {
          release = undefined;
        }
      } else incomplete();
    }, incomplete);
  }
  // A native form.submit() skips the cancellable event. Form construction
  // alone proves neither delivery nor prevention. Invalidate any reply.
  function constructed(event: FormDataEvent) {
    const form = event.target;
    if (!event.isTrusted || !(form instanceof HTMLFormElement) ||
        (form === attempted && !abandon) || !isReview(form)) return;
    attempted = form;
    abandon?.(true);
    close?.();
    close = showUnknown(language);
  }
  const leave = () => { invalidate(); abandon?.(); };
  chrome.runtime.onMessage.addListener(changed);
  window.addEventListener('pageshow', restored);
  window.addEventListener('click', activate, true);
  window.addEventListener('pagehide', leave);
  window.addEventListener('submit', submit, true);
  window.addEventListener('formdata', constructed, true);
  document.addEventListener('DOMContentLoaded', check, { once: true });
  check();
  function stop() {
    observed = undefined;
    leave();
    chrome.runtime.onMessage.removeListener(changed);
    window.removeEventListener('pageshow', restored);
    window.removeEventListener('click', activate, true);
    window.removeEventListener('pagehide', leave);
    window.removeEventListener('formdata', constructed, true);
    document.removeEventListener('DOMContentLoaded', check);
    window.removeEventListener('submit', submit, true);
    close?.();
  }
  return { check, stop };
}
