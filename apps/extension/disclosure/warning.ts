import icon from '../assets/icon.svg?inline';
import css from './warning.css?inline';
import type { Language } from '../language';
import { warningText } from './copy';
import type { Concern } from './observe';

function element<K extends keyof HTMLElementTagNameMap>(tag: K, text?: string) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  return node;
}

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
  const host = element('div');
  const root = host.attachShadow({ mode: 'closed' });
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(css);
  root.adoptedStyleSheets = [sheet];

  const dialog = element('dialog');
  dialog.lang = language;
  const brand = element('header', 'L.I.O.N.');
  const logo = element('img');
  logo.src = icon;
  logo.alt = '';
  brand.prepend(logo);
  const title = element('h2', copy.title);
  title.id = 'title';
  const advice = element('p', copy.advice);
  advice.id = 'advice';
  dialog.setAttribute('aria-labelledby', title.id);
  dialog.setAttribute('aria-describedby', advice.id);

  const leave = element('button', copy.leave);
  leave.autofocus = true;
  leave.className = 'primary';
  leave.onclick = (event) => {
    if (event.isTrusted) location.replace('about:blank');
  };
  const secondary = element('div');
  const why = element('button', copy.why);
  const reason = element('p', copy.reason);
  reason.id = 'reason';
  reason.hidden = true;
  why.setAttribute('aria-controls', reason.id);
  why.setAttribute('aria-expanded', 'false');
  why.onclick = () => {
    reason.hidden = !reason.hidden;
    why.setAttribute('aria-expanded', String(!reason.hidden));
    if (!reason.hidden) reason.scrollIntoView({ block: 'nearest' });
  };
  const dismiss = element('button', copy.dismiss);
  dismiss.onclick = close;
  secondary.append(why, dismiss);
  dialog.oncancel = close;
  dialog.onkeydown = (event) => {
    if (event.key === 'Escape') close();
  };
  dialog.append(brand, title, advice, leave, secondary, reason);
  root.append(dialog);
  document.documentElement.append(host);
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
    dialog.showModal();
  } else dialog.show();
  return () => {
    dialog.close();
    host.remove();
  };
}
