import { hostedPaymentDeadlineMs } from '@lion/investigation';
import { isCompanyUen, isSimulator } from '../commitments/deposit';
import { getCommitment, mayObserve, memoryControl } from '../commitments/memory';
import { getLanguage, type Language } from '../language';
import { cancelledAlert } from './alert';
import { companionOrigin, currentPairing } from '../circle';
import { recordCancellation } from './history';
import { chooseCheck, hasAiConsent, hostedAi, recordPaymentCheck } from '../investigation/client';
import { validBill, validPayment, validReference, type Bill, type KitchenPayment, type Reference } from './bill';
import { readInvoice, type Purchase } from './documents';
import type { Answer, Guidance } from '../clarification/question';

const prefix = 'lion:invoice:';
const closedPrefix = 'lion:closed-review:';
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
    order.amountSgd === bill.amountSgd;
  const evidence = {
    digest: await fingerprint(origin, version, bill), at: Date.now(),
    kitchen: pair ? await kitchen(origin, version, bill) : undefined,
    order: pair && order.invoice !== bill.invoice ? await appliance(origin, version, order) : undefined,
  };
  await chrome.storage.session.set({ [key]: evidence });
}

export type PaymentDecision =
  | { outcome: 'quiet'; expiresAt?: number; tentative?: Purchase; matched?: Purchase }
  | { outcome: 'unlinked'; language: Language; scope: string }
  | { outcome: 'clarify'; language: Language; expiresAt: number }
  | { outcome: 'guidance'; view: Guidance }
  | { outcome: 'closed'; language: Language }
  | { outcome: 'cancel'; expected: string; corrected: boolean; language: Language };

type Evidence = { digest: string; at: number; kitchen?: string; order?: string };

