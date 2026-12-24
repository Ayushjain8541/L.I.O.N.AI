import { forgetCommitment, getCommitment, mayObserve, memoryControl } from '../../commitments/memory';
import { getAiMeasurements, resetAiMeasurements } from '../../investigation/client';

// Only the loopback simulator. An unpacked install defaults to the documented
// localhost site; the disposable launcher supplies its IPv4 loopback port.
const port = new URLSearchParams(location.search).get('port');
export const validPort = port === null || (/^[1-9]\d{3,4}$/.test(port) && +port >= 1024 && +port <= 65535);
export const site = new URL(port && validPort ? `http://127.0.0.1:${port}` : 'http://localhost:4173');
export const permission = { origins: [`http://${site.hostname}/*`] };
export const histories = { A: '202698412K', B: '202698421K', C: '202698412K' };
export type History = keyof typeof histories;
const project = 'TP-2607';
const network = { cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer' } as const;

async function ledger() {
  const res = await fetch(`${site.origin}/api/ledger`, {
    ...network, redirect: 'error', signal: AbortSignal.timeout(2500),
  });
  if (!res.ok || !res.headers.get('content-type')?.startsWith('application/json')) throw new Error();
  const version = res.headers.get('x-lion-ledger-version');
  const { openingBalance, requestCount, debitCount, balance, attempts } = await res.json();
  if (!version || openingBalance !== 50_000 || !Array.isArray(attempts) ||
      ![requestCount, debitCount, balance].every(n => Number.isSafeInteger(n) && n >= 0)) throw new Error();
  // Keep only the independent totals, never the bank's attempt identifiers.
  return { version, requests: Number(requestCount), debits: Number(debitCount), balance: Number(balance), reviews: attempts.length };
}

let currentVersion: string | undefined;
export class LedgerChanged extends Error {}

export async function observe(history: History) {
  const [bank, counts, job] = await Promise.all([
    ledger(), getAiMeasurements(), getCommitment(site.origin, project),
  ]);
  if (bank.version !== currentVersion) throw new LedgerChanged();
  return { bank, counts, confirmed: job?.businessUen === histories[history] && job.provenance === 'agreement-and-paid-deposit' };
}

export type Reading = Awaited<ReturnType<typeof observe>>;

let tabId: number | undefined;

// Never dismiss or answer a confirmation (it may belong to another job).
// Reviews in other tabs can still submit, so ask the presenter to finish first.
export async function blockedBy() {
  const confirm = chrome.runtime.getURL('confirm.html');
  if ((await chrome.runtime.getContexts({})).some(c => c.documentUrl?.startsWith(confirm))) return 'question';
  const tabs = await chrome.tabs.query({ url: permission.origins });
  if (tabs.some(tab => {
    if (tab.id === tabId || !tab.url) return false;
    const url = new URL(tab.url);
    return url.origin === site.origin && ['/review', '/invoice', '/receipt'].includes(url.pathname);
  })) return 'review';
}

// Only called from a trusted button click in the private extension page.
export async function restart(history: History, zh: boolean) {
  if (!await mayObserve(site.origin) || !(await memoryControl()).enabled) throw new Error();
  const before = await ledger();
  if (tabId != null) {
    const old = await chrome.tabs.get(tabId).catch(() => null);
    if (old?.url && new URL(old.url).origin === site.origin) await chrome.tabs.remove(tabId);
  }
  const response = await fetch(`${site.origin}/reset`, {
    ...network, method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(2500),
  });
  if (response.type !== 'opaqueredirect') throw new Error();
  const bank = await ledger();
  if (bank.version === before.version || bank.requests || bank.debits || bank.reviews || bank.balance !== 50_000) throw new Error();
  const job = await getCommitment(site.origin, project);
  if (job) await forgetCommitment(job);
  await resetAiMeasurements();
  currentVersion = bank.version;
  const agreement = new URL(site);
  agreement.searchParams.set('uen', histories[history]);
  if (zh) agreement.searchParams.set('lang', 'zh');
  tabId = (await chrome.tabs.create({ url: agreement.href })).id;
}
