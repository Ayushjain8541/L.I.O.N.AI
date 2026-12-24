import css from '../disclosure/warning.css?inline';
import icon from '../assets/icon.svg?inline';
import type { Language } from '../language';
import { deliveryText } from '@lion/circle/summary';
import type { Reference } from './bill';

function element<K extends keyof HTMLElementTagNameMap>(tag: K, text?: string) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  return node;
}

interface Comparison {
  expected: string;
  corrected: boolean;
  language: Language;
}

export function showIncomplete(language: Language) {
  const zh = language === 'zh-Hans';
  return render(language,
    zh ? '我未能完成付款核对' : 'I couldn’t finish checking this payment',
    zh ? '请先查看银行记录，再拨打原合约上的电话核实。' :
      'Check your bank records before trying again. Call the number on your original contract.');
}

export function showUnknown(language: Language) {
  const zh = language === 'zh-Hans';
  return render(language,
    zh ? '我无法确定款项是否已汇出' : 'I can’t tell if money was sent',
    zh ? '再次付款前，请先致电银行，核对转账记录。' :
      'Call your bank to check the transfer before paying again.');
}

export function showStop(bill: Reference, { expected, corrected, language }: Comparison, notice: Promise<string | void>) {
  const zh = language === 'zh-Hans';
  const amount = `S$${bill.amountSgd.toLocaleString('en-SG')}`;
  return render(language,
    zh ? '已停止付款。款项没有汇出。' : 'Payment stopped. No money was sent.',
    zh ? `这笔 ${amount} 的收款公司和您${corrected ? '确认的公司' : '之前付款的公司'}不同。请拨打原合约上的电话号码，联系承包商。` :
      `This ${amount} would go to a different company from the one you ${corrected ? 'confirmed' : 'paid before'}. ` +
        'Call your contractor using the number on your original contract.',
    zh ? '这次付款已取消。离开页面或关闭提示都不会恢复付款。' +
      `您确认的收款公司编号（UEN）是 ${expected}，银行显示的是 ${bill.businessUen}。` +
      '如果承包商在电话中确认收款公司已更改，请在 L.I.O.N. 中选择「设置」→「记忆」→「更正公司」。' :
      'This payment is cancelled. Leaving the page or closing this message cannot restart it. ' +
      `You confirmed company number (UEN) ${expected} for this final instalment. The bank shows UEN ${bill.businessUen}. ` +
      'If your contractor confirms a change by phone, open L.I.O.N. → Settings → Memory → Correct company.',
    notice);
}

export function showUncertain(competing = false) {
  let active = true;
  let close: (() => void) | undefined;
  void chrome.runtime.sendMessage({ type: 'lion:language' }).catch(() => 'en').then(saved => {
    if (!active) return;
    const zh = saved === 'zh-Hans';
    const advice = competing
      ? (zh ? '付款前，请对照电器订单和原装修合约，核对发票编号及收款公司。' :
          'Before paying, check the invoice number and recipient against your appliance order and original contract.')
      : (zh ? '请先拨打原合约上的电话号码，向承包商核对收款公司。' :
          'Before paying, call the number on your original contract to check who will receive the money.');
    close = render(zh ? 'zh-Hans' : 'en',
      zh ? '我无法核对这笔付款' : 'I can’t check this payment',
      advice);
  });
  return () => {
    active = false;
    close?.();
  };
}

function render(language: Language, outcome: string, next: string, comparison?: string, notice?: Promise<string | void>) {
  const zh = language === 'zh-Hans';
  const host = document.createElement('div');
  const root = host.attachShadow({ mode: 'closed' });
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(css);
  root.adoptedStyleSheets = [sheet];
  const dialog = document.createElement('dialog');
  dialog.lang = language;
  const brand = element('header', 'L.I.O.N.');
  const logo = element('img');
  logo.src = icon;
  logo.alt = '';
  brand.prepend(logo);
  const title = element('h2', outcome);
  title.id = 'outcome';
  title.tabIndex = -1;
  title.autofocus = true;
  dialog.setAttribute('aria-labelledby', title.id);
  const advice = element('p', next);
  advice.id = 'advice';
  dialog.setAttribute('aria-describedby', advice.id);
  const leave = element('button', zh ? '离开付款页面' : 'Leave payment');
  leave.className = 'primary';
  leave.onclick = event => {
    if (event.isTrusted) location.replace('about:blank');
  };
  const secondary = element('div');
  const dismiss = element('button', zh ? '关闭' : 'Close');
  function close() {
    dialog.close();
    host.remove();
  }
  dialog.oncancel = close;
  dialog.onkeydown = event => {
    if (event.key === 'Escape') close();
  };
  dismiss.onclick = close;
  dialog.append(brand, title, advice, leave, secondary);
  if (comparison) {
    dialog.setAttribute('role', 'alertdialog');
    dialog.setAttribute('aria-modal', 'true');
    const why = element('button', zh ? '为什么？' : 'Why?');
    const reason = element('p', comparison);
    const status = element('span');
    status.setAttribute('role', 'status');
    reason.append(status);
    void notice?.catch(() => deliveryText('unknown', zh)).then(text => {
      if (text) status.append(element('br'), text);
    });
    reason.id = 'reason';
    reason.hidden = true;
    why.setAttribute('aria-controls', reason.id);
    why.setAttribute('aria-expanded', 'false');
    why.onclick = () => {
      reason.hidden = !reason.hidden;
      why.setAttribute('aria-expanded', String(!reason.hidden));
      if (!reason.hidden) reason.scrollIntoView({ block: 'nearest' });
    };
    secondary.append(why);
    dialog.append(reason);
  }
  secondary.append(dismiss);
  root.append(dialog);
  document.documentElement.append(host);
  if (comparison) dialog.showModal();
  else dialog.show();
  return close;
}
