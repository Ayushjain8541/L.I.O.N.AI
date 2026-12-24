import { once } from 'node:events'
import { randomBytes } from 'node:crypto'
import { createServer, type IncomingMessage } from 'node:http'
import { generateVAPIDKeys } from 'web-push'
import { database, dispatcher, request } from './database.ts'
import { deliver } from '../src/delivery.ts'

interface User { id: string; email: string }

async function readBody(req: IncomingMessage) {
  let data = ''
  for await (const chunk of req) {
    data += chunk
    if (data.length > 8192) throw new Error('Body too large')
  }
  return JSON.parse(data || '{}') as Record<string, unknown>
}

/** Volatile, loopback-only test substitute. No live credentials or real emails. */
export async function startDemo({ port, companionPort, provider }: {
  port: number; companionPort: number; provider?: (request: Request) => Promise<Response>
}) {
  const db = await database()
  const vapid = { ...generateVAPIDKeys(), subject: 'mailto:alerts@example.test' }
  const sessions = new Map<string, { user: User; expires: number }>()
  const companion = `http://127.0.0.1:${companionPort}`
  const server = createServer(async (req, res) => {
    const send = (status: number, data?: unknown) => {
      res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
      res.end(JSON.stringify(data))
    }
    const origin = req.headers.origin
    if (req.headers.host !== host || (origin && origin !== companion && !/^chrome-extension:\/\/[a-p]{32}$/.test(origin))) {
      return send(403)
    }
    if (origin) {
      res.setHeader('Access-Control-Allow-Origin', origin)
      res.setHeader('Access-Control-Allow-Headers', 'apikey, authorization, content-type, x-client-info, x-supabase-api-version, accept-profile, content-profile, prefer')
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
    }
    if (req.method === 'OPTIONS') return send(204)
    if (req.headers.apikey !== 'local-demo') return send(401)
    try {
      const route = `${req.method} ${req.url?.split('?')[0]}`
      const body = await readBody(req)
      if (route === 'POST /auth/v1/otp' || route === 'POST /auth/v1/verify') {
        const user = (await db.query<User>('select id, email from auth.users where email = $1', [body.email])).rows[0]
        if (!user) return send(400, { message: 'Choose a demo account' })
        if (route.endsWith('/otp')) return send(200, {})
        if (body.type !== 'email' || body.token !== '00000000') return send(400)
        const token = crypto.randomUUID()
        sessions.set(token, { user, expires: Date.now() + 3600_000 })
        return send(200, {
          user, access_token: token, refresh_token: crypto.randomUUID(), token_type: 'bearer', expires_in: 3600,
        })
      }
      const token = req.headers.authorization?.match(/^Bearer (.+)$/)?.[1] ?? ''
      const session = sessions.get(token)
      if (!session || session.expires < Date.now()) return send(401, { message: 'Sign in' })
      if (route === 'GET /auth/v1/user') return send(200, session.user)
      if (route === 'POST /auth/v1/logout') {
        sessions.delete(token)
        return send(204)
      }
      if (route === 'POST /api/circle-alert') {
        const result = await deliver(session.user.id, body, dispatcher(db), {
          vapid,
          resend: { key: 'local-demo', from: 'alerts@example.test' },
          send: provider ?? (async () => Response.json({ id: crypto.randomUUID() })),
        })
        return send(200, result)
      }
      if (route === 'POST /rest/v1/rpc/circle_demo_subscribe') {
        await request(db, session.user.id, 'POST /rest/v1/rpc/circle_subscribe', {
          pairing: body.pairing, endpoint: 'https://fcm.googleapis.com/fcm/send/synthetic-only',
          p256dh: generateVAPIDKeys().publicKey, auth_key: randomBytes(16).toString('base64url'),
        })
        return send(204)
      }
      const result = await request(db, session.user.id, route, body)
      return send(result === undefined ? 204 : 200, result)
    } catch {
      return send(400, { message: 'Request denied' })
    }
  })
  server.listen(port, '127.0.0.1')
  await once(server, 'listening')
  const address = server.address()
  if (!address || typeof address === 'string') throw new Error('No demo address')
  const host = `127.0.0.1:${address.port}`
  return {
    url: `http://${host}`,
    async close() {
      await new Promise<void>(resolve => server.close(() => resolve()))
      await db.close()
    },
  }
}
