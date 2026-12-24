import { boundedResponse } from '@lion/investigation';
import { price } from '../commitments/deposit';
import type { KitchenPayment } from './bill';

export type Purchase = 'instalment' | 'order';

// Only these two linked, public, human-readable practice documents at the
// granted simulator origin. Neither the page nor the agent supplies the URL.
export async function readInvoice(origin: string, payment: KitchenPayment, name: Purchase, signal?: AbortSignal) {
  const deadline = AbortSignal.timeout(350);
  try {
    const response = await fetch(`${origin}/references/${name}`, {
      credentials: 'omit', cache: 'no-store', redirect: 'error', referrerPolicy: 'no-referrer',
      signal: signal ? AbortSignal.any([signal, deadline]) : deadline,
    });
    if (!response.ok || !response.headers.get('content-type')?.startsWith('text/plain')) return;
    const rows = (await boundedResponse(response, 512).text()).split('\n');
    const title = name === 'order' ? 'Appliance delivery note · 电器送货单' : 'Handover certificate · 交接单';
    if (rows.length !== 6 || rows[1] !== title || rows[2] !== `Project · 项目: ${payment.projectRef}` ||
        rows[3] !== `Payment · 付款编号: ${payment.paymentRef}` ||
        price(rows[5]?.match(/^Amount · 金额: (.+)$/)?.[1] ?? '') !== payment.amountSgd) return;
    return rows[4]?.match(/^Invoice · 发票编号: (INV-\d{4}-\d{2})$/)?.[1];
  } catch {
    return;
  }
}
