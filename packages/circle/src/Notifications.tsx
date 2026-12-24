import { useState } from 'react'
import type { Circle } from '@lion/circle'

export function Notifications({ circle, pairing, zh, pushKey }: {
  circle: Circle; pairing: string; zh: boolean; pushKey?: string
}) {
  const [state, setState] = useState<'ready' | 'pending' | 'failed' | 'enabled'>('ready')
  async function enable() {
    setState('pending')
    try {
      if (circle.simulation) {
        const { error } = await circle.client.rpc('circle_demo_subscribe', { pairing })
        return setState(error ? 'failed' : 'enabled')
      }
      if (!pushKey) throw new Error('Missing app key')
      const registration = await navigator.serviceWorker.register('/circle-alerts.js', { scope: '/circle' })
      await navigator.serviceWorker.ready
      const device = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: pushKey })
      const { endpoint, keys } = device.toJSON()
      if (!endpoint || !keys) throw new Error('Missing subscription')
      const { error } = await circle.client.rpc('circle_subscribe', {
        pairing, endpoint, p256dh: keys.p256dh, auth_key: keys.auth,
      })
      if (error) throw error
      setState('enabled')
    } catch {
      setState('failed')
    }
  }
  return (
    <details>
      <summary>{zh ? '设备通知' : 'Device notifications'}</summary>
      <p>{zh ? '请只在私人设备上开启。此设备会取代之前的设备，锁屏也可能显示提醒。'
        : 'Use a private device. This replaces the previous device and may show alerts on the lock screen.'}</p>
      {state !== 'enabled' && (
        <button disabled={state === 'pending'} onClick={event => { if (event.isTrusted) void enable() }}>
          {circle.simulation ? (zh ? '模拟推送' : 'Simulate push') : (zh ? '开启通知' : 'Enable notifications')}
        </button>
      )}
      <p role="status">
        {state === 'enabled' && (circle.simulation
          ? (zh ? '已开启模拟推送。' : 'Simulated push enabled.')
          : (zh ? '已在此设备上开启通知。' : 'Notifications enabled on this device.'))}
        {state === 'failed' && (zh ? '无法开启通知。请在信任圈查看提醒。' : 'Couldn’t enable notifications. Check your Trusted Circle inbox.')}
      </p>
    </details>
  )
}

export async function unsubscribeDevice() {
  if (!navigator.serviceWorker) return
  const registration = await navigator.serviceWorker.getRegistration('/circle')
  const device = await registration?.pushManager.getSubscription()
  await device?.unsubscribe()
}
