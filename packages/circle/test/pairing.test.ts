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