// Re-read the local facts on every submission. Merely reviewing the bill
// can surface uncertainty, but can never produce a cancellation decision.
export async function assessInstalment(
  tab: number, origin: string, payment: Bill | KitchenPayment, stage: 'review' | 'submit' | 'answer',
  review: { entry?: string; openedAt: number }, signal?: AbortSignal,
  answer?: Answer, tentative?: Purchase,
): Promise<PaymentDecision | undefined> {
  if (!payment) return;
  // The instalment is only a hypothesis for a generic kitchen payment.
  // Require its exact, scoped invoice before applying the payee rule.
  const bill: Bill = payment.activity === 'kitchen'
    ? { ...payment, activity: 'kitchen-renovation', milestone: 'final-instalment' } : payment;
  if (!validPayment(payment) ||
      !review?.entry || !Number.isFinite(review.openedAt) || !await mayObserve(origin)) return;
  // Chrome keeps the same history entry key across Back and Reload. This
  // guard can only close a review; it never supplies evidence about a bill.
  const closed = `${closedPrefix}${tab}:${review.entry}`;
  const key = invoiceKey(tab, new URL(origin));
  const session = await chrome.storage.session.get([closed, key]);
  if (session[closed]) return { outcome: 'closed', language: await getLanguage() };
  const { enabled, version } = await memoryControl();
  if (!enabled) return { outcome: 'quiet' };
  const language = await getLanguage();
  if (!await mayObserve(origin)) return;
  const job = await getCommitment(origin, bill.projectRef);
  if (job?.confidence !== 'user-confirmed' || job.activity !== bill.activity ||
      job.milestone !== bill.milestone || job.amountSgd !== bill.amountSgd ||
      !isCompanyUen(job.businessUen)) return { outcome: 'quiet' };
  // A correction applies only to a new payment. This includes the case
  // where a submission from the previous review was waiting for the worker.
  if (job.provenance === 'user-correction' && review.openedAt <= job.confirmedAt) {
    await chrome.storage.session.set({ [closed]: true });
    return { outcome: 'closed', language };
  }
  const sameRecipient = job.businessUen === bill.businessUen;
  const evidence = session[key] as Evidence | undefined;
  const expiresAt = Math.min(job.expiresAt, (evidence?.at ?? 0) + maxAge);
  const fresh = evidence && evidence.at <= Date.now() && Date.now() < expiresAt;
  const insufficient = sameRecipient && payment.activity !== 'kitchen' ? { outcome: 'quiet' } as const : {
    outcome: 'unlinked', language, scope: await digest([version, job.revision, fresh ? evidence.at : 0, JSON.stringify(payment)]),
  } as const;
  if (!fresh) return insufficient;
  const competing = payment.activity === 'kitchen' && evidence.kitchen === await kitchen(origin, version, payment);
  if (competing && !evidence.order) return insufficient; // A shared invoice cannot distinguish the purchases.
  const matches = async (name: Purchase, invoice: string) => name === 'order'
    ? competing && evidence.order === await appliance(origin, version, { ...payment, invoice })
    : evidence.digest === await fingerprint(origin, version, { ...bill, invoice });
  let purchase: Purchase | undefined;
  let proposal: Purchase | undefined;
  if (payment.invoice) {
    // Exhaust the already visible exact links before considering any read.
    if (await matches('instalment', payment.invoice)) purchase = 'instalment';
    else if (await matches('order', payment.invoice)) purchase = 'order';
  } else if (payment.activity === 'kitchen' && payment.paymentRef && competing && evidence.order) {
    const read = async (name: Purchase) => {
      const invoice = await readInvoice(origin, payment, name, signal);
      return invoice && await matches(name, invoice) ? name : undefined;
    };
    if (stage === 'answer') {
      if (answer === 'separate' || answer === 'linked') {
        purchase = await read(answer === 'separate' ? 'order' : 'instalment');
      }
    } else if (stage === 'review' && signal && !sameRecipient && await hasAiConsent()) {
      const choice = await chooseCheck({
        kind: 'competing-payments', invoice: payment.due, available: 'both',
      }, signal);
      if (!choice || signal.aborted || !await current()) return;
      if (choice.check === 'clarify') return { outcome: 'clarify', language, expiresAt };
      purchase = await choice.read(name => name === 'compare-order' ? read('order') :
        name === 'compare-instalment' ? read('instalment') : Promise.resolve(undefined)) ?? undefined;
      if (purchase && choice.proposal === purchase) proposal = purchase;
    } else if (stage === 'submit' || sameRecipient) {
      // The tentative memory only orders reads. Reconcile both documents
      // independently at Pay. Conflicting exact links cannot authorise it.
      const first = tentative === 'order' ? 'order' : 'instalment';
      const [a, b] = await Promise.all([read(first), read(first === 'order' ? 'instalment' : 'order')]);
      purchase = a && b ? undefined : a ?? b;
    } else {
      return { outcome: 'clarify', language, expiresAt };
    }
  }
  async function current() {
    if (signal?.aborted || !await mayObserve(origin)) return false;
    const latest = (await chrome.storage.session.get(key))[key] as Evidence | undefined;
    return latest?.at === evidence?.at && latest?.digest === evidence?.digest && latest?.order === evidence?.order &&
      (await memoryControl()).version === version &&
      (await getCommitment(origin, bill.projectRef))?.revision === job?.revision && Date.now() < expiresAt;
  }
  if (!await current()) return;
  if (stage === 'answer') {
    let view: Guidance = 'unsure';
    if (answer === 'change') view = 'ask';
    if (answer === 'separate') view = purchase === 'order' ? 'quiet' : 'order-mismatch';
    if (answer === 'linked' && purchase === 'instalment') {
      view = sameRecipient ? 'quiet' : job.provenance === 'user-correction' ? 'corrected-company' : 'different-company';
    }
    return { outcome: 'guidance', view };
  }
  if (!purchase) return insufficient;
  if (stage === 'review') {
    // A quiet review alone is not proof of a match. Only report locally linked evidence.
    const matched = purchase === 'order' || sameRecipient ? purchase : undefined;
    return { outcome: 'quiet', expiresAt, tentative: proposal, matched };
  }
  if (purchase === 'order') {
    void recordPaymentCheck('separateOrder');
    return { outcome: 'quiet' };
  }
  void recordPaymentCheck(sameRecipient ? 'sameRecipient' : 'differentRecipient');
  if (sameRecipient) return { outcome: 'quiet' };
  await chrome.storage.session.set({ [closed]: true });
  return { outcome: 'cancel', expected: job.businessUen, corrected: job.provenance === 'user-correction', language };
}

