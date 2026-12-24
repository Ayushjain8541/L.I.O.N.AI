import { controls, db, memoryControl } from '../memory';

// Table membership means a confirmed cancellation. Keep no relationship
// to a commitment, bank attempt, Circle receipt or account.
export const cancellations = db.table<{ id: string; site: string; expiresAt: number }, string>('cancellations');

export async function savePayments(enabled: boolean) {
  await db.transaction('rw', controls, async () => {
    const control = await memoryControl();
    if (control.enabled) await controls.put({ ...control, savePayments: enabled }, 'memory');
  });
}

export async function recordCancellation(site: string, at: number, version: number) {
  await db.transaction('rw', controls, cancellations, async () => {
    const control = await memoryControl();
    if (!control.enabled || !control.savePayments || control.version !== version) return;
    await cancellations.where('expiresAt').belowOrEqual(Date.now()).delete();
    await cancellations.add({ id: crypto.randomUUID(), site, expiresAt: at + 30 * 86_400_000 });
    await cancellations.orderBy('expiresAt').reverse().offset(50).delete();
  });
}
