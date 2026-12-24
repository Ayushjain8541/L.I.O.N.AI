import { isCompanyUen, isProjectRef, price, visible, visibleRows } from '../commitments/deposit';
import { observeDisclosure } from '../disclosure/observe';

function row(...labels: string[]) {
  const main = document.querySelector('main');
  return main ? visibleRows(main)(...labels) : null;
}

function field(...labels: string[]) {
  return visible(row(...labels));
}

export type Offer =
  | { item: 'bicycle'; expected: 'send' | 'receive'; amountSgd: number }
  | { item: 'appliances'; projectRef: string; businessUen: string; amountSgd: number };

function business() {
  const projectRef = field('Project reference', '项目编号');
  const businessUen = field('UEN');
  if (isProjectRef(projectRef) && isCompanyUen(businessUen)) return { projectRef, businessUen };
}

export function offerOnClick(event: MouseEvent): Offer | undefined {
  if (!event.isTrusted || event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey ||
      !(event.target instanceof Element)) return;
  const link = event.target.closest('a');
  if (!(link instanceof HTMLAnchorElement) || link.origin !== location.origin || link.hasAttribute('download') ||
      (link.target && link.target !== '_self') || document.querySelector('base[target]') ||
      !['Open my bank', '打开网上银行', 'Pay appliance order', '支付电器订单'].includes(visible(link))) return;
  if (['Appliance order', '电器订单'].includes(visible(document.querySelector('main h1'))) &&
      ['Kitchen appliances', '厨房电器'].includes(field('Item', '商品'))) {
    const seller = business();
    const amountSgd = price(field('Amount', '金额'));
    if (seller && amountSgd) return { item: 'appliances', ...seller, amountSgd };
    return;
  }
  const amountSgd = price(field('Agreed price', '议定价格'));
  if (!amountSgd || !['Bicycle', '自行车'].includes(field('Item', '商品'))) return;
  const message = field('You', '您');
  if (['I’ll sell you the bicycle.', '我把自行车卖给你。'].includes(message))
    return { item: 'bicycle', expected: 'receive', amountSgd };
  if (['I’ll buy your bicycle.', '我要买你的自行车。'].includes(message))
    return { item: 'bicycle', expected: 'send', amountSgd };
}

// A specific appliance purpose already resolves the ambiguity. Only a
// generic kitchen transfer to the same seller could refer to either bill.
export function questionFor(offer: Offer) {
  if (!['Review transfer', '核对转账资料'].includes(visible(document.querySelector('main h1')))) return;
  // Leave the page available for an independent warning or real pause.
  if (Array.from(document.forms).some(form => observeDisclosure(form)?.concern)) return;
  const text = field('Amount', '金额');
  const buttons = document.querySelectorAll<HTMLButtonElement>('main form button[type=submit]:enabled');
  const button = buttons[0];
  if (buttons.length !== 1 || !button?.form) return;
  if (![`Send ${text}`, `转出 ${text}`].includes(visible(button))) return;
  if (price(text) !== offer.amountSgd) return;
  const recipient = row('Recipient', '收款方');
  if (!recipient || !visible(recipient)) return;
  const purpose = field('For', '用途');
  if (offer.item === 'bicycle') {
    if (offer.expected === 'receive' && ['Bicycle', '自行车'].includes(purpose))
      return { subject: 'bicycle' as const, recipient, button };
  } else if (['Kitchen', '厨房'].includes(purpose)) {
    const seller = business();
    if (seller?.projectRef === offer.projectRef && seller.businessUen === offer.businessUen)
      return { subject: 'renovation' as const, recipient, button };
  }
}
