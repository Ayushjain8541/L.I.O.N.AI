import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { createHmac } from 'node:crypto';
import { after, before, test } from 'node:test';
import { investigate } from '@lion/investigation/server';

const id = 'abcdefghijklmnopabcdefghijklmnop';
const benefit = { kind: 'benefit', scheme: 'cdc', detail: 'mobile' };
const traffic = [];
let providerClosed;
let reply = {};
const provider = createServer(async (req, res) => {
  const hang = reply.hang;
  let data = '';
  for await (const chunk of req) data += chunk;
  traffic.push({ path: req.url, body: JSON.parse(data) });
  if (reply.status) return res.writeHead(reply.status).end('synthetic-provider-error');
  if (hang) {
    res.on('close', () => providerClosed?.resolve());
    return;
  }
  // Ollama's OpenAI-compatible /v1/chat/completions response.
  res.setHeader('content-type', 'application/json');
  res.end(JSON.stringify({
    id: 'chatcmpl-1', object: 'chat.completion', created: 1, model: 'gemma2:9b',
    choices: [{ index: 0, finish_reason: reply.finish ?? 'stop', message: {
      role: 'assistant', content: reply.content ?? '{"check":"cdc-mobile"}',
    } }],
    usage: { prompt_tokens: 140, completion_tokens: reply.tokens ?? 12, total_tokens: 152 },
  }));
});

async function listen(server) {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return server.address().port;
}

let server, endpoint;
before(async () => {
  delete process.env.VERCEL;
  delete process.env.LION_AI_GATEWAY_SECRET;
  delete process.env.LION_OPENAI_API_KEY;
  process.env.LION_AI_PROVIDER = 'ollama';
  process.env.LION_AI_EXTENSION_ID = id;
  process.env.LION_OLLAMA_PORT = String(await listen(provider));
  server = createServer(investigate);
  endpoint = `http://127.0.0.1:${await listen(server)}/api/investigate`;
});
after(async () => {
  provider.close();
  server?.close();
});

function post(facts, headers = {}) {
  return fetch(endpoint, {
    method: 'POST', headers: { origin: `chrome-extension://${id}`, 'content-type': 'application/json', ...headers },
    body: JSON.stringify(facts),
  });
}

test('one synthetic benefit request buys one bounded choice, returning only that choice and usage', async () => {
  const response = await post(benefit);
  assert.equal(response.status, 200);
  assert.match(response.headers.get('cache-control'), /no-store/);
  assert.deepEqual(await response.json(), {
    check: 'cdc-mobile', usage: { inputTokens: 140, outputTokens: 12, estimatedMicroUsd: 0 },
  });
  assert.equal(traffic.length, 1);
  const [{ path, body }] = traffic;
  assert.equal(path, '/v1/chat/completions');
  assert.equal(body.model, 'gemma2:9b');
  assert.equal(body.max_tokens, 48);
  assert.deepEqual(JSON.parse(body.messages.at(-1).content), benefit);
});

test('a public client cannot buy inference, even with a forged extension origin via a proxy', async () => {
  const count = traffic.length;
  assert.equal((await post(benefit, { origin: 'https://page.test' })).status, 403);
  assert.equal((await post(benefit, { 'x-forwarded-for': '192.0.2.1' })).status, 403);
  process.env.LION_AI_GATEWAY_SECRET = 'synthetic-server-only-gateway-header';
  try {
    assert.equal((await post(benefit)).status, 403);
    assert.equal((await post(benefit, { 'x-lion-gateway': 'wrong' })).status, 403);
    assert.equal(traffic.length, count);
    const response = await post(benefit, { 'x-lion-gateway': process.env.LION_AI_GATEWAY_SECRET });
    assert.equal(response.status, 200);
    assert.doesNotMatch(JSON.stringify([await response.json(), traffic.at(-1)]), /synthetic-server-only/);
  } finally {
    delete process.env.LION_AI_GATEWAY_SECRET;
  }
});

