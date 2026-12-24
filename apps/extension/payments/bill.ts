import { isCompanyUen, isProjectRef, price, visible, visibleFields } from '../commitments/deposit';

export interface Reference {
  projectRef: string;
  invoice: string;
  amountSgd: number;
  businessUen: string;
}

export interface Bill extends Reference {
  activity: 'kitchen-renovation';
  milestone: 'final-instalment';
}

export interface KitchenPayment extends Reference {
  activity: 'kitchen';
  due: 'handover' | 'delivery' | 'unclear';
  paymentRef?: string;
}

function validRecipient(bill: Reference) {
  return isProjectRef(bill.projectRef) &&
    Number.isInteger(bill.amountSgd) && bill.amountSgd > 0 && bill.amountSgd < 1_000_000 &&
    isCompanyUen(bill.businessUen);
}

export function validReference(bill: Reference) {
  return validRecipient(bill) && /^INV-\d{4}-\d{2}$/.test(bill.invoice);
}

// A review can still show a conflicting company even when it provides no
// usable link to an invoice. Only complete invoices can establish a link.
export function validPayment(payment: Bill | KitchenPayment) {
  if (!validRecipient(payment) || (payment.invoice !== '' && !validReference(payment))) return false;
  if (payment.activity === 'kitchen') {
    return !payment.paymentRef || /^PM-\d{6}$/.test(payment.paymentRef);
  }
  return payment.activity === 'kitchen-renovation' && payment.milestone === 'final-instalment';
}

export function validBill(bill: Bill) {
  return bill.activity === 'kitchen-renovation' && bill.milestone === 'final-instalment' && validReference(bill);
}

function reference(field: ReturnType<typeof visibleFields>): Reference {
  return {
    projectRef: field('Project reference', '项目编号'),
    invoice: field('Invoice', '发票编号'),
    amountSgd: price(field('Amount', '金额')),
    businessUen: field('UEN'),
  };
}

export function readOrder(section?: Element) {
  if (!section || !['Appliance order', '电器订单'].includes(visible(section.querySelector('h2')))) return;
  const field = visibleFields(section);
  const order = reference(field);
  if (['Kitchen appliances', '厨房电器'].includes(field('Item', '商品')) && validReference(order)) return order;
}

export function readBill(container: Element | null): Bill | undefined {
  if (!container) return;
  const field = visibleFields(container);
  if (!['Kitchen renovation', '厨房装修'].includes(field('Project', '项目')) ||
      !['Final instalment', '尾款'].includes(field('Milestone', '付款阶段'))) return;
  const bill: Bill = {
    activity: 'kitchen-renovation', milestone: 'final-instalment',
    ...reference(field),
  };
  if (validBill(bill)) return bill;
  if (container instanceof HTMLFormElement && validRecipient(bill)) return { ...bill, invoice: '' };
}

function readKitchen(form: HTMLFormElement): KitchenPayment | undefined {
  const field = visibleFields(form);
  if (!['Kitchen', '厨房'].includes(field('For', '用途'))) return;
  const terms = field('Due', '付款时间');
  const due: KitchenPayment['due'] = ['At handover', '交接时'].includes(terms) ? 'handover' :
    ['On delivery', '送货时'].includes(terms) ? 'delivery' : 'unclear';
  const ref = reference(field);
  if (validReference(ref)) return { activity: 'kitchen', due, ...ref };
  // A public payment reference can be reconciled with the two linked
  // documents. Never follow arbitrary links, including same-site redirects.
  if (!validRecipient(ref)) return;
  const payment = { activity: 'kitchen' as const, due, ...ref, invoice: '' };
  const paymentRef = field('Payment reference', '付款编号');
  const links = [...form.querySelectorAll('a')];
  if (!ref.invoice && /^PM-\d{6}$/.test(paymentRef) && ['order', 'instalment'].every(name =>
    links.some(link => visible(link) && link.href === `${location.origin}/references/${name}`))) {
    return { ...payment, paymentRef };
  }
  return payment;
}

export function isReview(form: HTMLFormElement) {
  if (!form.matches('main form') || !['Review payment', '核对付款资料'].includes(visible(form.querySelector('h1')))) return false;
  const field = visibleFields(form);
  return (['Kitchen renovation', '厨房装修'].includes(field('Project', '项目')) &&
    ['Final instalment', '尾款'].includes(field('Milestone', '付款阶段'))) ||
    ['Kitchen', '厨房'].includes(field('For', '用途'));
}

export function readPayment(form: HTMLFormElement, submitter: HTMLElement | null) {
  if (!isReview(form) || !(submitter instanceof HTMLButtonElement) || submitter.type !== 'submit' || submitter.form !== form ||
      submitter.matches('[formaction],[formmethod],[formtarget],[formenctype],:disabled') ||
      form.method !== 'post' || form.target || form.enctype !== 'application/x-www-form-urlencoded' ||
      !URL.canParse(form.action)) return;
  const action = new URL(form.action);
  if (action.origin !== location.origin || action.pathname !== '/transfer') return;
  const bill = readBill(form) ?? readKitchen(form);
  if (!bill) return;
  const amount = `S$${bill.amountSgd.toLocaleString('en-SG')}`;
  if ([`Pay ${amount}`, `支付 ${amount}`].includes(visible(submitter))) return bill;
}