export function registerPayments() {
  const awaitingDiscard = new Map<string, { language: Language; pairing?: string; saveVersion?: number }>();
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
      const removed = keys.filter(matches);
      if (removed.length) await chrome.storage.session.remove(removed);
    });
  }
  chrome.tabs.onRemoved.addListener(tab => clear(key =>
    key.startsWith(`${prefix}${tab}:`) || key.startsWith(`${closedPrefix}${tab}:`)));
  chrome.permissions.onRemoved.addListener(change => {
    const { origins } = change;
    if (origins?.length) clear(key => key.startsWith(prefix) && origins.some(pattern => key.endsWith(`:${pattern}`)));
  });
  chrome.runtime.onMessage.addListener((message, sender, respond) => {
    if (!['lion:invoice', 'lion:payment', 'lion:review', 'lion:answer', 'lion:abort-review', 'lion:cancelled', 'lion:payment-help'].includes(message?.type)) return;
    if (sender.id !== chrome.runtime.id || sender.frameId !== 0 || !sender.url || sender.tab?.id == null) return;
    const url = new URL(sender.url);
    if (!isSimulator(url)) return;
    const tab = sender.tab.id;
    const document = sender.documentId;
    if (message.type === 'lion:payment-help') {
      if (url.pathname !== '/review' || !['recovery', 'circle'].includes(message.action)) return;
      void getLanguage().then(language => chrome.tabs.create({
        url: message.action === 'circle' ? chrome.runtime.getURL('circle.html') : `${companionOrigin}/recovery#${language}`,
      }));
      return;
    }
    if (message.type === 'lion:cancelled') {
      // A policy decision alone is insufficient: wait for the one discard
      // signal from that exact top-level document in the isolated world.
      if (!document || url.pathname !== '/review' || typeof message.incidentId !== 'string') return;
      const decision = awaitingDiscard.get(document);
      if (!decision) return;
      awaitingDiscard.delete(document);
      if (decision.saveVersion !== undefined && Number.isSafeInteger(message.at)) {
        void recordCancellation(url.origin, message.at, decision.saveVersion).catch(() => {});
      }
      void cancelledAlert(url.origin, message.incidentId, decision.language, decision.pairing).then(respond);
      return true;
    }
    if (message.type === 'lion:abort-review') {
      if (document) pending.get(document)?.abort();
      return;
    }
    if (message.type === 'lion:invoice' && url.pathname === '/invoice') {
      queue(() => observe(invoiceKey(tab, url), url.origin, message.bill, message.order));
      void writes.then(() => respond());
    } else if (message.type !== 'lion:invoice' && url.pathname === '/review') {
      const stage = message.type === 'lion:payment' ? 'submit' : message.type === 'lion:answer' ? 'answer' : 'review';
      const controller = stage === 'review' && message.investigate && document ? new AbortController() : undefined;
      if (controller && document) pending.set(document, controller);
      const reviewMs = hostedAi ? hostedPaymentDeadlineMs + 1_500 : 1_900;
      const signal = controller && AbortSignal.any([controller.signal, AbortSignal.timeout(reviewMs)]);
      void writes.then(() => assessInstalment(tab, url.origin, message.bill, stage, message.review, signal, message.answer, message.tentative))
        .then(async result => {
          if (document && stage === 'submit' && result?.outcome === 'cancel') {
            const [pairing, control] = await Promise.all([currentPairing(), memoryControl().catch(() => undefined)]);
            const saveVersion = control?.enabled && control.savePayments ? control.version : undefined;
            awaitingDiscard.set(document, { language: result.language, pairing, saveVersion });
            setTimeout(() => awaitingDiscard.delete(document), 3_000);
          }
          respond(result);
        }, () => respond()).finally(() => {
          if (document && pending.get(document) === controller) pending.delete(document);
        });
    } else return;
    return true;
  });
}
