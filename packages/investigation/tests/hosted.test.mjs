import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { test } from 'node:test';
import { investigate } from '@lion/investigation/server';

test('only a successful conditional reservation permits one paid attempt, even on provider failure', async t => {
  const id = 'b'.repeat(32);
  const secret = 'fake-gateway-credential-for-hosted-test';
  const pass = createHmac('sha256', secret).update(`lion-demo-v1:${id}`).digest('base64url');
  Object.assign(process.env, {
    VERCEL: '1', LION_AI_PROVIDER: 'openai', LION_OPENAI_API_KEY: 'fake-provider-key',
    LION_AI_GATEWAY_SECRET: secret, LION_AI_EXTENSION_ID: id,
    BLOB_READ_WRITE_TOKEN: 'vercel_blob_rw_teststore_synthetic',
  });
  const server = createServer(investigate).listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');
  const send = fetch;
  const post = (token = pass) => send(`http://127.0.0.1:${server.address().port}/api/investigate`, {
    method: 'POST', headers: {
      origin: `chrome-extension://${id}`, authorization: `Bearer ${token}`, 'content-type': 'application/json',
    }, body: JSON.stringify({ kind: 'benefit', scheme: 'cdc', detail: 'mobile' }),
  });
  let stored = null, conflict = false, calls = 0, reads = 0;
  const writes = [];
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    if (String(url) === 'https://api.openai.com/v1/chat/completions') {
      ++calls;
      assert.equal(stored, '20');
      assert.equal(new Headers(init.headers).get('authorization'), 'Bearer fake-provider-key');
      assert.ok(!init.body.includes(pass));
      // Even if the provider fails, its attempt must remain spent.
      return new Response('', { status: 503 });
    }
    if (init.method === 'GET') {
      ++reads;
      assert.match(String(url), /private\.blob\.vercel-storage\.com\/lion-ai-attempts\.txt\?cache=0/);
      if (stored === null) return new Response('', { status: 404 });
      return new Response(stored, { headers: { etag: '"version-19"' } });
    }
    assert.equal(init.method, 'PUT');
    assert.equal(new Headers(init.headers).get('x-if-match'), '"version-19"');
    const value = await new Response(init.body).text();
    writes.push(value);
    if (conflict) return Response.json({ error: { code: 'precondition_failed' } }, { status: 412 });
    stored = value;
    return Response.json({ pathname: 'lion-ai-attempts.txt', etag: '"version-20"' });
  });
  assert.equal((await post('bad')).status, 403);
  assert.equal(reads, 0);
  assert.equal((await post()).status, 503);
  stored = 'corrupt';
  assert.equal((await post()).status, 503);
  stored = '19';
  conflict = true;
  assert.equal((await post()).status, 429);
  assert.equal(calls, 0);
  conflict = false;
  assert.equal((await post()).status, 502);
  assert.equal((await post()).status, 429);
  assert.deepEqual(writes, ['20', '20']);
  assert.equal(calls, 1);
});
