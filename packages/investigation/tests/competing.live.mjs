import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { test } from 'node:test';
import { investigate } from '@lion/investigation/server';

// Explicit opt-in only. Fixed loopback endpoint; never read a cloud credential.
test('live local model chooses a different read-only comparison when the invoice context changes', async () => {
  const id = 'abcdefghijklmnopabcdefghijklmnop';
  process.env.LION_AI_EXTENSION_ID = id;
  process.env.LION_AI_PROVIDER = 'ollama';
  process.env.LION_OLLAMA_PORT = '11434';
  const server = createServer(investigate).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const observed = [];
  try {
    for (const invoice of ['handover', 'delivery', 'unclear']) {
      const start = performance.now();
      const response = await fetch(`http://127.0.0.1:${server.address().port}/api/investigate`, {
        method: 'POST', headers: { origin: `chrome-extension://${id}`, 'content-type': 'application/json' },
        body: JSON.stringify({ kind: 'competing-payments', invoice, available: 'both' }),
      });
      assert.equal(response.status, 200);
      const { check, usage } = await response.json();
      console.info('Synthetic Ollama selection', { check, ...usage, elapsedMs: Math.round(performance.now() - start) });
      observed.push(check);
    }
    assert.deepEqual(observed, ['compare-instalment', 'compare-order', 'clarify']);
  } finally {
    server.close();
  }
});
