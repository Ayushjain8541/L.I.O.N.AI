import type { Circle } from '@lion/circle'

export interface Participant {
  circle: Circle
  pairing: string
  senior: boolean
  zh: boolean
}

export function ReceiptTime({ at, zh }: { at: string; zh: boolean }) {
  return <time dateTime={at}>{new Date(at).toLocaleString(zh ? 'zh-SG' : 'en-SG', {
    timeZone: 'Asia/Singapore', dateStyle: 'medium', timeStyle: 'short',
  })} {zh ? '新加坡时间' : 'SGT'}</time>
}
