import { element, explanation, warningDialog } from '../dialog';
import type { Language } from '../language';
import { warningText } from './copy';
import type { Concern } from './observe';

interface Pause {
  discard(): void;
  resume(): void;
}

export function showWarning(concern: Concern | 'unknown', pause?: Pause) {
  let closed = false;
  let remove: (() => void) | undefined;
  function close() {
    if (closed) return;
    closed = true;
    remove?.();
    pause?.discard();
  }
  // The capture listener has already held the attempt. A delayed language
  // lookup cannot bring back a dismissed or revoked warning.
  void chrome.runtime.sendMessage({ type: 'lion:language' }).catch(() => 'en').then((saved) => {
    if (!closed) remove = render(saved === 'zh-Hans' ? saved : 'en', concern, close, pause);
  });
  return close;
}

function render(language: Language, concern: Concern | 'unknown', close: () => void, pause?: Pause) {
  const copy = warningText(language, concern, !!pause);
  const { dialog, title, advice, show, close: remove } = warningDialog(language);
  title.textContent = copy.title;
  advice.textContent = copy.advice;

  const leave = element('button', copy.leave);
  leave.autofocus = true;
  leave.className = 'primary';
  leave.onclick = (event) => {
    if (event.isTrusted) location.replace('about:blank');
  };
  const secondary = element('div');
  const { why, reason } = explanation(copy.why, copy.reason);
  const dismiss = element('button', copy.dismiss);
  dismiss.onclick = close;
  secondary.append(why, dismiss);
  dialog.oncancel = close;
  dialog.onkeydown = (event) => {
    if (event.key === 'Escape') close();
  };
  dialog.append(leave, secondary, reason);
  if (pause) {
    const options = element('details');
    const label = element('label', copy.acknowledge);
    const acknowledge = element('input');
    acknowledge.type = 'checkbox';
    label.prepend(acknowledge);
    const resume = element('button', copy.resume);
    resume.disabled = true;
    acknowledge.onchange = (event) => {
      if (event.isTrusted) resume.disabled = !acknowledge.checked;
    };
    resume.onclick = (event) => {
      if (!event.isTrusted || !acknowledge.checked || !dialog.open) return;
      resume.disabled = true;
      pause.resume();
    };
    options.append(element('summary', copy.options), label, resume);
    dialog.append(options);
    dialog.setAttribute('role', 'alertdialog');
    dialog.setAttribute('aria-modal', 'true');
  }
  show(!!pause);
  return remove;
}
