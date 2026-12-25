import { leoDialog } from './leo';
import css from './disclosure/warning.css?inline';
import type { Language } from './language';

export function element<K extends keyof HTMLElementTagNameMap>(tag: K, text?: string) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  return node;
}

// Shared presentation only. Each caller owns dismissal and all actions.
export function warningDialog(language: Language, extraCss = '') {
  const host = element('div');
  const root = host.attachShadow({ mode: 'closed' });
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(css + extraCss);
  root.adoptedStyleSheets = [sheet];
  const dialog = element('dialog');
  dialog.lang = language;
  const brand = element('header', 'L.I.O.N.');
  const logo = element('span');
  logo.className = 'leo-guide';
  logo.setAttribute('aria-hidden','true');
  brand.prepend(logo);
  const title = element('h2');
  title.id = 'title';
  title.tabIndex = -1;
  const advice = element('p');
  advice.id = 'advice';
  dialog.setAttribute('aria-labelledby', title.id);
  dialog.setAttribute('aria-describedby', advice.id);
  dialog.append(brand, title, advice);
  root.append(dialog);
  function show(modal: boolean) {
    document.documentElement.append(host);
    if (modal) dialog.showModal();
    else dialog.show();
    leoDialog(dialog,logo);
    dialog.addEventListener('close',()=>leoDialog(dialog),{once:true});
  }
  function close() {
    leoDialog(dialog);
    dialog.close();
    host.remove();
  }
  return { dialog, brand, title, advice, show, close };
}

export function explanation(label: string, text: string) {
  const why = element('button', label);
  const reason = element('p', text);
  reason.id = 'reason';
  reason.hidden = true;
  why.setAttribute('aria-controls', reason.id);
  why.setAttribute('aria-expanded', 'false');
  why.onclick = () => {
    reason.hidden = !reason.hidden;
    why.setAttribute('aria-expanded', String(!reason.hidden));
    if (!reason.hidden) reason.scrollIntoView({ block: 'nearest' });
  };
  return { why, reason };
}
