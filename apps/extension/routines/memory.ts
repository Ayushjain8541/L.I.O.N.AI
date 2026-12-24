import { controls, db, memoryControl } from '../memory';
import type { Category } from '../disclosure/observe';
import type { DisclosureEvent } from '../disclosure/protect';
import type { DeliveryScope } from './scope';

const policy = 1;
const lifetime = 30 * 86_400_000;

export interface Routine extends DeliveryScope {
  site: string;
  confidence: 'user-confirmed';
  policy: number;
  expiresAt: number;
}

export const routines = db.table<Routine, string>('routines');

// Close pending questions and discard per-edit comparisons in open monitors.
// No page receives the identity of the routine that changed.
export async function resetOpenRoutines(site?: string) {
  const { origins } = await chrome.permissions.getAll();
  if (!origins?.length) return;
  const tabs = await chrome.tabs.query({ url: origins });
  await Promise.all(tabs.map(({ id, url }) => id == null || (site && (!url || new URL(url).origin !== site)) ? undefined :
    chrome.tabs.sendMessage(id, { type: 'lion:reset-routines' }).catch(() => {})));
}

export async function forgetRoutine(site: string) {
  await routines.delete(site);
  await resetOpenRoutines(site);
}

export function compareRoutine(site: string, scope: DeliveryScope) {
  return db.transaction('rw', [controls, routines], async () => {
    const control = await memoryControl();
    if (!control.enabled) return { version: null };
    await routines.where('expiresAt').belowOrEqual(Date.now()).delete();
    const saved = await routines.get(site);
    if (saved?.confidence === 'user-confirmed' && saved.policy === policy && saved.activity === scope.activity &&
        saved.route === scope.route && saved.categories.join() === scope.categories.join()) {
      return { quietUntil: saved.expiresAt };
    }
    return { version: control.version };
  });
}

export async function confirmRoutine(site: string, { activity, route, categories }: DeliveryScope, version: number) {
  const saved = await db.transaction('rw', [controls, routines], async () => {
    const control = await memoryControl();
    if (!control.enabled || control.version !== version) return false;
    const expiresAt = Date.now() + lifetime;
    await routines.put({ site, activity, route, categories, policy, confidence: 'user-confirmed', expiresAt });
    return { quietUntil: expiresAt };
  });
  if (saved) await resetOpenRoutines(site);
  return saved;
}

export interface RecordOfRequest {
  site: string;
  categories: Category[];
  outcome: DisclosureEvent['outcome'];
  expiresAt: number;
}

export const disclosures = db.table<RecordOfRequest, [string, Category[], DisclosureEvent['outcome']]>('disclosures');

export function recordDisclosure(site: string, categories: Category[], outcome: DisclosureEvent['outcome']) {
  return db.transaction('rw', [controls, disclosures], async () => {
    if (!(await memoryControl()).enabled) return;
    const now = Date.now();
    await disclosures.where('expiresAt').belowOrEqual(now).delete();
    // Coalesce identical outcomes instead of keeping a visit-by-visit log.
    await disclosures.put({ site, categories, outcome, expiresAt: now + lifetime });
    await disclosures.orderBy('expiresAt').reverse().offset(50).delete();
  });
}

export function deleteRecord({ site, categories, outcome }: RecordOfRequest) {
  return disclosures.delete([site, categories, outcome]);
}
