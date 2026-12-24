import { controls, db, memoryControl } from '../memory';
import { disclosures, routines } from '../routines/memory';
import { cancellations } from '../payments/history';
import { isCompanyUen, isSimulator, type Deposit } from './deposit';
export { clearMemory, memoryControl, setMemoryEnabled } from '../memory';

interface Instalment extends Omit<Deposit, 'depositSgd'> {
  origin: string;
}

export interface Proposal extends Instalment {
  memoryVersion: number;
}

export interface Commitment extends Instalment {
  activity: 'kitchen-renovation';
  milestone: 'final-instalment';
  provenance: 'agreement-and-paid-deposit' | 'user-correction';
  confidence: 'user-confirmed';
  revision: string;
  confirmedAt: number;
  expiresAt: number;
}

const commitments = db.table<Commitment, [string, string]>('commitments');

export function readMemory() {
  return db.transaction('rw', [commitments, controls, disclosures, routines, cancellations], async () => {
    const { enabled, savePayments } = await memoryControl();
    await commitments.where('expiresAt').belowOrEqual(Date.now()).delete();
    await disclosures.where('expiresAt').belowOrEqual(Date.now()).delete();
    await routines.where('expiresAt').belowOrEqual(Date.now()).delete();
    await cancellations.where('expiresAt').belowOrEqual(Date.now()).delete();
    return {
      savePayments, cancellations: enabled ? await cancellations.orderBy('expiresAt').reverse().toArray() : [],
      enabled, entries: enabled ? await commitments.toArray() : [],
      history: enabled ? await disclosures.orderBy('expiresAt').reverse().toArray() : [],
      routines: enabled ? await routines.toArray() : [],
    };
  });
}

// Extension-origin callers only. Read again at the action; a correction
// supersedes the old revision even when the project reference hasn't changed.
export function getCommitment(origin: string, projectRef: string) {
  return db.transaction('rw', commitments, controls, async () => {
    const { enabled } = await memoryControl();
    if (!enabled) return;
    await commitments.where('expiresAt').belowOrEqual(Date.now()).delete();
    return commitments.get([origin, projectRef]);
  });
}

export async function mayObserve(origin: string) {
  const url = new URL(origin);
  const { origins } = await chrome.permissions.getAll();
  return isSimulator(url) && origins?.includes(`${url.protocol}//${url.hostname}/*`);
}

export async function confirmDeposit({ origin, projectRef, businessUen, amountSgd, memoryVersion: version }: Proposal) {
  if (!await mayObserve(origin)) throw new Error('Site access removed');
  return db.transaction('rw', commitments, controls, async () => {
    const control = await memoryControl();
    if (!control.enabled || version !== control.version) throw new Error('Memory has changed');
    const confirmedAt = Date.now();
    await commitments.add({
      origin, projectRef, businessUen, amountSgd,
      activity: 'kitchen-renovation',
      milestone: 'final-instalment',
      provenance: 'agreement-and-paid-deposit',
      confidence: 'user-confirmed',
      revision: crypto.randomUUID(),
      confirmedAt,
      expiresAt: confirmedAt + 90 * 86_400_000,
    });
  });
}

export function correctCompany(entry: Commitment, businessUen: string) {
  return db.transaction('rw', commitments, controls, async () => {
    const current = await getCommitment(entry.origin, entry.projectRef);
    if (current?.revision !== entry.revision || current.businessUen === businessUen || !isCompanyUen(businessUen)) {
      throw new Error('Invalid correction');
    }
    const revision = crypto.randomUUID();
    await commitments.put({
      ...current, businessUen, provenance: 'user-correction', revision, confirmedAt: Date.now(),
    });
    return revision;
  });
}

// Completion and deletion both forget the whole commitment. No history is needed.
export function forgetCommitment(entry: Commitment) {
  return db.transaction('rw', commitments, controls, async () => {
    const current = await getCommitment(entry.origin, entry.projectRef);
    if (current?.revision !== entry.revision) throw new Error('Stale commitment');
    await commitments.delete([entry.origin, entry.projectRef]);
  });
}
