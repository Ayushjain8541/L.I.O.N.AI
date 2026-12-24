import assert from 'node:assert/strict'
import { createECDH, randomBytes } from 'node:crypto'
import { createRequire } from 'node:module'
import { test, type TestContext } from 'node:test'
import { createClient } from '@supabase/supabase-js'
import { startDemo } from '../demo/server.ts'

const ece = createRequire(import.meta.url)('http_ece')

async function fixture(t: TestContext, provider: (request: Request) => Promise<Response>) {
  const demo = await startDemo({ port: 0, companionPort: 43116, provider })
  t.after(demo.close)
  async function signIn(name: string) {
    const client = createClient(demo.url, 'local-demo', { auth: { persistSession: false, autoRefreshToken: false } })
    const email = name + '@example.test'
    const { data, error } = await client.auth.verifyOtp({ email, type: 'email', token: '00000000' })
    assert.ifError(error)
    const send = (body: object) => fetch(`${demo.url}/api/circle-alert`, {
      method: 'POST', headers: {
        apikey: 'local-demo', 'Content-Type': 'application/json', authorization: `Bearer ${data.session!.access_token}`,
      },
      body: JSON.stringify(body),
    })
    return { client, send }
  }
  const senior = await signIn('senior')
  const contact = await signIn('contact')
  const other = await signIn('other')
  const { data: pairing } = await senior.client.rpc('circle_invite', { recipient: 'contact@example.test' })
  assert.ok(pairing)
  const accept = async () => assert.ifError((await contact.client.rpc('circle_accept', { invitation: pairing })).error)
  const alert = { pairing, incident: crypto.randomUUID(), kind: 'cancelled', retry: false }
  return { senior, contact, other, pairing, accept, alert }
}

test('without push, one email and one cancelled receipt reach only the accepted contact, even on replay', async t => {
  const sent: Request[] = []
  const { senior, contact, other, accept, pairing, alert } = await fixture(t, async request => {
    sent.push(request)
    return Response.json({ id: crypto.randomUUID() })
  })
  assert.equal((await senior.send(alert)).ok, false)
  await accept()
  for (const actor of [other, contact]) assert.equal((await actor.send(alert)).ok, false)
  assert.equal((await senior.send({ ...alert, text: 'PRIVATE' })).ok, false)
  assert.equal(sent.length, 0)
  const responses = await Promise.all([senior.send(alert), senior.send(alert)])
  assert.ok(responses.every(r => r.ok))
  assert.deepEqual(await (await senior.send({ ...alert, retry: true })).json(), { status: 'email' })
  assert.equal(sent.length, 1)
  const request = sent[0]!
  assert.equal(request.url, 'https://api.resend.com/emails')
  assert.equal(request.method, 'POST')
  assert.ok(request.headers.get('Idempotency-Key'))
  assert.ok(!request.headers.get('Idempotency-Key')!.includes(pairing))
  assert.ok(!request.headers.get('Idempotency-Key')!.includes(alert.incident))
  const mail = await request.json()
  assert.deepEqual(mail.to, ['contact@example.test'])
  assert.match(mail.text, /SGT.*different company.*stopped.*Please call/is)
  assert.match(mail.text, /已停止付款/)
  assert.doesNotMatch(JSON.stringify(mail), /PRIVATE|senior@|18,400|https:|[0-9a-f-]{36}/i)
  const inbox = await contact.client.from('circle_requests').select()
  assert.equal(inbox.data?.length, 1)
  assert.deepEqual(inbox.data![0], {
    id: alert.incident, pair_id: pairing, kind: 'cancelled', sent_at: inbox.data![0].sent_at, acknowledged_at: null,
  })
  assert.deepEqual((await other.client.from('circle_requests').select()).data, [])
  assert.ok((await other.client.rpc('circle_acknowledge', { pairing, request_id: alert.incident })).error)
  assert.equal((await senior.send({ ...alert, kind: 'urgent' })).ok, false)
  assert.deepEqual((await senior.client.rpc('circle_deliveries')).data, [
    { id: alert.incident, pair_id: pairing, status: 'email' },
  ])
  assert.deepEqual((await contact.client.rpc('circle_deliveries')).data, [])
})

function subscription(pairing: string) {
  const device = createECDH('prime256v1')
  const auth = randomBytes(16)
  const params = {
    pairing, endpoint: 'https://fcm.googleapis.com/fcm/send/synthetic-test-only',
    p256dh: device.generateKeys().toString('base64url'), auth_key: auth.toString('base64url'),
  }
  const read = async (request: Request) => ece.decrypt(Buffer.from(await request.arrayBuffer()), {
    version: 'aes128gcm', privateKey: device, authSecret: auth,
  }).toString()
  return { params, read }
}

