import css from '../disclosure/warning.css?inline';
import type { Language } from '../language';
import { categoryNames } from './labels';
import type { DeliveryScope } from './scope';

export function showQuestion(language: Language, scope: DeliveryScope, confirm?: () => Promise<boolean>) {
  const zh = language === 'zh-Hans';
  const host = document.createElement('div');
  const root = host.attachShadow({ mode: 'closed' });
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(css);
  root.adoptedStyleSheets = [sheet];
  const dialog = document.createElement('dialog');
  dialog.lang = language;
  dialog.setAttribute('aria-labelledby', 'question');
  dialog.setAttribute('aria-describedby', 'scope');
  const copy = document.createElement('section');
  copy.setAttribute('role', 'status');
  const heading = document.createElement('h2');
  heading.id = 'question';
  heading.textContent = confirm ? (zh ? '要记住这个送货流程吗？' : 'Remember this delivery routine?') :
    (zh ? '请核对谁会收到您的资料' : 'Check who will receive your details');
  const details = document.createElement('p');
  details.id = 'scope';
  details.textContent = `${location.origin} · ${categoryNames(scope.categories, zh)}`;
  const explanation = document.createElement('p');
  explanation.textContent = confirm ?
    (zh ? 'L.I.O.N. 会在这台设备上记住这个流程，30 天内不再询问。不会保存您填写的内容。' :
      'L.I.O.N. can skip this question on this device for 30 days. I won’t save what you type.') :
    (zh ? '如果不确定，请先在商家的官方应用中核对订单。' : 'If unsure, check your order in the shop’s own app first.');
  const yes = document.createElement('button');
  yes.textContent = zh ? '是，记住' : 'Yes, remember';
  const dismiss = document.createElement('button');
  dismiss.textContent = confirm ? (zh ? '暂时不用' : 'Not now') : (zh ? '关闭' : 'Dismiss');
  const actions = document.createElement('div');
  if (confirm) actions.append(yes);
  actions.append(dismiss);
  dialog.append(copy, actions);
  // Leave keyboard focus in the address field as the senior types.
  dialog.open = true;
  root.append(dialog);
  document.documentElement.append(host);
  copy.append(heading, details, explanation);
  function close() {
    window.removeEventListener('keydown', escape, true);
    host.remove();
  }
  function escape(event: KeyboardEvent) {
    if (event.key === 'Escape' && event.isTrusted) close();
  }
  window.addEventListener('keydown', escape, true);
  dismiss.onclick = close;
  if (confirm) yes.onclick = async event => {
    if (!event.isTrusted || !host.isConnected) return;
    yes.disabled = true;
    if (await confirm()) return close();
    heading.textContent = zh ? '未能保存。请查看记忆设置。' : 'I couldn’t save this. Check your memory settings.';
    details.remove();
    explanation.remove();
    yes.remove();
    dismiss.textContent = zh ? '关闭' : 'Close';
    if (host.isConnected) dismiss.focus();
  };
  return close;
}
