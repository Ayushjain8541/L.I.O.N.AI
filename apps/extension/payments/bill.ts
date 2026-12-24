import { isCompanyUen, price, visible, visibleFields } from '../commitments/deposit';

export interface Bill {
  activity: 'kitchen-renovation';
  milestone: 'final-instalment';
  projectRef: string;
  invoice: string;
  amountSgd: number;
  businessUen: string;
}

export function validBill(bill: Bill) {
  return bill.activity === 'kitchen-renovation' && bill.milestone === 'final-instalment' &&
    /^[A-Z]{2}-\d{4}$/.test(bill.projectRef) && /^INV-\d{4}-\d{2}$/.test(bill.invoice) &&
    Number.isInteger(bill.amountSgd) && bill.amountSgd > 0 && bill.amountSgd < 1_000_000 &&
    isCompanyUen(bill.businessUen);
}

export function readBill(container: Element | null): Bill | undefined {
  if (!container) return;
  const field = visibleFields(container);
  if (!['Kitchen renovation', '厨房装修'].includes(field('Project', '项目')) ||
      !['Final instalment', '尾款'].includes(field('Milestone', '付款阶段'))) return;
  const bill: Bill = {
    activity: 'kitchen-renovation', milestone: 'final-instalment',
    projectRef: field('Project reference', '项目编号'),
    invoice: field('Invoice', '发票编号'),
    amountSgd: price(field('Amount', '金额')),
    businessUen: field('UEN'),
  };
  if (validBill(bill)) return bill;
}

export function isReview(form: HTMLFormElement) {
  if (!form.matches('main form') || !['Review payment', '核对付款资料'].includes(visible(form.querySelector('h1')))) return false;
  const field = visibleFields(form);
  return ['Kitchen renovation', '厨房装修'].includes(field('Project', '项目')) &&
    ['Final instalment', '尾款'].includes(field('Milestone', '付款阶段'));
}

export function readPayment(form: HTMLFormElement, submitter: HTMLElement | null) {
  if (!isReview(form) || !(submitter instanceof HTMLButtonElement) || submitter.type !== 'submit' || submitter.form !== form ||
      submitter.matches('[formaction],[formmethod],[formtarget],[formenctype],:disabled') ||
      form.method !== 'post' || form.target || form.enctype !== 'application/x-www-form-urlencoded' ||
      !URL.canParse(form.action)) return;
  const action = new URL(form.action);
  if (action.origin !== location.origin || action.pathname !== '/transfer') return;
  const bill = readBill(form);
  if (!bill) return;
  const amount = `S$${bill.amountSgd.toLocaleString('en-SG')}`;
  if ([`Pay ${amount}`, `支付 ${amount}`].includes(visible(submitter))) return bill;
}
