import type { IncomingMessage, ServerResponse } from 'node:http';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { createOpenAICompatible } from '@ai-sdk/openai-compatible';
import { generateText, Output } from 'ai';
import { z } from 'zod';
import { benefitChoices, boundedResponse, deadlineMs, factsSchema, hostedPaymentDeadlineMs, maxOutputTokens, paymentChoices, readChoice } from '#contract';
import { reserveAttempt } from '#quota';

function configuredModel() {
  const name = process.env.LION_AI_PROVIDER;
  const apiKey = process.env.LION_OPENAI_API_KEY?.trim();
  if (name === 'openai' && apiKey) {
    return { name, apiKey, baseURL: 'https://api.openai.com/v1', model: 'gpt-6-luna' };
  }
  const port = Number(process.env.LION_OLLAMA_PORT ?? 11434);
  if (name === 'ollama' && Number.isInteger(port) && port > 0 && port <= 65535) {
    return { name, baseURL: `http://127.0.0.1:${port}/v1`, model: 'gemma2:9b' };
  }
  return null;
}

function authorized(req: IncomingMessage, id: string, hosted: boolean) {
  const secret = process.env.LION_AI_GATEWAY_SECRET;
  if (hosted) {
    // Preflight is credential-free. Never accept a gateway header from the internet.
    if (!secret || secret.length < 32 || req.headers['x-lion-gateway'] !== undefined) return false;
    if (req.method === 'OPTIONS') return true;
    const pass = req.headers.authorization?.match(/^Bearer ([A-Za-z0-9_-]{43})$/)?.[1];
    if (!pass) return false;
    const expected = createHmac('sha256', secret).update(`lion-demo-v1:${id}`).digest('base64url');
    return timingSafeEqual(Buffer.from(pass), Buffer.from(expected));
  }
  if (secret !== undefined) {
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

// Per-process backstop in addition to the shared hosted quota.
let remaining = 20;
let resetAt = Date.now() + 60_000;
let busy = false;

export async function investigate(req: IncomingMessage, res: ServerResponse) {
  const finish = (status: number) => { res.writeHead(status).end(); };
  res.setHeader('Cache-Control', 'no-store');
  const primary = process.env.LION_AI_EXTENSION_ID;
  const hosted = !!process.env.VERCEL ||
    (process.env.LION_AI_PROVIDER === 'openai' && process.env.LION_AI_GATEWAY_SECRET !== undefined);
  const id = req.headers.origin?.match(/^chrome-extension:\/\/([a-p]{32})$/)?.[1];
  if (!primary || !/^[a-p]{32}$/.test(primary) || !id ||
      (id !== primary && (!hosted || id !== process.env.LION_AI_RECORDING_ID)) ||
      !authorized(req, id, hosted)) return finish(403);
  if (req.url !== '/api/investigate') return finish(400);
  res.setHeader('Access-Control-Allow-Origin', `chrome-extension://${id}`);
  res.setHeader('Access-Control-Expose-Headers', 'x-lion-model-calls');
  if (req.method === 'OPTIONS') {
    res.setHeader('Access-Control-Allow-Headers', 'content-type, authorization');
    res.setHeader('Access-Control-Allow-Methods', 'POST, HEAD');
    return finish(204);
  }
  const config = configuredModel();
  if (!config || (hosted && config.name !== 'openai')) return finish(503);
  if (req.method === 'HEAD' && hosted) return finish(204);
  if (req.method !== 'POST') return finish(400);
  const facts = await readFacts(req).catch(() => null);
  if (!facts) return finish(400);
  if (Date.now() >= resetAt) {
    remaining = 20;
    resetAt = Date.now() + 60_000;
  }
  if (busy || !remaining) return finish(429);
  remaining--;
  busy = true;
  // A hosted review can run while the senior reads. Pay has its own
  // shorter deadline in Chrome and never waits for this full timeout.
  const paymentMs = hosted ? hostedPaymentDeadlineMs : 1_700;
  const deadline = AbortSignal.timeout(facts.kind === 'competing-payments' ? paymentMs : deadlineMs);
  const disconnected = new AbortController();
  res.once('close', () => disconnected.abort());
  const signal = AbortSignal.any([deadline, disconnected.signal]);
  try {
    if (hosted) {
      const status = await reserveAttempt(signal);
      signal.throwIfAborted();
      if (status !== 200) return finish(status);
    }
    const provider = createOpenAICompatible({
      name: config.name,
      baseURL: config.baseURL,
      apiKey: config.apiKey,
      supportsStructuredOutputs: true,
      // The compatible adapter uses Ollama's older max_tokens field.
      transformRequestBody: config.name === 'openai' ? ({ max_tokens, ...body }) => ({
        ...body, max_completion_tokens: max_tokens, reasoning_effort: 'none', store: false,
      }) : undefined,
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
      maxOutputTokens, temperature: config.name === 'ollama' ? 0 : undefined, maxRetries: 0,
      abortSignal: signal,
    });
    const { inputTokens, outputTokens } = result.usage;
    if (!inputTokens || !outputTokens) return finish(502);
    // GPT-6 Luna standard USD per million tokens: $0.10 input + $0.50 output.
    const estimatedMicroUsd = config.name === 'openai' ? Math.ceil((inputTokens + 5 * outputTokens) / 10) : 0;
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
