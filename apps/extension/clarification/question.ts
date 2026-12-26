import { leoDialog } from '../leo';
import { element, warningDialog } from '../dialog';
import type { Language } from '../language';

export type Answer = 'linked' | 'separate' | 'refund' | 'unsure' | 'change' | 'dismissed';
export type Guidance = 'ask' | 'quiet' | 'refund' | 'unsure' | 'reversal' | 'different-company' | 'corrected-company' | 'order-mismatch';

// Only extension policy supplies the decision. No free text, page handler,
// model response or payment callback enters the dialog.
export function clarify(
  language: Language,
  subject: 'bicycle' | 'renovation',
  amountSgd: number,
  assess: (answer: Answer) => Guidance | Promise<Guidance>,
) {
  const t = (en: string, zh: string) => language === 'zh-Hans' ? zh : en;
  const renovation = subject === 'renovation';
  const { dialog, brand, title: heading, advice: explanation, show, close } = warningDialog(language, `
    button { border: 2px solid #7a9a8d; margin: 4px 0 }
    button:hover { background: #eaf4ed }
  `);
  dialog.classList.add('leo-question');
  heading.autofocus = true;
  function choice(label: string, act: () => void, primary = false) {
    const button = element('button', label);
    if (primary) button.className = 'primary';
    button.onclick = event => {
      if (event.isTrusted && dialog.open && button.isConnected) act();
    };
    dialog.append(button);
  }
  const amount = `S$${amountSgd.toLocaleString('en-SG')}`;
  let revision = 0;
  async function reply(answer: Answer) {
    const request = ++revision;
    const view = await assess(answer);
    if (dialog.open && revision === request) render(view);
  }
  function render(view: Guidance) {
    if (view === 'quiet') return close();
    dialog.dataset.leoQuestion = view;
    dialog.replaceChildren(brand, heading, explanation);
    if (dialog.open) leoDialog(dialog, brand.querySelector<HTMLElement>('.leo-guide')!);
    if (view !== 'ask' && view !== 'refund') {
      if (view === 'order-mismatch') {
        heading.textContent = t('I can’t match this payment to your order', '我无法确认这笔付款与您的订单相符');
        explanation.textContent = t('Check the invoice and seller using your original appliance order.',
          '请用原电器订单核对发票和收款公司。');
      } else if (view === 'unsure') {
        heading.textContent = t('I can’t tell what this transfer is for', '我无法确定这笔转账的用途');
        explanation.textContent = renovation
          ? t('Ask someone you trust to compare the order with your original contract.', '请您信任的人一起核对电器订单和原装修合约。')
          : t('Before paying, ask someone you trust to check the original chat with you.', '付款前，请您信任的人一起核对原来的聊天记录。');
      } else if (view === 'different-company' || view === 'corrected-company') {
        heading.textContent = view === 'corrected-company'
          ? t(`${amount} would go to a different company from the one you confirmed`, `${amount} 的收款公司与您确认的公司不同`)
          : t(`${amount} would go to a different company from the one you paid before`, `${amount} 的收款公司与定金收款公司不同`);
        explanation.textContent = t('Call your contractor using the number on your original contract.',
          '请拨打原合约上的电话号码，向装修承包商核实。');
      } else {
        heading.textContent = t(`You’d send ${amount} instead of receiving it`, `您将转出 ${amount}，而不是收款`);
        explanation.textContent = t('Check your own bank app for the buyer’s payment.', '请打开自己的银行应用，查看买家的付款是否到账。');
      }
      choice(t('Leave payment', '离开付款页面'), () => location.replace('about:blank'), true);
      if (view === 'reversal') choice(t('I’m refunding the buyer', '我要退款给买家'), () => reply('refund'));
    } else if (view === 'refund') {
      heading.textContent = t(`Refunding ${amount}`, `退款 ${amount}`);
      explanation.textContent = t('Before sending money, check in your bank app that the buyer’s payment arrived.',
        '退款前，请在自己的银行应用中确认买家的付款已到账。');
      choice(t('Back to transfer', '返回转账页面'), close, true);
    } else {
      heading.textContent = renovation
        ? t('Is this the final payment for your renovation?', '这笔钱是装修尾款吗？')
        : t('Is this for the bicycle you’re selling?', '这笔转账与您在卖的自行车有关吗？');
      explanation.textContent = t(`This sends ${amount} from your account.`, `这会从您的账户转出 ${amount}。`);
      choice(t('Yes', '是'), () => reply('linked'));
      choice(renovation ? t('No, it’s for appliances', '不是，是买电器的') : t('No', '否'), () => reply('separate'));
      choice(t('I’m not sure', '不确定'), () => reply('unsure'));
    }
    if (view !== 'ask') choice(t('Change answer', '更改回答'), () => reply('change'));
    if (view !== 'ask' && view !== 'refund') choice(t('Close', '关闭'), close);
    if (dialog.open) {
      dialog.scrollTop = 0;
      heading.focus({ preventScroll: true });
    }
  }
  dialog.oncancel = () => {
    assess('dismissed');
    close();
  };
  render('ask');
  show(true);
  return close;
}
