import type { IncomingMessage, ServerResponse } from 'node:http';
import { timingSafeEqual } from 'node:crypto';
import { createOpenAICompatible } from '@ai-sdk/openai-compatible';
import { generateText, Output } from 'ai';
import { z } from 'zod';
import { benefitChoices, boundedResponse, deadlineMs, factsSchema, maxOutputTokens, paymentChoices, readChoice } from '#contract';

function configuredModel() {
  const name = process.env.LION_AI_PROVIDER;
  const apiKey = process.env.LION_OPENAI_API_KEY?.trim();
  if (name === 'openai' && apiKey) {
    return { name, apiKey, baseURL: 'https://api.openai.com/v1', model: 'gpt-4.1-nano' };
  }
  const port = Number(process.env.LION_OLLAMA_PORT ?? 11434);
  if (name === 'ollama' && Number.isInteger(port) && port > 0 && port <= 65535) {
    return { name, baseURL: `http://127.0.0.1:${port}/v1`, model: 'gemma2:9b' };
  }
  return null;
}

function authorized(req: IncomingMessage) {
  // An Origin check protects the browser, but is not authentication. A
  // deployment must authenticate at a private gateway and inject this header.
  const secret = process.env.LION_AI_GATEWAY_SECRET;
  if (secret !== undefined || process.env.VERCEL) {
    const header = req.headers['x-lion-gateway'];
    if (!secret || secret.length < 32 || typeof header !== 'string') return false;
    const token = Buffer.from(header);
    return token.length === Buffer.byteLength(secret) && timingSafeEqual(token, Buffer.from(secret));
  }
  const host = req.headers.host ?? '';
  return req.socket.remoteAddress === '127.0.0.1' && /^127\.0\.0\.1:\d+$/.test(host) &&
    (req.headers['x-forwarded-host'] ?? host) === host &&
    (req.headers['x-forwarded-for'] ?? '127.0.0.1') === '127.0.0.1' && !req.headers.forwarded;
}

async function readFacts(req: IncomingMessage) {
  const length = Number(req.headers['content-length']);
  if (req.headers['content-type'] !== 'application/json' || !length || length > 256) return null;
  let data = '';
  for await (const chunk of req) {
    data += chunk;
    if (data.length > 256) return null;
  }
  return factsSchema.safeParse(JSON.parse(data)).data;
}

// Per-process backstop. The private gateway must also limit distributed use.
let remaining = 20;
let resetAt = Date.now() + 60_000;
let busy = false;

export async function investigate(req: IncomingMessage, res: ServerResponse) {
  const finish = (status: number) => { res.writeHead(status).end(); };
  res.setHeader('Cache-Control', 'no-store');
  const id = process.env.LION_AI_EXTENSION_ID;
  if (!id || !/^[a-p]{32}$/.test(id) || req.headers.origin !== `chrome-extension://${id}` ||
      !authorized(req)) return finish(403);
  res.setHeader('Access-Control-Allow-Origin', req.headers.origin);
  res.setHeader('Access-Control-Expose-Headers', 'x-lion-model-calls');
  if (req.method === 'OPTIONS') {
    res.setHeader('Access-Control-Allow-Headers', 'content-type');
    res.setHeader('Access-Control-Allow-Methods', 'POST');
    return finish(204);
  }
  if (req.method !== 'POST' || req.url !== '/api/investigate') return finish(400);
  const facts = await readFacts(req).catch(() => null);
  if (!facts) return finish(400);
  const config = configuredModel();
  if (!config) return finish(503);
  if (Date.now() >= resetAt) {
    remaining = 20;
    resetAt = Date.now() + 60_000;
  }
  if (busy || !remaining) return finish(429);
  remaining--;
  busy = true;
  // Leave time for the extension to finish its local check. A delayed
  // disconnect from the gateway must not keep a payment model running.
  const deadline = AbortSignal.timeout(facts.kind === 'competing-payments' ? 1_700 : deadlineMs);
  const disconnected = new AbortController();
  res.once('close', () => disconnected.abort());
  try {
    const provider = createOpenAICompatible({
      name: config.name,
      baseURL: config.baseURL,
      apiKey: config.apiKey,
      supportsStructuredOutputs: true,
      fetch: async (url, init) => {
        if (res.hasHeader('x-lion-model-calls')) throw new Error('Call limit');
        res.setHeader('x-lion-model-calls', '1');
        const response = await fetch(url, { ...init, redirect: 'error', cache: 'no-store' });
        return boundedResponse(response, 16_384);
      },
    });
    const benefit = facts.kind === 'benefit';
    const result = await generateText({
      model: provider.chatModel(config.model),
      system: benefit ?
        'Select one official Singapore guidance check. CDC voucher phone registration: cdc-mobile. GST cash payment account: gst-payout. If neither fits, clarify. Return only JSON with key check.' :
        `You select one read-only evidence check for a payment. Read the invoice field first.
        - "handover": investigate a possible renovation milestone using "compare-instalment".
        - "delivery": investigate a possible separate appliance purchase using "compare-order".
        - "unclear": choose "clarify" to ask what the senior is paying for.
        The available field lists records that can be read. "both" means either check is available.
        When the relevant record is unavailable, choose "clarify". Return JSON with key check.
        The optional propose- variants also suggest keeping the purchase tentative for this review.`,
      prompt: JSON.stringify(facts),
      output: Output.object({ schema: z.strictObject({
        check: z.enum(benefit ? benefitChoices : [...paymentChoices, 'propose-order', 'propose-instalment'] as const),
      }) }),
      maxOutputTokens, temperature: 0, maxRetries: 0,
      abortSignal: AbortSignal.any([deadline, disconnected.signal]),
    });
    const { inputTokens, outputTokens } = result.usage;
    if (!inputTokens || !outputTokens) return finish(502);
    // USD per million tokens: $0.10 input + $0.40 output; ignore cache discounts.
    const estimatedMicroUsd = config.name === 'openai' ? Math.ceil((inputTokens + 4 * outputTokens) / 10) : 0;
    const { check } = result.output;
    const proposal = check === 'propose-order' ? 'order' : check === 'propose-instalment' ? 'instalment' : undefined;
    const choice = readChoice(facts, {
      ...(proposal ? { check: `compare-${proposal}`, proposal } : { check }),
      usage: { inputTokens, outputTokens, estimatedMicroUsd },
    });
    if (!choice || result.finishReason !== 'stop') return finish(502);
    res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(choice));
  } catch {
    // SDK errors may contain the provider request or response. Never report them.
    if (!res.destroyed) finish(deadline.aborted ? 504 : 502);
  } finally {
    busy = false;
  }
}
