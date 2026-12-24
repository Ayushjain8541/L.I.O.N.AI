import { useState } from 'react'
import type { Circle } from '@lion/circle'
import { acknowledge, sendAlert, type Receipt } from '@lion/circle/requests'
import { deliveryText, summary } from '#summary'

export function UrgentReport({ circle, pairing, zh, refresh, previous }: {
  circle: Circle; pairing: string; zh: boolean; refresh: () => void; previous: boolean
}) {
  const [attempt, setAttempt] = useState<string>()
  const [pending, setPending] = useState(false)

  async function report() {
    const id = attempt ?? crypto.randomUUID()
    setPending(true)
    setAttempt(id)
    try {
      await sendAlert(circle, pairing, id, 'urgent')
      refresh()
    } catch {
      setPending(false)
    }
  }
  return (
    <details>
      <summary>{previous ? (zh ? '报告另一件紧急情况' : 'Report another incident')
        : (zh ? '我急需帮助' : 'I need urgent help')}</summary>
      <p>{zh ? '向可信联系人发送：' : 'Alert your trusted contact:'} “{summary('urgent', zh)}”</p>
      <button disabled={pending} onClick={event => { if (event.isTrusted) void report() }}>
        {attempt && !pending ? (zh ? '重试' : 'Try again') : (zh ? '发送紧急提醒' : 'Send urgent alert')}
      </button>
      <p role="status">{pending ? (zh ? '正在发送…' : 'Sending…') : attempt && deliveryText('unknown', zh)}</p>
    </details>
  )
}

export function Alert({ circle, receipt, senior, zh }: {
  circle: Circle; receipt: Receipt; senior: boolean; zh: boolean
}) {
  const [seen, setSeen] = useState(!!receipt.acknowledged_at)
  const [delivery, setDelivery] = useState(receipt.delivery)
  const [state, setState] = useState<'ready' | 'pending' | 'failed'>('ready')
  if (receipt.kind === 'manual') return null
  const title = receipt.kind === 'cancelled'
    ? (zh ? '已停止付款' : 'Payment stopped')
    : (zh ? '紧急求助' : 'Urgent help')
  async function respond() {
    setState('pending')
    try {
      if (senior && receipt.kind !== 'manual') {
        setDelivery(await sendAlert(circle, receipt.pair_id, receipt.id, receipt.kind, true))
      } else {
        await acknowledge(circle, receipt)
        setSeen(true)
      }
      setState('ready')
    } catch {
      setState('failed')
    }
  }
  const message = seen ? (zh ? '已确认收到' : 'Acknowledged')
    : state === 'pending' ? (zh ? '正在发送…' : 'Sending…')
    : senior ? deliveryText(state === 'failed' ? 'unknown' : delivery ?? 'unknown', zh)
    : state === 'failed' ? (zh ? '无法确认。请刷新或直接致电。' : 'Couldn’t confirm. Refresh or call directly.')
    : (zh ? '确认只表示看到提醒，不代表批准付款。' : 'This only confirms you saw the alert. It doesn’t approve a payment.')
  return (
    <section className="circle-terms" aria-label={title}>
      <strong>{title}</strong>
      <p><time dateTime={receipt.sent_at}>{new Date(receipt.sent_at).toLocaleString(zh ? 'zh-SG' : 'en-SG', {
        timeZone: 'Asia/Singapore', dateStyle: 'medium', timeStyle: 'short',
      })} {zh ? '新加坡时间' : 'SGT'}</time></p>
      {!senior && state !== 'failed' && <p>{summary(receipt.kind, zh)}</p>}
      <p role="status" aria-label={title}>{message}</p>
      {(!senior || delivery === 'failed') && !seen && state !== 'failed' && (
        <button className={senior ? undefined : 'circle-primary'} disabled={state === 'pending'}
          onClick={event => { if (event.isTrusted) void respond() }}>
          {senior ? (zh ? '重新发送提醒' : 'Retry alert') : (zh ? '我已看到' : 'I’ve seen this')}
        </button>
      )}
    </section>
  )
}