test('only the accepted contact can register a browser; a signed, encrypted urgent push has no email duplicate', async t => {
  const received: Request[] = []
  const { senior, contact, other, accept, pairing, alert } = await fixture(t, async request => {
    received.push(request)
    return new Response(null, { status: 201 })
  })
  const phone = subscription(pairing)
  assert.ok((await contact.client.rpc('circle_subscribe', phone.params)).error)
  await accept()
  for (const account of [other, senior]) assert.ok((await account.client.rpc('circle_subscribe', phone.params)).error)
  assert.ok((await contact.client.rpc('circle_subscribe', {
    ...phone.params, endpoint: 'https://fcm.googleapis.com.example.test/send',
  })).error)
  assert.ifError((await contact.client.rpc('circle_subscribe', phone.params)).error)
  const urgent = { ...alert, kind: 'urgent' }
  assert.deepEqual(await (await senior.send(urgent)).json(), { status: 'push' })
  assert.deepEqual(await (await senior.send(urgent)).json(), { status: 'push' })
  assert.equal(received.length, 1)
  const push = received[0]!
  assert.equal(push.url, phone.params.endpoint)
  assert.match(push.headers.get('authorization') ?? '', /^vapid t=/)
  assert.equal(push.headers.get('content-encoding'), 'aes128gcm')
  assert.equal(push.redirect, 'error')
  const text = await phone.read(push)
  assert.match(text, /SGT.*scammed.*unknown.*Please call/is)
  assert.doesNotMatch(text, /stopped|transfer|example.test|[0-9a-f-]{36}/i)
  const inbox = await contact.client.from('circle_requests').select()
  assert.equal(inbox.data?.[0].kind, 'urgent')
})

test('rejected push falls back once; retry after two explicit failures reuses the incident and email key', async t => {
  const requests: Request[] = []
  const { senior, contact, accept, pairing, alert } = await fixture(t, async request => {
    requests.push(request)
    if (request.url.startsWith('https://fcm.')) return new Response(null, { status: 410 })
    if (requests.length === 2) return new Response(null, { status: 503 })
    return Response.json({ id: crypto.randomUUID() })
  })
  await accept()
  assert.ifError((await contact.client.rpc('circle_subscribe', subscription(pairing).params)).error)
  assert.deepEqual(await (await senior.send(alert)).json(), { status: 'failed' })
  assert.deepEqual(await (await senior.send(alert)).json(), { status: 'failed' })
  const retry = async () => senior.send({ ...alert, retry: true })
  await Promise.all([retry(), retry()])
  assert.deepEqual(await (await retry()).json(), { status: 'email' })
  assert.deepEqual(requests.map(r => new URL(r.url).hostname), [
    'fcm.googleapis.com', 'api.resend.com', 'fcm.googleapis.com', 'api.resend.com',
  ])
  assert.equal(requests[1]!.headers.get('Idempotency-Key'), requests[3]!.headers.get('Idempotency-Key'))
  assert.deepEqual(await requests[1]!.json(), await requests[3]!.json())
  assert.equal((await contact.client.from('circle_requests').select()).data?.length, 1)
})

test('removal during push blocks the fallback and any retry, even after pairing again', async t => {
  const sent: string[] = []
  const { senior, contact, accept, pairing, alert } = await fixture(t, async request => {
    sent.push(new URL(request.url).hostname)
    assert.ifError((await contact.client.rpc('circle_revoke', { pairing })).error)
    return new Response(null, { status: 410 })
  })
  await accept()
  assert.ifError((await contact.client.rpc('circle_subscribe', subscription(pairing).params)).error)
  assert.equal((await senior.send(alert)).ok, false)
  const again = await senior.client.rpc('circle_invite', { recipient: 'contact@example.test' })
  assert.ifError((await contact.client.rpc('circle_accept', { invitation: again.data })).error)
  assert.equal((await senior.send({ ...alert, retry: true })).ok, false)
  assert.equal((await senior.send(alert)).ok, false)
  assert.deepEqual(sent, ['fcm.googleapis.com'])
  assert.deepEqual((await contact.client.from('circle_requests').select()).data, [])
})

test('lost provider response is unconfirmed; no second notification on refresh or retry', async t => {
  let calls = 0
  const { senior, contact, accept, pairing, alert } = await fixture(t, async () => {
    ++calls
    throw new TypeError('Connection interrupted')
  })
  await accept()
  assert.ifError((await contact.client.rpc('circle_subscribe', subscription(pairing).params)).error)
  assert.deepEqual(await (await senior.send(alert)).json(), { status: 'unknown' })
  assert.deepEqual(await (await senior.send({ ...alert, retry: true })).json(), { status: 'unknown' })
  assert.equal(calls, 1)
})
