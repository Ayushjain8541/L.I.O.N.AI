import { isCompanyUen, isSimulator } from '../commitments/deposit';
import { getCommitment, mayObserve, memoryControl } from '../commitments/memory';
import { getLanguage, type Language } from '../language';
import { validBill, type Bill } from './bill';
import { cancelledAlert } from './alert';

const prefix = 'lion:invoice:';
const closedPrefix = 'lion:closed-review:';
const maxAge = 15 * 60_000;

function invoiceKey(tab: number, url: URL) {
  return `${prefix}${tab}:${url.protocol}//${url.hostname}/*`;
}

// An exact, short-lived link across the simulator's mail and bank documents.
// Keep only a digest in trusted extension session storage, so a sleeping MV3
// worker loses neither the link nor the distinction between tabs or origins.
async function fingerprint(origin: string, version: number, bill: Bill) {
  // Identify the bill independently of the destination. A change between
  // the email and bank must not break the link to the same instalment.
  const fields = [origin, version, bill.activity, bill.milestone, bill.projectRef, bill.invoice, bill.amountSgd];
  const bytes = new TextEncoder().encode(JSON.stringify(fields));
  return btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))));
}

async function observe(key: string, origin: string, bill?: Bill) {
  await chrome.storage.session.remove(key);
  if (!bill || !validBill(bill) || !await mayObserve(origin)) return;
  const { enabled, version } = await memoryControl();
  if (!enabled) return;
  const digest = await fingerprint(origin, version, bill);
  await chrome.storage.session.set({ [key]: { digest, at: Date.now() } });
}

export type PaymentDecision =
  | { outcome: 'quiet' | 'unlinked' }
  | { outcome: 'closed'; language: Language }
  | { outcome: 'cancel'; expected: string; corrected: boolean; language: Language };

// Re-read the local facts on every submission. Merely reviewing the bill
// can surface uncertainty, but can never produce a cancellation decision.
export async function assessInstalment(
  tab: number, origin: string, bill: Bill, stage: 'review' | 'submit',
  review: { entry?: string; openedAt: number },
): Promise<PaymentDecision | undefined> {
  if (!bill || !validBill(bill) || !review?.entry || !Number.isFinite(review.openedAt) || !await mayObserve(origin)) return;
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
  if (job.businessUen === bill.businessUen) return { outcome: 'quiet' };
  const evidence = session[key] as { digest: string; at: number } | undefined;
  const linked = evidence && evidence.at <= Date.now() && Date.now() - evidence.at <= maxAge &&
    evidence.digest === await fingerprint(origin, version, bill);
  if (!linked) return { outcome: 'unlinked' };
  if (stage === 'review') return { outcome: 'quiet' };
  await chrome.storage.session.set({ [closed]: true });
  return { outcome: 'cancel', expected: job.businessUen, corrected: job.provenance === 'user-correction', language };
}

export function registerPayments() {
  const pending = new Map<string, Language>();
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
    if (!['lion:invoice', 'lion:payment', 'lion:review', 'lion:cancelled'].includes(message?.type)) return;
    if (sender.id !== chrome.runtime.id || sender.frameId !== 0 || !sender.url || sender.tab?.id == null) return;
    const url = new URL(sender.url);
    if (!isSimulator(url)) return;
    const tab = sender.tab.id;
    const documentId = sender.documentId;
    if (message.type === 'lion:cancelled') {
      // A policy decision alone is insufficient: wait for the one discard
      // signal from that exact top-level document in the isolated world.
      if (!documentId || url.pathname !== '/review' || typeof message.incidentId !== 'string') return;
      const language = pending.get(documentId);
      if (!language) return;
      pending.delete(documentId);
      void cancelledAlert(url.origin, message.incidentId, language).then(respond);
      return true;
    }
    if (message.type === 'lion:invoice' && url.pathname === '/invoice') {
      queue(() => observe(invoiceKey(tab, url), url.origin, message.bill));
      void writes.then(() => respond());
    } else if (message.type !== 'lion:invoice' && url.pathname === '/review') {
      const stage = message.type === 'lion:payment' ? 'submit' : 'review';
      void writes.then(() => assessInstalment(tab, url.origin, message.bill, stage, message.review)).then(result => {
        if (documentId && stage === 'submit' && result?.outcome === 'cancel') {
          pending.set(documentId, result.language);
          setTimeout(() => pending.delete(documentId), 3_000);
        }
        respond(result);
      }, () => respond());
    } else return;
    return true;
  });
}
