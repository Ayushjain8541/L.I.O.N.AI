import type { Circle } from './client'
import type { AlertKind, Delivery } from '#summary'

export interface Receipt {
  id: string
  pair_id: string
  kind: 'manual' | AlertKind
  delivery?: Delivery
  sent_at: string
  acknowledged_at: string | null
}

const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i

function valid(row: Receipt | undefined): row is Receipt {
  if (!row || !['manual', 'urgent', 'cancelled'].includes(row.kind) || !uuid.test(row.id) || !uuid.test(row.pair_id)) return false
  const sent = Date.parse(row.sent_at)
  return typeof row.sent_at === 'string' && Number.isFinite(sent) &&
    (row.acknowledged_at === null ||
      (typeof row.acknowledged_at === 'string' && Date.parse(row.acknowledged_at) >= sent))
}

/** RLS returns only the signed-in participant's current requests. */
export async function loadRequests({ client }: Circle) {
  const { data, error } = await client.from('circle_requests')
    .select('id,pair_id,kind,sent_at,acknowledged_at').returns<Receipt[]>()
  if (error || !Array.isArray(data) || !data.every(valid)) throw new Error('Requests unavailable')
  if (!data.some(row => row.kind !== 'manual')) return data
  const result = await client.rpc('circle_deliveries').returns<{ pair_id: string; id: string; status: Delivery }[]>()
  const statuses = result.error || !Array.isArray(result.data) ? [] : result.data
  for (const row of data) {
    const reported = statuses.find(s => s.pair_id === row.pair_id && s.id === row.id)
    if (reported && validStatus(reported.status)) row.delivery = reported.status
  }
  return data.sort((a, b) => Date.parse(b.sent_at) - Date.parse(a.sent_at))
}

function validStatus(value: unknown): value is Delivery {
  return value === 'unknown' || value === 'push' || value === 'email' || value === 'failed'
}

export async function sendAlert(circle: Circle, pairing: string, incident: string, kind: AlertKind, retry = false) {
  const { data, error } = await circle.client.auth.getSession()
  if (error || !data.session || !circle.alertUrl) throw new Error('Unavailable')
  const response = await fetch(circle.alertUrl, {
    method: 'POST', redirect: 'error', cache: 'no-store', referrerPolicy: 'no-referrer',
    credentials: 'omit', signal: AbortSignal.timeout(15_000),
    headers: {
      'Content-Type': 'application/json', authorization: `Bearer ${data.session.access_token}`,
      ...(circle.simulation ? { apikey: 'local-demo' } : {}),
    },
    body: JSON.stringify({ pairing, incident, kind, retry }),
  })
  if (!response.ok) throw new Error('Unavailable')
  const { status } = await response.json()
  if (!validStatus(status)) throw new Error('Unconfirmed')
  return status
}

export async function requestHelp({ client }: Circle, pairing: string, requestId: string, previous: string | null) {
  const { data, error } = await client.rpc('circle_request_help', {
    pairing, request_id: requestId, previous,
  }).returns<Receipt[]>()
  const receipt = Array.isArray(data) && data.length === 1 ? data[0] : undefined
  if (error || !valid(receipt) || receipt.kind !== 'manual' || receipt.id !== requestId || receipt.pair_id !== pairing) {
    throw new Error('Send unconfirmed')
  }
  return receipt
}

export async function acknowledge({ client }: Circle, receipt: Receipt) {
  const { data, error } = await client.rpc('circle_acknowledge', {
    pairing: receipt.pair_id, request_id: receipt.id,
  }).returns<Receipt[]>()
  const seen = Array.isArray(data) && data.length === 1 ? data[0] : undefined
  if (error || !valid(seen) || seen.kind !== receipt.kind || !seen.acknowledged_at ||
      seen.id !== receipt.id || seen.pair_id !== receipt.pair_id) {
    throw new Error('Acknowledgement unconfirmed')
  }
  return seen
}