test('hosted preflight and pass verification never buy inference; the gateway secret cannot be replayed', async () => {
  const count = traffic.length;
  const origin = `chrome-extension://${id}`;
  const secret = 'synthetic-server-only-gateway-header';
  const pass = createHmac('sha256', secret).update(`lion-demo-v1:${id}`).digest('base64url');
  process.env.VERCEL = '1';
  process.env.LION_AI_GATEWAY_SECRET = secret;
  process.env.LION_AI_PROVIDER = 'openai';
  process.env.LION_OPENAI_API_KEY = 'fake-test-key';
  try {
    const options = await fetch(endpoint, { method: 'OPTIONS', headers: { origin } });
    assert.equal(options.status, 204);
    assert.match(options.headers.get('access-control-allow-headers'), /authorization/);
    const headers = { origin, authorization: `Bearer ${pass}` };
    assert.equal((await fetch(endpoint, { method: 'HEAD', headers })).status, 204);
    assert.equal((await fetch(endpoint, { method: 'HEAD', headers: { origin } })).status, 403);
    assert.equal((await post(benefit)).status, 403);
    assert.equal((await post(benefit, { 'x-lion-gateway': secret })).status, 403);
    assert.equal((await post(benefit, { authorization: `Bearer ${secret}` })).status, 403);
    assert.equal((await post(benefit, { ...headers, origin: 'https://page.test' })).status, 403);
    assert.equal((await post({ ...benefit, name: 'fictional' }, headers)).status, 400);
    delete process.env.LION_AI_GATEWAY_SECRET;
    assert.equal((await post(benefit, headers)).status, 403);
    assert.equal(traffic.length, count);
  } finally {
    delete process.env.VERCEL;
    delete process.env.LION_AI_GATEWAY_SECRET;
    delete process.env.LION_OPENAI_API_KEY;
    process.env.LION_AI_PROVIDER = 'ollama';
  }
});

test('the recording ID needs explicit approval and its own pass, with no impact on the original install', async () => {
  const secret = 'synthetic-server-only-gateway-header';
  const recording = 'c'.repeat(32);
  const count = traffic.length;
  const verify = async (source, signedFor) => {
    const pass = createHmac('sha256', secret).update(`lion-demo-v1:${signedFor}`).digest('base64url');
    const response = await fetch(endpoint, { method: 'HEAD', headers: {
      origin: `chrome-extension://${source}`, authorization: `Bearer ${pass}`,
    } });
    return response.status;
  };
  Object.assign(process.env, { VERCEL: '1', LION_AI_PROVIDER: 'openai',
    LION_AI_GATEWAY_SECRET: secret, LION_OPENAI_API_KEY: 'synthetic-key' });
  delete process.env.LION_AI_RECORDING_ID;
  try {
    assert.equal(await verify(recording, recording), 403);
    process.env.LION_AI_RECORDING_ID = recording;
    assert.equal(await verify(recording, recording), 204);
    assert.equal(await verify(recording, id), 403);
    assert.equal(await verify(id, recording), 403);
    assert.equal(await verify(id, id), 204);
    assert.equal(await verify('e'.repeat(32), recording), 403);
    assert.equal(traffic.length, count);
  } finally {
    delete process.env.LION_AI_RECORDING_ID;
    delete process.env.VERCEL;
    delete process.env.LION_AI_GATEWAY_SECRET;
    delete process.env.LION_OPENAI_API_KEY;
    process.env.LION_AI_PROVIDER = 'ollama';
  }
});

test('missing config, private markers and unrelated or settled facts never reach a model', async () => {
  const count = traffic.length;
  delete process.env.LION_AI_PROVIDER;
  assert.equal((await post(benefit)).status, 503);
  process.env.LION_AI_PROVIDER = 'openai';
  assert.equal((await post(benefit)).status, 503);
  process.env.LION_AI_PROVIDER = 'ollama';
  for (const value of [
    null, { kind: 'benefit' }, { ...benefit, scheme: 'cdc?secret=fictional' },
    { ...benefit, detail: ['mobile'] }, { ...benefit, detail: 'bank' },
    { ...benefit, detail: 'sms-bank' }, { ...benefit, confirmed: true },
    { ...benefit, name: 'Example', text: 'fictional message', secret: 'fictional' },
    { ...benefit, screenshot: 'file', url: 'https://fake.test/?secret=fictional' },
    { ...benefit, consent: true }, { ...benefit, prompt: 'x'.repeat(500) },
  ]) {
    const response = await post(value);
    assert.equal(response.status, 400);
    assert.equal(await response.text(), '');
  }
  assert.equal(traffic.length, count);
});

