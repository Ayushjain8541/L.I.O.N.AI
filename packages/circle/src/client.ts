import { createClient, type SupabaseClient, type SupportedStorage } from '@supabase/supabase-js'

export interface Circle {
  client: SupabaseClient
  simulation: boolean
  alertUrl: string
}

export interface Pair {
  id: string
  senior_id: string
  senior_email: string
  contact_email: string
  contact_id: string | null
  invited_at: string
  expires_at: string
  accepted_at: string | null
}

interface Config {
  demoUrl?: string
  companionOrigin: string
  url?: string
  key?: string
  storage?: SupportedStorage
}

const loopback = /^http:\/\/127\.0\.0\.1:\d{1,5}$/

// All URLs come from deployment configuration. Never accept a page-supplied
// endpoint, redirect token, or a fallback from hosted auth to synthetic auth.
export function createCircle({ demoUrl, companionOrigin, url, key, storage: sessionStore }: Config): Circle | null {
  if (demoUrl) {
    if (url || key || !loopback.test(demoUrl) || !loopback.test(companionOrigin)) return null
    url = demoUrl
    key = 'local-demo'
  } else if (!url?.match(/^https:\/\/[a-z0-9-]+\.supabase\.co$/) || !key?.startsWith('sb_publishable_') ||
      !URL.canParse(companionOrigin) || new URL(companionOrigin).protocol !== 'https:' ||
      new URL(companionOrigin).origin !== companionOrigin) {
    return null
  }
  const client = createClient(url, key, {
    auth: {
      persistSession: true, storage: sessionStore, storageKey: `lion-circle:${url}`,
      detectSessionInUrl: false, autoRefreshToken: false,
    },
    global: {
      fetch: (input, init) => fetch(input, {
        ...init, redirect: 'error', cache: 'no-store', referrerPolicy: 'no-referrer',
        signal: AbortSignal.any([AbortSignal.timeout(10_000), ...(init?.signal ? [init.signal] : [])]),
      }),
    },
  })
  return { client, simulation: !!demoUrl, alertUrl: `${demoUrl || companionOrigin}/api/circle-alert` }
}

/** Fresh RLS read. Only `outgoing` with an accepted contact permits sharing. */
export async function loadCircle({ client }: Circle) {
  const auth = await client.auth.getSession()
  if (auth.error) throw auth.error
  if (!auth.data.session) return null
  const { data: { user }, error } = await client.auth.getUser()
  if (error || !user?.email) throw new Error('Sign in again')
  const result = await client.from('circle_pairs').select().returns<Pair[]>()
  if (result.error) throw result.error
  return {
    user,
    outgoing: result.data.find(pair => pair.senior_id === user.id),
    incoming: result.data.filter(pair => pair.senior_id !== user.id),
  }
}

export type Membership = NonNullable<Awaited<ReturnType<typeof loadCircle>>>
