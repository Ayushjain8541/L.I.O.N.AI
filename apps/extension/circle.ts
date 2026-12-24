import { createCircle, type Circle } from '@lion/circle'
import Dexie from 'dexie'

export const companionOrigin = import.meta.env.WXT_COMPANION_URL || 'http://localhost:3000'
let circle: Circle | null | undefined
const db = new Dexie('lion-circle')
db.version(1).stores({ auth: '' })
const auth = db.table<string, string>('auth')

// Pin only the ID already observed as accepted on this device. The server
// still decides whether that exact pairing is authorised at delivery.
const active = 'accepted-pair'
export async function rememberPairing(id?: string) {
  if (id) await auth.put(id, active)
  else await auth.delete(active)
}
export const currentPairing = () => auth.get(active).catch(() => undefined)

// The settings tab and extension worker share this extension-origin session.
export function getCircle() {
  if (circle !== undefined) return circle
  circle = createCircle({
    companionOrigin,
    demoUrl: import.meta.env.WXT_CIRCLE_DEMO_URL,
    url: import.meta.env.WXT_SUPABASE_URL,
    key: import.meta.env.WXT_SUPABASE_PUBLISHABLE_KEY,
    storage: {
      getItem: async key => (await auth.get(key)) ?? null,
      setItem: async (key, data) => { await auth.put(data, key) },
      removeItem: key => auth.delete(key),
    },
  })
  return circle
}
