import { createCircle, type Circle } from '@lion/circle'

let circle: Circle | null | undefined

export function getCircle() {
  if (typeof window === 'undefined') return null
  if (circle === undefined) {
    circle = createCircle({
      companionOrigin: window.location.origin,
      demoUrl: process.env.NEXT_PUBLIC_CIRCLE_DEMO_URL,
      url: process.env.NEXT_PUBLIC_SUPABASE_URL,
      key: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    })
  }
  return circle
}