test('a server-configured small cloud model reports token cost without exposing its credential', async (t) => {
  const send = fetch;
  let authorized = false;
  t.mock.method(globalThis, 'fetch', (url, init) => {
    if (url === endpoint) return send(url, init);
    assert.equal(String(url), 'https://api.openai.com/v1/chat/completions');
    assert.equal(init.redirect, 'error');
    authorized = new Headers(init.headers).get('authorization') === 'Bearer synthetic-key';
    return send(`http://127.0.0.1:${provider.address().port}/v1/chat/completions`, init);
  });
  process.env.LION_OPENAI_API_KEY = 'synthetic-key';
  process.env.LION_AI_PROVIDER = 'openai';
  try {
    const response = await post(benefit);
    assert.equal(response.status, 200);
    assert.equal(authorized, true);
    const { body } = traffic.at(-1);
    assert.equal(body.model, 'gpt-6-luna');
    assert.equal(body.reasoning_effort, 'none');
    assert.equal(body.max_completion_tokens, 48);
    assert.equal(body.max_tokens, undefined);
    assert.equal(body.store, false);
    assert.equal(body.response_format.json_schema.strict, true);
    assert.deepEqual(await response.json(), {
      check: 'cdc-mobile', usage: { inputTokens: 140, outputTokens: 12, estimatedMicroUsd: 20 },
    });
  } finally {
    delete process.env.LION_OPENAI_API_KEY;
    process.env.LION_AI_PROVIDER = 'ollama';
  }
});

test('competing commitments permit a proposed read of available evidence or one clarification', async () => {
  const facts = { kind: 'competing-payments', invoice: 'delivery', available: 'both' };
  try {
    reply = { content: '{"check":"compare-order"}' };
    const response = await post(facts);
    assert.equal(response.status, 200);
    assert.equal((await response.json()).check, 'compare-order');
    assert.deepEqual(JSON.parse(traffic.at(-1).body.messages.at(-1).content), facts);
    assert.equal((await post({ ...facts, available: 'instalment' })).status, 502);
    reply = { content: '{"check":"clarify"}' };
    assert.equal((await (await post({ ...facts, invoice: 'unclear' })).json()).check, 'clarify');
  } finally {
    reply = {};
  }
});

test('only a tentative purchase corresponding to a permitted read can be proposed', async () => {
  const facts = { kind: 'competing-payments', invoice: 'delivery', available: 'both' };
  try {
    reply = { content: '{"check":"propose-order"}' };
    const response = await post(facts);
    assert.equal(response.status, 200);
    assert.equal((await response.json()).proposal, 'order');
    for (const proposal of ['instalment', { confirmed: true }, 'consent']) {
      reply = { content: JSON.stringify({ check: 'compare-order', proposal }) };
      assert.equal((await post(facts)).status, 502);
    }
  } finally {
    reply = {};
  }
});

test('hostile output, exhausted tokens and outages yield no instruction and no retry', async () => {
  try {
    for (reply of [
      { content: 'not JSON' }, { content: '{"check":"gst-payout"}' },
      { content: '{"check":"cdc-mobile","source":"https://fake.test","confirmed":true,"consent":true}' },
      { content: '{"check":"approve-transfer"}' }, { tokens: 49 }, { finish: 'length' }, { status: 503 },
    ]) {
      const count = traffic.length;
      const response = await post(benefit);
      assert.equal(response.status, 502);
      assert.equal(await response.text(), '');
      assert.equal(traffic.length, count + 1);
      assert.equal(response.headers.get('x-lion-model-calls'), '1');
    }
  } finally {
    reply = {};
  }
});

test('a stalled model times out and a second request cannot overlap it', { timeout: 16_000 }, async () => {
  reply = { hang: true };
  const started = once(provider, 'request');
  const pending = post(benefit);
  await started;
  reply = {};
  const response = await post(benefit);
  assert.equal(response.status, 429);
  assert.equal((await pending).status, 504);
});

test('the payment service disconnects a stalled provider inside the bank hold even if the caller stays connected',
  { timeout: 3500 }, async () => {
    const start = performance.now();
    providerClosed = Promise.withResolvers();
    reply = { hang: true };
    try {
      const response = await post({ kind: 'competing-payments', invoice: 'delivery', available: 'both' });
      assert.equal(response.status, 504);
      assert.equal(response.headers.get('x-lion-model-calls'), '1');
      await providerClosed.promise;
      assert.ok(performance.now() - start < 2500);
    } finally {
      providerClosed = undefined;
      reply = {};
    }
  });

test('the server enforces an independent ceiling across repeated requests', async () => {
  for (let i = 0; i < 21; ++i) {
    const count = traffic.length;
    const response = await post(benefit);
    if (response.status === 429) {
      assert.equal(traffic.length, count);
      return;
    }
    assert.equal(response.status, 200);
  }
  assert.fail('expected a bounded number of requests per minute');
});
