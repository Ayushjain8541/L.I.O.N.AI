import { element, explanation, warningDialog } from '../dialog';
import type { Language } from '../language';
import { deliveryText } from '@lion/circle/summary';
import type { Reference } from './bill';

interface Comparison {
  expected: string;
  corrected: boolean;
  language: Language;
}

// The original click has already been spent. This dialog can only return
// to the review. A later native Pay gets its own fresh assessment.
export function checkBeforePaying(language: Language, acknowledge: () => void) {
  const zh = language === 'zh-Hans';
  const { dialog, title, advice, close, show } = warningDialog(language);
  title.textContent = zh ? '付款前请先核实' : 'Check before paying';
  title.autofocus = true;
  advice.textContent = zh
    ? '我无法核对这张账单，款项可能会付给错误的公司。请使用原合约或订单上的电话核实。'
    : 'I can’t match this bill, so you may pay the wrong company. Call the number on the original contract or order.';
  const leave = element('button', zh ? '离开付款页面' : 'Leave payment');
  leave.className = 'primary';
  leave.onclick = event => { if (event.isTrusted) location.replace('about:blank'); };
  const label = element('label', zh ? '我已自行核实收款公司。' : 'I checked the recipient independently.');
  const checked = element('input');
  checked.type = 'checkbox';
  label.prepend(checked);
  const back = element('button', zh ? '返回核对，需重新按付款' : 'Back to review — press Pay again to send');
  back.disabled = true;
  checked.onchange = event => { if (event.isTrusted) back.disabled = !checked.checked; };
  back.onclick = event => {
    if (!event.isTrusted || !dialog.open || !checked.checked) return;
    acknowledge();
    close();
  };
  dialog.oncancel = close;
  dialog.append(leave, label, back);
  show(true);
  return close;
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
  const { dialog, title, advice, show, close } = warningDialog(language);
  title.textContent = outcome;
  title.autofocus = true;
  advice.textContent = next;
  const leave = element('button', zh ? '离开付款页面' : 'Leave payment');
  leave.className = 'primary';
  leave.onclick = event => {
    if (event.isTrusted) location.replace('about:blank');
  };
  const secondary = element('div');
  const dismiss = element('button', zh ? '关闭' : 'Close');
  dialog.oncancel = close;
  dialog.onkeydown = event => {
    if (event.key === 'Escape') close();
  };
  dismiss.onclick = close;
  dialog.append(leave, secondary);
  if (comparison) {
    dialog.dataset.leoOutcome = 'cancelled';
    dialog.setAttribute('role', 'alertdialog');
    dialog.setAttribute('aria-modal', 'true');
    const { why, reason } = explanation(zh ? '为什么？' : 'Why?', comparison);
    const status = element('span');
    status.setAttribute('role', 'status');
    reason.append(status);
    for (const action of ['recovery', 'circle'] as const) {
      const help = element('button', action === 'recovery' ? (zh ? '我被骗了' : 'I’ve been scammed') :
        (zh ? '打开信任圈' : 'Open Trusted Circle'));
      help.onclick = event => {
        if (!event.isTrusted || !dialog.open || reason.hidden) return;
        void chrome.runtime.sendMessage({ type: 'lion:payment-help', action }).catch(() => {});
      };
      reason.append(help);
    }
    void notice?.catch(() => deliveryText('unknown', zh)).then(text => {
      if (text) status.append(element('br'), text);
    });
    secondary.append(why);
    dialog.append(reason);
  }
  secondary.append(dismiss);
  show(!!comparison);
  return close;
}
