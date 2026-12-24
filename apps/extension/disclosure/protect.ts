import { destination, highRisk, observeDisclosure, type DisclosureObservation } from './observe';
import { showWarning } from './warning';

// A local consumer can record what was observed. A pause applies only to
// the native submission; it is never proof that no information escaped.
export interface DisclosureEvent {
  request: DisclosureObservation;
  outcome: 'requested' | 'attempted' | 'paused' | 'unknown';
}

export function protectDisclosures(onEvent?: (event: DisclosureEvent) => void) {
  let seen = new Set<string>();
  let displayed: string | undefined;
  let close: (() => void) | undefined;
  let paused: { unchanged: () => boolean } | undefined;
  let release: { form: HTMLFormElement; submitter: HTMLElement | null; used: boolean } | undefined;
  let uncertain = false;

  function check() {
    if (paused?.unchanged()) return;
    if (paused) invalidate();
    const current = new Set<string>();
    const changes: DisclosureObservation[] = [];
    for (const form of Array.from(document.forms)) {
      const request = observeDisclosure(form);
      if (!request) continue;
      const key = JSON.stringify(request);
      if (!seen.has(key) && !current.has(key)) changes.push(request);
      current.add(key);
    }
    seen = current;
    const next = changes.find((item) => highRisk(item.concern)) ?? changes.find((item) => item.concern);
    if (next?.concern || (displayed && !seen.has(displayed))) {
      close?.();
      uncertain = false;
      displayed = JSON.stringify(next);
      close = next?.concern ? showWarning(next.concern) : undefined;
    }
    for (const request of changes) onEvent?.({ request, outcome: 'requested' });
  }

  function remember(form: HTMLFormElement) {
    displayed = JSON.stringify(observeDisclosure(form));
    if (displayed) seen.add(displayed);
  }

  function invalidate() {
    if (displayed) seen.delete(displayed);
    displayed = undefined;
    uncertain = false;
    close?.();
  }

  function submit(event: SubmitEvent) {
    if (!event.isTrusted || !event.cancelable || event.defaultPrevented ||
        !(event.target instanceof HTMLFormElement)) return;
    const form = event.target;
    const { submitter } = event;
    // Reassess in capture, even if the observer has not yet seen the fields.
    const request = observeDisclosure(form, submitter);
    if (release?.form === form && release.submitter === submitter && !release.used) {
      release.used = true;
      if (request) onEvent?.({ request, outcome: 'attempted' });
      return;
    }
    if (!request) return;
    if (!request.destination || !highRisk(request.concern)) {
      onEvent?.({ request, outcome: request.destination ? 'attempted' : 'unknown' });
      return;
    }
    event.preventDefault();
    event.stopImmediatePropagation();
    if (paused) return;
    close?.();
    const signature = JSON.stringify(request);
    remember(form);
    // This value lives only in the active pause, never in history or messages.
    // Relative actions can change via <base> or history.pushState.
    const resolved = destination(form, submitter)?.href;
    const routing = new MutationObserver(() => {
      invalidate();
      check();
    });
    routing.observe(form, { attributeFilter: ['action', 'method', 'target', 'enctype'] });
    if (submitter) routing.observe(submitter, {
      attributeFilter: ['formaction', 'formmethod', 'formtarget', 'formenctype', 'form', 'type', 'disabled'],
    });
    const unchanged = () => document.contains(form) &&
      (!submitter || ((submitter instanceof HTMLInputElement || submitter instanceof HTMLButtonElement) &&
        submitter.form === form && !submitter.matches(':disabled'))) &&
      !routing.takeRecords().length && destination(form, submitter)?.href === resolved &&
      JSON.stringify(observeDisclosure(form, submitter)) === signature;
    paused = { unchanged };
    uncertain = false;
    close = showWarning(request.concern, {
      discard: () => {
        routing.disconnect();
        paused = undefined;
        close = undefined;
      },
      resume: () => {
        if (!unchanged()) {
          invalidate();
          check();
          return;
        }
        // Only the synchronous submit from this requestSubmit may pass. Chrome
        // still runs constraint validation and honours the original submitter.
        release = { form, submitter, used: false };
        try {
          HTMLFormElement.prototype.requestSubmit.call(form, submitter);
        } finally {
          release = undefined;
          close?.();
        }
      },
    });
    onEvent?.({ request, outcome: 'paused' });
  }

  // form.submit() skips "submit". Chrome can still signal form construction,
  // but it is too late to pause, and construction alone cannot prove delivery.
  function constructed(event: FormDataEvent) {
    if (!event.isTrusted || !(event.target instanceof HTMLFormElement) ||
        event.target === release?.form || uncertain) return;
    const request = observeDisclosure(event.target);
    if (!request || !highRisk(request.concern)) return;
    close?.();
    uncertain = true;
    remember(event.target);
    close = showWarning('unknown');
    onEvent?.({ request, outcome: 'unknown' });
  }

  function stop() {
    window.removeEventListener('submit', submit, true);
    window.removeEventListener('formdata', constructed, true);
    close?.();
    seen.clear();
  }
  window.addEventListener('submit', submit, true);
  window.addEventListener('formdata', constructed, true);
  check();
  return { check, stop };
}
