import Dexie from 'dexie';

// Extension origin only. Include controls in the same transaction as each
// lookup or write so a pending event cannot race a clear or a preference change.
export const db = new Dexie('lion-memory');
db.version(1).stores({ commitments: '[origin+projectRef],expiresAt', controls: '' });
db.version(2).stores({
  disclosures: '[site+categories+outcome],expiresAt',
  routines: 'site,expiresAt',
});
db.version(3).stores({ cancellations: 'id,expiresAt' });
export const controls = db.table<{ enabled: boolean; version: number; savePayments?: boolean }, string>('controls');

export async function memoryControl() {
  return (await controls.get('memory')) ?? { enabled: true, version: 0 };
}

export function setMemoryEnabled(enabled: boolean) {
  return db.transaction('rw', controls, async () => {
    const previous = await memoryControl();
    await controls.put({ ...previous, enabled, version: previous.version + 1 }, 'memory');
  });
}

export function clearMemory() {
  return db.transaction('rw', db.tables, async () => {
    for (const table of db.tables) {
      if (table.name !== controls.name) await table.clear();
    }
    const { enabled, version } = await memoryControl();
    await controls.put({ enabled, version: version + 1 }, 'memory');
  });
}
