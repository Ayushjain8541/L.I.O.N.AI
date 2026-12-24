import { isCompanyUen, isSimulator } from '../commitments/deposit';
import { getCommitment, mayObserve, memoryControl } from '../commitments/memory';
import { getLanguage, type Language } from '../language';
import { chooseCheck, hasAiConsent } from '../investigation/client';
import { validBill, validReference, type Bill, type KitchenPayment, type Reference } from './bill';

const prefix = 'lion:invoice:';
const maxAge = 15 * 60_000;

function invoiceKey(tab: number, url: URL) {
  return `${prefix}${tab}:${url.protocol}//${url.hostname}/*`;
}

// An exact, short-lived link across the simulator's mail and bank documents.
// Keep only a digest in trusted extension session storage, so a sleeping MV3
// worker loses neither the link nor the distinction between tabs or origins.
async function digest(fields: (string | number)[]) {
  const bytes = new TextEncoder().encode(JSON.stringify(fields));
  return btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))));
}

function fingerprint(origin: string, version: number, bill: Bill) {
  // Identify the bill independently of the destination. A change between
  // the email and bank must not break the link to the same instalment.
  return digest([origin, version, bill.activity, bill.milestone, bill.projectRef, bill.invoice, bill.amountSgd]);
}

function kitchen(origin: string, version: number, ref: Reference) {
  return digest([origin, version, ref.projectRef, ref.amountSgd]);
}

function appliance(origin: string, version: number, ref: Reference) {
  return digest([origin, version, 'appliances', ref.projectRef, ref.invoice, ref.amountSgd, ref.businessUen]);
}

async function observe(key: string, origin: string, bill?: Bill, order?: Reference) {
  await chrome.storage.session.remove(key);
  if (!bill || !validBill(bill) || !await mayObserve(origin)) return;
  const { enabled, version } = await memoryControl();
  if (!enabled) return;
  const pair = order && validReference(order) && order.projectRef === bill.projectRef &&
    order.amountSgd === bill.amountSgd && order.invoice !== bill.invoice;
  const evidence = {
    digest: await fingerprint(origin, version, bill), at: Date.now(),
    kitchen: pair ? await kitchen(origin, version, bill) : undefined,
    order: pair ? await appliance(origin, version, order) : undefined,
  };
  await chrome.storage.session.set({ [key]: evidence });
}

export type PaymentDecision =
  | { outcome: 'quiet' | 'unlinked' }
  | { outcome: 'clarify'; language: Language }
  | { outcome: 'cancel'; expected: string; corrected: boolean; language: Language };

async function assessKitchen(
  tab: number, origin: string, payment: KitchenPayment, stage: 'review' | 'submit',
  signal?: AbortSignal,
): Promise<PaymentDecision | undefined> {
  if (!validReference(payment) || !await mayObserve(origin)) return;
  // A hypothesis only. A matching final invoice digest is still required.
  const bill: Bill = { ...payment, activity: 'kitchen-renovation', milestone: 'final-instalment' };
  const { enabled, version } = await memoryControl();
  if (!enabled) return { outcome: 'quiet' };
  const key = invoiceKey(tab, new URL(origin));
  const evidence = (await chrome.storage.session.get(key))[key] as { kitchen?: string; order?: string; at: number } | undefined;
  if (!evidence?.kitchen || !evidence.order || evidence.at > Date.now() || Date.now() - evidence.at > maxAge ||
      evidence.kitchen !== await kitchen(origin, version, payment)) return assessInstalment(tab, origin, bill, stage);
  // Order numbers are distinct from the final invoice. Independently check
  // the seller too. Neither the due label nor a model choice can link it.
  const matchesOrder = async () => evidence.order === await appliance(origin, version, payment);
  if (stage === 'submit' || !signal || !await hasAiConsent()) {
    if (await matchesOrder()) return { outcome: 'quiet' };
    return assessInstalment(tab, origin, bill, stage);
  }
  const job = await getCommitment(origin, payment.projectRef);
  if (job?.confidence !== 'user-confirmed' || job.amountSgd !== payment.amountSgd ||
      job.businessUen === payment.businessUen) return { outcome: 'quiet' };
  const choice = await chooseCheck({
    kind: 'competing-payments', invoice: payment.due, available: 'both',
  }, signal);
  if (!choice) return;
  if (choice.check === 'clarify') return { outcome: 'clarify', language: await getLanguage() };
  if (choice.check === 'compare-instalment') {
    return await choice.read(() => assessInstalment(tab, origin, bill, 'review')) ?? undefined;
  }
  if (choice.check === 'compare-order' && await choice.read(matchesOrder)) return { outcome: 'quiet' };
  return { outcome: 'unlinked' };
}

