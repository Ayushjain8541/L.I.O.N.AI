import Dexie from 'dexie';
import { boundedResponse, deadlineMs, factsSchema, readChoice, type Facts } from '@lion/investigation';

function configuredOrigin(value?: string) {
  if (!value || location.protocol !== 'chrome-extension:') return;
  try {
    const url = new URL(value);
    if (url.href === `${url.origin}/` &&
        (url.protocol === 'https:' || (url.protocol === 'http:' && url.hostname === '127.0.0.1'))) {
      return url.origin;
    }
  } catch {
    // A bad deployment setting leaves local guidance available.
  }
}

const origin = configuredOrigin(import.meta.env.WXT_AI_ORIGIN);
export const aiConfigured = !!origin;
export const hostedAi = origin?.startsWith('https://') ?? false;
const sessionKey = 'lion-ai-access';
const network = { cache: 'no-store', credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer' } as const;
const db = new Dexie('lion-investigation');
db.version(1).stores({ preference: '', measurements: '' });
const preference = db.table<string, string>('preference');

// Single aggregate row. Never persist a request, response, timestamp or site.
const empty = {
  generation: 0, requests: 0, pending: 0, modelCalls: 0, failures: 0, elapsedMs: 0,
  inputTokens: 0, outputTokens: 0, estimatedMicroUsd: 0,
  'cdc-mobile': 0, 'gst-payout': 0, 'compare-instalment': 0, 'compare-order': 0, clarify: 0,
  sameRecipient: 0, differentRecipient: 0, separateOrder: 0,
};
const measurements = db.table<typeof empty, string>('measurements');

export async function getAiMeasurements() {
  return { ...empty, ...await measurements.get('totals') };
}

export function resetAiMeasurements() {
  return db.transaction('rw', measurements, async () => {
    const { generation } = await getAiMeasurements();
    await measurements.put({ ...empty, generation: generation + 1 }, 'totals');
  });
}

async function record(delta: Partial<typeof empty>, generation?: number) {
  return db.transaction('rw', measurements, async () => {
    const totals = await getAiMeasurements();
    if (generation !== undefined && totals.generation !== generation) return;
    for (const key of Object.keys(empty) as (keyof typeof empty)[]) {
      totals[key] += delta[key] ?? 0;
    }
    await measurements.put(totals, 'totals');
    return totals.generation;
  }).catch(() => undefined); // Measurements are optional; never lose local guidance.
}

// Independent comparisons at submission. These totals cannot establish
// cancellation or delivery, and never feed back into an assessment.
export function recordPaymentCheck(check: 'sameRecipient' | 'differentRecipient' | 'separateOrder') {
  return record({ [check]: 1 });
}

// Hosted consent and its demo capability live together in trusted Chrome
// extension memory. Neither can follow a build to a different service.
async function access(): Promise<{ authorization?: string } | null> {
  if (!origin) return null;
  if (!hostedAi) return await preference.get('allow') === origin ? {} : null;
  const saved = (await chrome.storage.session.get(sessionKey))[sessionKey];
  if (!saved || typeof saved !== 'object' || !('origin' in saved) || saved.origin !== origin ||
      !('pass' in saved) || typeof saved.pass !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(saved.pass)) return null;
  return { authorization: `Bearer ${saved.pass}` };
}

export async function hasAiConsent() {
  return !!await access().catch(() => null);
}

export async function setAiConsent(allow: boolean, input = '') {
  if (!allow || !origin) {
    await chrome.storage.session.remove(sessionKey);
    await preference.delete('allow');
    return;
  }
  if (!hostedAi) {
    await preference.put(origin, 'allow');
    return;
  }
  const pass = input.trim().match(/^lion_([A-Za-z0-9_-]{43})$/)?.[1];
  if (!pass) throw new Error('Invalid pass');
  const response = await fetch(`${origin}/api/investigate`, {
    ...network, method: 'HEAD', headers: { authorization: `Bearer ${pass}` },
    signal: AbortSignal.timeout(8000),
  });
  if (response.status !== 204) throw new Error('Access unavailable');
  await chrome.storage.session.set({ [sessionKey]: { origin, pass } });
}

export async function chooseCheck(facts: Facts, signal?: AbortSignal) {
  const parsed = factsSchema.safeParse(facts);
  if (!parsed.success || !origin || signal?.aborted) return null;
  const auth = await access().catch(() => null);
  if (!auth || signal?.aborted) return null;
  const deadline = AbortSignal.timeout(deadlineMs + 1000);
  // Start counting alongside the request. A late reply or read after reset
  // still follows normal assessment policy but cannot change the new totals.
  const startedIn = record({ requests: 1, pending: 1 });
  const started = performance.now();
  const update = async (delta: Partial<typeof empty>) => {
    const generation = await startedIn;
    if (generation !== undefined) await record(delta, generation);
  };
  let modelCalls = 0;
  let choice: ReturnType<typeof readChoice> = null;
  try {
    const response = await fetch(`${origin}/api/investigate`, {
      ...network, method: 'POST', headers: { 'content-type': 'application/json', ...auth },
      body: JSON.stringify(parsed.data),
      signal: signal ? AbortSignal.any([deadline, signal]) : deadline,
    });
    if (response.headers.get('x-lion-model-calls') === '1') modelCalls = 1;
    if (!response.ok || !modelCalls || !response.headers.get('content-type')?.startsWith('application/json')) return null;
    choice = readChoice(parsed.data, await boundedResponse(response, 512).json());
  } catch {
    return null;
  } finally {
    await update({
      pending: -1, modelCalls, elapsedMs: Math.round(performance.now() - started),
      failures: choice ? 0 : 1, ...choice?.usage,
    });
  }
  if (!choice || !await hasAiConsent() || signal?.aborted || deadline.aborted) return null;
  const { check } = choice;
  if (check === 'clarify') await update({ clarify: 1 });
  let used = false;
  return {
    ...choice,
    async read<T>(tool: (name: Exclude<typeof check, 'clarify'>) => Promise<T>): Promise<T | null> {
      if (used || check === 'clarify') return null;
      used = true;
      if (!await hasAiConsent() || signal?.aborted || deadline.aborted) return null;
      try {
        const result = await tool(check);
        if (signal?.aborted || !await hasAiConsent()) return null;
        await update({ [check]: 1 });
        return result;
      } catch {
        return null;
      }
    },
  };
}
