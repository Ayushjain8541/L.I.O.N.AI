import { createClient } from '@supabase/supabase-js'
import { deliver } from '#delivery'

function allowed(request: Request) {
  const origin = request.headers.get('origin')
  const extension = process.env.CIRCLE_EXTENSION_ID
  const companion = process.env.CIRCLE_COMPANION_ORIGIN
  if (!origin || process.env.NEXT_PUBLIC_CIRCLE_DEMO_URL || !companion?.startsWith('https://') ||
      !(origin === companion || (extension && /^[a-p]{32}$/.test(extension) &&
        origin === `chrome-extension://${extension}`))) return
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'POST',
    'Access-Control-Allow-Headers': 'authorization, content-type',
    'Cache-Control': 'no-store', Vary: 'Origin',
  }
}

export function OPTIONS(request: Request) {
  const headers = allowed(request)
  return new Response(null, { headers, status: headers ? 204 : 403 })
}

async function read(request: Request) {
  if (!request.body || request.headers.get('content-type') !== 'application/json' ||
      new URL(request.url).search) throw new Error('Invalid request')
  const reader = request.body.getReader()
  const decoder = new TextDecoder()
  let text = ''
  while (true) {
    const chunk = await reader.read()
    if (chunk.done) break
    if (text.length + chunk.value.length > 256) throw new Error('Invalid request')
    text += decoder.decode(chunk.value)
  }
  return JSON.parse(text)
}

// Node only. Never use an unverified JWT, client-supplied user ID, email or
// destination. The synthetic session adapter lives exclusively in demo/.
export async function POST(request: Request) {
  const headers = allowed(request)
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const secret = process.env.CIRCLE_SUPABASE_SECRET_KEY
  const token = request.headers.get('authorization')?.match(/^Bearer (\S+)$/)?.[1]
  if (!headers || !url?.match(/^https:\/\/[a-z0-9-]+\.supabase\.co$/) ||
      !secret?.startsWith('sb_secret_') || !token) return new Response(null, { status: 403 })
  try {
    const body = await read(request)
    const service = createClient(url, secret, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      global: {
        fetch: (input, init) => fetch(input, {
          ...init, cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(3500),
        }),
      },
    })
    const { data: { user }, error } = await service.auth.getUser(token)
    if (error || !user) return new Response(null, { status: 401, headers })
    const key = process.env.RESEND_API_KEY
    const from = process.env.CIRCLE_FROM
    const publicKey = process.env.NEXT_PUBLIC_CIRCLE_VAPID_KEY
    const privateKey = process.env.CIRCLE_VAPID_PRIVATE_KEY
    const subject = process.env.CIRCLE_VAPID_SUBJECT
    const result = await deliver(user.id, body, async params => {
      const { data, error } = await service.rpc('circle_dispatch', params)
      if (error || !data) throw new Error('Unavailable')
      return data
    }, {
      resend: key && from ? { key, from } : undefined,
      vapid: publicKey && privateKey && subject ? { publicKey, privateKey, subject } : undefined,
      send: request => fetch(request),
    })
    return Response.json(result, { headers })
  } catch {
    return new Response(null, { status: 400, headers })
  }
}
