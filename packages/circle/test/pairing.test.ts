import assert from 'node:assert/strict'
import { afterEach, beforeEach, test } from 'node:test'
import { createClient } from '@supabase/supabase-js'
import { startDemo } from '../demo/server.ts'

let demo: Awaited<ReturnType<typeof startDemo>>
beforeEach(async () => { demo = await startDemo({ port: 0, companionPort: 43107 }) })
afterEach(async () => demo?.close())

async function signIn(name: string) {
  const client = createClient(demo.url, 'local-demo', {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const email = `${name}@example.test`
  const { error } = await client.auth.signInWithOtp({ email })
  assert.ifError(error)
  const verified = await client.auth.verifyOtp({ email, type: 'email', token: '00000000' })
  assert.ifError(verified.error)
  assert(verified.data.user)
  return { client, id: verified.data.user.id }
}

test('only the invited account can activate sharing, and the senior sees mutual consent', async () => {
  const senior = await signIn('senior')
  const contact = await signIn('contact')
  const invite = await senior.client.rpc('circle_invite', { recipient: 'Contact@example.test' })
  assert.ifError(invite.error)
  const pending = await contact.client.from('circle_pairs').select()
  assert.ifError(pending.error)
  assert.equal(pending.data?.length, 1)
  const pair = pending.data![0]
  assert.equal(pair.senior_id, senior.id)
  assert.equal(pair.contact_id, null)
  assert.equal(pair.accepted_at, null)
  const accept = await contact.client.rpc('circle_accept', { invitation: pair.id })
  assert.ifError(accept.error)
  const active = await senior.client.from('circle_pairs').select()
  assert.ifError(active.error)
  assert.equal(active.data?.[0].contact_id, contact.id)
  assert.ok(active.data?.[0].accepted_at)
})

test('another account cannot view or change an invitation or a pair; revocation retires both', async () => {
  const senior = await signIn('senior')
  const contact = await signIn('contact')
  const other = await signIn('other')
  const { data: invitation } = await senior.client.rpc('circle_invite', { recipient: 'contact@example.test' })
  assert.ok(invitation)
  const pairs = async (account: typeof senior) => {
    const result = await account.client.from('circle_pairs').select()
    assert.ifError(result.error)
    return result.data
  }
  assert.deepEqual(await pairs(other), [])
  for (const account of [senior, other]) {
    assert.ok((await account.client.rpc('circle_accept', { invitation })).error)
  }
  assert.ok((await other.client.rpc('circle_revoke', { pairing: invitation })).error)
  assert.ifError((await contact.client.rpc('circle_accept', { invitation })).error)
  assert.ok((await contact.client.rpc('circle_accept', { invitation })).error)
  assert.deepEqual(await pairs(other), [])
  assert.ok((await other.client.rpc('circle_revoke', { pairing: invitation })).error)
  assert.equal((await pairs(contact))?.length, 1)
  assert.ifError((await senior.client.rpc('circle_revoke', { pairing: invitation })).error)
  assert.deepEqual(await pairs(senior), [])
  assert.deepEqual(await pairs(contact), [])
  assert.ok((await contact.client.rpc('circle_accept', { invitation })).error)
})

test('an expired invitation disappears for both parties and cannot compete with a fresh one', async t => {
  const senior = await signIn('senior')
  const { data: invitation } = await senior.client.rpc('circle_invite', { recipient: 'contact@example.test' })
  assert.ok(invitation)
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() + 25 * 3600_000 })
  const contact = await signIn('contact')
  assert.deepEqual((await contact.client.from('circle_pairs').select()).data, [])
  assert.ok((await contact.client.rpc('circle_accept', { invitation })).error)
  const again = await signIn('senior')
  assert.deepEqual((await again.client.from('circle_pairs').select()).data, [])
  const fresh = await again.client.rpc('circle_invite', { recipient: 'contact@example.test' })
  assert.ifError(fresh.error)
  assert.notEqual(fresh.data, invitation)
})

test('the invitee can decline, and a stale decision cannot accept a later invitation', async () => {
  const senior = await signIn('senior')
  const contact = await signIn('contact')
  const other = await signIn('other')
  const invite = () => senior.client.rpc('circle_invite', { recipient: 'contact@example.test' })
  assert.ok((await senior.client.rpc('circle_invite', { recipient: 'SENIOR@example.test' })).error)
  const { data: invitation } = await invite()
  assert.ok(invitation)
  assert.ok((await other.client.rpc('circle_decline', { invitation })).error)
  assert.ifError((await contact.client.rpc('circle_decline', { invitation })).error)
  assert.deepEqual((await senior.client.from('circle_pairs').select()).data, [])
  const fresh = await invite()
  assert.ifError(fresh.error)
  assert.ok((await contact.client.rpc('circle_accept', { invitation })).error)
  const respond = () => contact.client.rpc('circle_accept', { invitation: fresh.data })
  const results = await Promise.all([respond(), respond()])
  assert.equal(results.filter(result => !result.error).length, 1)
  assert.ok((await invite()).error)
  assert.ok((await contact.client.rpc('circle_decline', { invitation: fresh.data })).error)
  assert.ifError((await contact.client.rpc('circle_revoke', { pairing: fresh.data })).error)
  assert.deepEqual((await senior.client.from('circle_pairs').select()).data, [])
})

