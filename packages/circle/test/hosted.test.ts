import assert from 'node:assert/strict'
import { test } from 'node:test'
import { POST, OPTIONS } from '@lion/circle/server'

test('hosted alert accepts only a verified session from the configured app; demo credentials have no authority', async t => {
  // This file runs in its own test process. Intercept every SDK and provider call.
  const extension = 'a'.repeat(32)
  const origin = `chrome-extension://${extension}`
  const project = 'https://fixture.supabase.co'
  Object.assign(process.env, {
    NEXT_PUBLIC_CIRCLE_DEMO_URL: '', NEXT_PUBLIC_SUPABASE_URL: project,
    CIRCLE_SUPABASE_SECRET_KEY: 'sb_secret_synthetic', CIRCLE_EXTENSION_ID: extension,
    CIRCLE_COMPANION_ORIGIN: 'https://companion.example.test', RESEND_API_KEY: 'synthetic',
    CIRCLE_FROM: 'alerts@example.test',
  })
  const sender = crypto.randomUUID()
  const traffic: string[] = []
  t.mock.method(globalThis, 'fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = new Request(input, init)
    traffic.push(request.url)
    if (request.url === `${project}/auth/v1/user`) {
      return request.headers.get('authorization') === 'Bearer verified-fixture'
        ? Response.json({ id: sender, email: 'senior@example.test' })
        : Response.json({ message: 'Denied' }, { status: 401 })
    }
    if (request.url === `${project}/rest/v1/rpc/circle_dispatch`) {
      const params = await request.json()
      assert.equal(params.sender, sender)
      return Response.json(params.operation === 'start'
        ? { email: 'contact@example.test', time: '2026-12-24T04:00:00Z' } : { status: 'email' })
    }
    if (request.url === 'https://api.resend.com/emails') return Response.json({ id: crypto.randomUUID() })
    throw new Error('Unexpected destination')
  })
  const request = (source: string, bearer: string, method = 'POST') => new Request('https://companion.example.test/api/circle-alert', {
    method, headers: { 'Content-Type': 'application/json', origin: source, authorization: `Bearer ${bearer}` },
    body: JSON.stringify({ pairing: crypto.randomUUID(), incident: crypto.randomUUID(), kind: 'urgent', retry: false }),
  })
  assert.equal((await OPTIONS(request(origin, '', 'OPTIONS'))).headers.get('access-control-allow-origin'), origin)
  assert.equal((await POST(request('https://foreign.test', 'verified-fixture'))).ok, false)
  assert.equal(traffic.length, 0)
  assert.equal((await POST(request(origin, 'local-demo'))).ok, false)
  assert.deepEqual(traffic, [`${project}/auth/v1/user`])
  const sent = await POST(request(origin, 'verified-fixture'))
  assert.deepEqual(await sent.json(), { status: 'email' })
  assert.equal(traffic.filter(url => url.startsWith('https://api.resend.com')).length, 1)
  process.env.NEXT_PUBLIC_CIRCLE_DEMO_URL = 'http://127.0.0.1:43207'
  assert.equal((await POST(request(origin, 'verified-fixture'))).ok, false)
})
