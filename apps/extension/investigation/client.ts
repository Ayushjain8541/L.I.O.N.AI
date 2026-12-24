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

export async function hasAiConsent() {
  return !!origin && await preference.get('allow').catch(() => null) === origin;
}

export async function setAiConsent(allow: boolean) {
  if (allow && origin) await preference.put(origin, 'allow');
  else await preference.delete('allow');
}

export async function chooseCheck(facts: Facts, signal?: AbortSignal) {
  const parsed = factsSchema.safeParse(facts);
  if (!parsed.success || !origin || !await hasAiConsent() || signal?.aborted) return null;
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
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify(parsed.data),
      cache: 'no-store', credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer',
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
