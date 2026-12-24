import type { Circle } from './client'

export interface Receipt {
  id: string
  pair_id: string
  kind: 'manual'
  sent_at: string
  acknowledged_at: string | null
}

const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i

function valid(row: Receipt | undefined): row is Receipt {
  if (!row || row.kind !== 'manual' || !uuid.test(row.id) || !uuid.test(row.pair_id)) return false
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
  return data
}

export async function requestHelp({ client }: Circle, pairing: string, requestId: string, previous: string | null) {
  const { data, error } = await client.rpc('circle_request_help', {
    pairing, request_id: requestId, previous,
  }).returns<Receipt[]>()
  const receipt = Array.isArray(data) && data.length === 1 ? data[0] : undefined
  if (error || !valid(receipt) || receipt.id !== requestId || receipt.pair_id !== pairing) {
    throw new Error('Send unconfirmed')
  }
  return receipt
}

export async function acknowledge({ client }: Circle, receipt: Receipt) {
  const { data, error } = await client.rpc('circle_acknowledge', {
    pairing: receipt.pair_id, request_id: receipt.id,
  }).returns<Receipt[]>()
  const seen = Array.isArray(data) && data.length === 1 ? data[0] : undefined
  if (error || !valid(seen) || !seen.acknowledged_at || seen.id !== receipt.id || seen.pair_id !== receipt.pair_id) {
    throw new Error('Acknowledgement unconfirmed')
  }
  return seen
}