test('the demo rejects foreign origins, unsigned requests and unknown users; sign-out ends access', async () => {
  const options = { headers: { apikey: 'local-demo' } }
  assert.equal((await fetch(demo.url + '/rest/v1/circle_pairs', options)).status, 401)
  const foreign = await fetch(demo.url + '/auth/v1/verify', {
    method: 'POST', headers: { ...options.headers, origin: 'https://shop.test' },
    body: JSON.stringify({ type: 'email', email: 'senior@example.test', token: '00000000' }),
  })
  assert.equal(foreign.status, 403)
  const { client } = await signIn('contact')
  assert.ok((await client.auth.signInWithOtp({ email: 'unknown@example.test' })).error)
  const session = (await client.auth.getSession()).data.session
  assert.ok(session)
  assert.ifError((await client.auth.getUser()).error)
  assert.ifError((await client.auth.signOut({ scope: 'local' })).error)
  const expired = await fetch(demo.url + '/rest/v1/circle_pairs', {
    headers: { ...options.headers, authorization: `Bearer ${session.access_token}` },
  })
  assert.equal(expired.status, 401)
})

test('only an accepted senior can put a minimal call request in the paired inbox', async () => {
  const senior = await signIn('senior')
  const contact = await signIn('contact')
  const other = await signIn('other')
  const { data: pairing } = await senior.client.rpc('circle_invite', { recipient: 'contact@example.test' })
  assert.ok(pairing)
  const send = (account: typeof senior) =>
    account.client.rpc('circle_request_help', { pairing, previous: null, request_id: crypto.randomUUID() })
  assert.ok((await send(senior)).error)
  assert.ifError((await contact.client.rpc('circle_accept', { invitation: pairing })).error)
  for (const account of [other, contact]) assert.ok((await send(account)).error)
  const sent = await send(senior)
  assert.ifError(sent.error)
  const inbox = await contact.client.from('circle_requests').select()
  assert.ifError(inbox.error)
  assert.equal(inbox.data?.length, 1)
  const request = inbox.data![0]!
  assert.deepEqual(inbox.data, sent.data)
  assert.match(request.id, /^[0-9a-f-]{36}$/)
  assert.ok(Number.isFinite(Date.parse(request.sent_at)))
  assert.deepEqual(request, {
    id: request.id, pair_id: pairing, kind: 'manual', sent_at: request.sent_at, acknowledged_at: null,
  })
  assert.deepEqual((await other.client.from('circle_requests').select()).data, [])
})

async function acceptedPair() {
  const senior = await signIn('senior')
  const contact = await signIn('contact')
  const { data: pairing } = await senior.client.rpc('circle_invite', { recipient: 'contact@example.test' })
  assert.ok(pairing)
  assert.ifError((await contact.client.rpc('circle_accept', { invitation: pairing })).error)
  return { senior, contact, pairing }
}

test('only the contact can mark the request seen, once, without changing the pairing', async () => {
  const { senior, contact, pairing } = await acceptedPair()
  const other = await signIn('other')
  const original = await senior.client.from('circle_pairs').select()
  const sent = await senior.client.rpc('circle_request_help', { pairing, previous: null, request_id: crypto.randomUUID() })
  assert.ifError(sent.error)
  const request = sent.data[0]
  const acknowledge = (account: typeof senior) =>
    account.client.rpc('circle_acknowledge', { pairing, request_id: request.id })
  for (const account of [other, senior]) assert.ok((await acknowledge(account)).error)
  assert.deepEqual((await senior.client.from('circle_requests').select()).data, [request])
  const seen = await acknowledge(contact)
  assert.ifError(seen.error)
  const acknowledged_at = seen.data[0].acknowledged_at
  assert.ok(Date.parse(acknowledged_at) >= Date.parse(request.sent_at))
  assert.deepEqual(seen.data, [{ ...request, acknowledged_at }])
  assert.deepEqual((await acknowledge(contact)).data, seen.data)
  assert.deepEqual((await senior.client.from('circle_requests').select()).data, seen.data)
  assert.deepEqual((await senior.client.from('circle_pairs').select()).data, original.data)
})

test('lost responses and concurrent retries keep one receipt; a new request needs a fresh acknowledgement', async () => {
  const { senior, contact, pairing } = await acceptedPair()
  const initial = crypto.randomUUID()
  const replacement = crypto.randomUUID()
  const send = (previous: string | null) =>
    senior.client.rpc('circle_request_help', { pairing, previous, request_id: previous ? replacement : initial })
  const [first, retry] = await Promise.all([send(null), send(null)])
  assert.ifError(first.error)
  assert.deepEqual(retry.data, first.data)
  const request_id = first.data[0].id
  const seen = await contact.client.rpc('circle_acknowledge', { pairing, request_id })
  assert.ifError(seen.error)
  assert.deepEqual((await send(null)).data, seen.data)
  const next = await send(request_id)
  assert.ifError(next.error)
  assert.notEqual(next.data[0].id, request_id)
  assert.equal(next.data[0].acknowledged_at, null)
  assert.ok((await contact.client.rpc('circle_acknowledge', { pairing, request_id })).error)
  assert.deepEqual((await send(request_id)).data, next.data)
  assert.deepEqual((await contact.client.from('circle_requests').select()).data, next.data)
})

test('a stale tab cannot claim a different receipt or send after removal and re-pairing', async () => {
  const { senior, contact, pairing } = await acceptedPair()
  const request_id = crypto.randomUUID()
  const send = (id: string) =>
    senior.client.rpc('circle_request_help', { pairing, previous: null, request_id: id })
  assert.ifError((await send(request_id)).error)
  assert.ok((await send(crypto.randomUUID())).error)
  assert.ifError((await contact.client.rpc('circle_revoke', { pairing })).error)
  await acceptedPair()
  assert.ok((await send(request_id)).error)
  assert.ok((await send(crypto.randomUUID())).error)
  assert.ok((await contact.client.rpc('circle_acknowledge', { pairing, request_id })).error)
  for (const account of [senior, contact]) {
    assert.deepEqual((await account.client.from('circle_requests').select()).data, [])
  }
})