// Re-read the local facts on every submission. Merely reviewing the bill
// can surface uncertainty, but can never produce a cancellation decision.
export async function assessInstalment(
  tab: number, origin: string, bill: Bill, stage: 'review' | 'submit',
): Promise<PaymentDecision | undefined> {
  if (!bill || !validBill(bill) || !await mayObserve(origin)) return;
  const { enabled, version } = await memoryControl();
  if (!enabled) return { outcome: 'quiet' };
  const key = invoiceKey(tab, new URL(origin));
  const evidence = (await chrome.storage.session.get(key))[key] as { digest: string; at: number } | undefined;
  const linked = evidence && evidence.at <= Date.now() && Date.now() - evidence.at <= maxAge &&
    evidence.digest === await fingerprint(origin, version, bill);
  if (stage === 'review' && linked) return { outcome: 'quiet' };
  const language = await getLanguage();
  if (!await mayObserve(origin)) return;
  const job = await getCommitment(origin, bill.projectRef);
  if (job?.confidence !== 'user-confirmed' || job.activity !== bill.activity ||
      job.milestone !== bill.milestone || job.amountSgd !== bill.amountSgd ||
      !isCompanyUen(job.businessUen) || job.businessUen === bill.businessUen) return { outcome: 'quiet' };
  if (!linked) return { outcome: 'unlinked' };
  return { outcome: 'cancel', expected: job.businessUen, corrected: job.provenance === 'user-correction', language };
}

export function registerPayments() {
  const pending = new Map<string, AbortController>();
  // Order invoice writes, invalidation and the next document's lookup even
  // when Chrome navigates before the storage operation has completed.
  let writes = Promise.resolve();
  function queue(write: () => Promise<void>) {
    writes = writes.then(write).catch(() => {});
  }
  function clear(matches: (key: string) => boolean) {
    queue(async () => {
      const keys = await chrome.storage.session.getKeys();
      const removed = keys.filter(key => key.startsWith(prefix) && matches(key));
      if (removed.length) await chrome.storage.session.remove(removed);
    });
  }
  chrome.tabs.onRemoved.addListener(tab => clear(key => key.startsWith(`${prefix}${tab}:`)));
  chrome.permissions.onRemoved.addListener(change => {
    const { origins } = change;
    if (origins?.length) clear(key => origins.some(pattern => key.endsWith(`:${pattern}`)));
  });
  chrome.runtime.onMessage.addListener((message, sender, respond) => {
    if (!['lion:invoice', 'lion:payment', 'lion:review', 'lion:abort-review'].includes(message?.type)) return;
    if (sender.id !== chrome.runtime.id || sender.frameId !== 0 || !sender.url || sender.tab?.id == null) return;
    const url = new URL(sender.url);
    if (!isSimulator(url)) return;
    const tab = sender.tab.id;
    const document = sender.documentId;
    if (message.type === 'lion:abort-review') {
      if (document) pending.get(document)?.abort();
      return;
    }
    if (message.type === 'lion:invoice' && url.pathname === '/invoice') {
      queue(() => observe(invoiceKey(tab, url), url.origin, message.bill, message.order));
      void writes.then(() => respond());
    } else if (message.type !== 'lion:invoice' && url.pathname === '/review') {
      const stage = message.type === 'lion:payment' ? 'submit' : 'review';
      const controller = stage === 'review' && message.investigate && document ? new AbortController() : undefined;
      if (controller && document) pending.set(document, controller);
      const signal = controller && AbortSignal.any([controller.signal, AbortSignal.timeout(1_900)]);
      void writes.then(() => message.bill?.activity === 'kitchen'
        ? assessKitchen(tab, url.origin, message.bill, stage, signal)
        : assessInstalment(tab, url.origin, message.bill, stage)
      ).then(respond, () => respond()).finally(() => {
        if (document && pending.get(document) === controller) pending.delete(document);
      });
    } else return;
    return true;
  });
}
