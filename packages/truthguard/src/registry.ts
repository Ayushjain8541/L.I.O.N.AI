import { Dexie, type Table } from 'dexie';
import { confirmSource, registryVersion, reviewed, sources, type SourceId } from './sources.ts';

const week = 7 * 24 * 60 * 60 * 1000;
const retryDelay = 15 * 60 * 1000;
const initial = Date.parse(reviewed);
interface RecordDate {
  id: SourceId;
  version: string;
  checked: number;
  attempted: number;
}
// Public checks only. No document, message, page origin or assessment is saved.
const db = new Dexie('lion-public-guidance');
db.version(1).stores({ sources: 'id' });
const records: Table<RecordDate, SourceId> = db.table('sources');

export async function refreshGuidance(via?: URL) {
  await Promise.allSettled((Object.keys(sources) as SourceId[]).map((id) => guidance(id, via)));
}

async function retrieve(url: string, mode: 'same-origin' | 'cors'): Promise<string[]> {
  const response = await fetch(url, {
    mode, credentials: 'omit', referrerPolicy: 'no-referrer',
    redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(4500),
  });
  if (!response.ok) return [];
  const result = await response.json();
  return result?.version === registryVersion && Number.isSafeInteger(result.checkedAt) &&
    Math.abs(Date.now() - result.checkedAt) <= 5 * 60 * 1000 &&
    Array.isArray(result.confirmed) ? result.confirmed : [];
}

// Only trusted application configuration may choose the service origin.
const pending = new Map<string, Promise<string[]>>();
async function confirmViaService(id: SourceId, via: 'companion' | URL) {
  if (via !== 'companion' && via.protocol !== 'https:' &&
      !(via.protocol === 'http:' && via.hostname === '127.0.0.1')) return false;
  const scheme = id === 'payout' ? 'gst' : 'cdc';
  const path = `/api/truthguard?scheme=${scheme}`;
  const url = via === 'companion' ? path : via.origin + path;
  let request = pending.get(url);
  if (!request) {
    request = retrieve(url, via === 'companion' ? 'same-origin' : 'cors').finally(() => pending.delete(url));
    pending.set(url, request);
  }
  return (await request).includes(sources[id].url);
}

export async function guidance(id: SourceId, via?: 'companion' | URL) {
  const now = Date.now();
  const stored = await records.get(id).catch(() => undefined);
  const valid = stored?.version === registryVersion && Number.isSafeInteger(stored.checked) &&
    stored.checked >= initial && stored.checked <= now;
  let checked = valid ? stored.checked : initial;
  const retryLater = valid && stored.attempted <= now && now - stored.attempted < retryDelay;
  if (now - checked >= week && !retryLater) {
    const confirmation = via ? confirmViaService(id, via) : confirmSource(id);
    if (await confirmation.catch(() => false)) checked = now;
    await records.put({ id, version: registryVersion, checked, attempted: now }).catch(() => {});
  }
  return {
    source: sources[id].url,
    checked: new Date(checked).toISOString().slice(0, 10),
    current: now >= checked && now - checked < week,
  };
}
