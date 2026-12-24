import { generateRequestDetails, type PushSubscription, type VapidKeys } from 'web-push'
import { createHash } from 'node:crypto'
import { summary, type Delivery } from '#summary'

interface Claim {
  status?: Delivery
  time?: string
  email?: string
  device?: PushSubscription
}

export type Dispatch = (params: {
  sender: string; pairing: string; incident: string; category: string; operation: string; attempt: string
}) => Promise<Claim>

interface Providers {
  vapid?: VapidKeys & { subject: string }
  resend?: { key: string; from: string }
  send: (request: Request) => Promise<Response>
}

const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/

async function push(providers: Providers, device: PushSubscription, text: string): Promise<Delivery> {
  if (!providers.vapid) return 'failed'
  let request: Request
  try {
    const { headers, body } = generateRequestDetails(device, text, {
      vapidDetails: providers.vapid, TTL: 300, urgency: 'high',
    })
    request = new Request(device.endpoint, {
      method: 'POST', headers, body: new Uint8Array(body), redirect: 'error', signal: AbortSignal.timeout(3500),
    })
  } catch {
    return 'failed'
  }
  return (await providers.send(request)).ok ? 'push' : 'failed'
}

async function email(providers: Providers, claim: Claim, id: string, text: string): Promise<Delivery> {
  if (!providers.resend || !claim.email) return 'failed'
  const { key, from } = providers.resend
  const request = new Request('https://api.resend.com/emails', {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(3500),
    headers: { authorization: `Bearer ${key}`, 'Idempotency-Key': id, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from, to: [claim.email], subject: 'L.I.O.N. · Please call now / 请马上来电', text }),
  })
  const result = await providers.send(request)
  if (!result.ok) return 'failed'
  const data = await result.json()
  return typeof data?.id === 'string' && data.id ? 'email' : 'unknown'
}

export async function deliver(sender: string, body: Record<string, unknown>, dispatch: Dispatch, providers: Providers) {
  const { pairing, incident, kind, retry } = body
  if (Object.keys(body).length !== 4 || typeof pairing !== 'string' || !uuid.test(pairing) ||
      typeof incident !== 'string' || !uuid.test(incident) || typeof retry !== 'boolean' ||
      (kind !== 'cancelled' && kind !== 'urgent')) throw new Error('Invalid alert')
  const attempt = crypto.randomUUID()
  const step = (operation: string) => dispatch({ sender, pairing, incident, category: kind, attempt, operation })
  const claim = await step(retry ? 'retry' : 'start')
  if (claim.status) return { status: claim.status }
  if (!claim.time) throw new Error('Unavailable')
  const time = new Date(claim.time).toLocaleString('en-SG', {
    timeZone: 'Asia/Singapore', dateStyle: 'medium', timeStyle: 'short',
  })
  const text = `${time} SGT\n${summary(kind, false)}\n${summary(kind, true)}`
  // A dropped connection may hide a successful hand-off. Leave it unknown.
  let status = claim.device ? await push(providers, claim.device, text).catch(() => 'unknown') : 'failed'
  if (status === 'failed') {
    const fresh = claim.device ? await step('fallback') : claim
    if (fresh.status) return { status: fresh.status }
    const key = createHash('sha256').update(`${pairing}/${incident}`).digest('base64url')
    status = await email(providers, fresh, key, text).catch(() => 'unknown')
  }
  await step(status)
  return { status }
}
