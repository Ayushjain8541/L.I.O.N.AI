import { useState } from 'react'
import type { Circle } from '@lion/circle'
import { acknowledge, requestHelp, type Receipt } from '@lion/circle/requests'

interface Props {
  circle: Circle
  pairing: string
  senior: boolean
  zh: boolean
  initial?: Receipt
}

export function Help({ circle, pairing, senior, zh, initial }: Props) {
  const [receipt, setReceipt] = useState(initial)
  const [state, setState] = useState<'ready' | 'pending' | 'failed'>('ready')
  const [attempt, setAttempt] = useState<string>()
  const pending = state === 'pending'
  const failed = state === 'failed'

  async function submit() {
    setState('pending')
    try {
      if (senior) {
        const id = attempt ?? crypto.randomUUID()
        setAttempt(id)
        setReceipt(await requestHelp(circle, pairing, id, receipt?.id ?? null))
        setAttempt(undefined)
      } else if (receipt) {
        setReceipt(await acknowledge(circle, receipt))
      }
      setState('ready')
    } catch {
      setState('failed')
    }
  }

  if (!senior && !receipt) return null
  const seen = !!receipt?.acknowledged_at
  const text = zh ? {
    title: '求助信息',
    message: '我在网上遇到事情，不知道该怎么办。请打电话给我。',
    preview: '发送到对方的信任圈收件箱：',
    ask: '请对方来电',
    retry: '重新发送',
    again: '发送新的求助信息',
    sending: '正在发送…',
    sent: '已发送到对方的信任圈收件箱。',
    waiting: '等待对方确认。请刷新查看，若有急事请直接致电。',
    seen: '已确认收到',
    meaning: '对方已看到您的求助信息。',
    limitation: '这只表示您看到了求助信息，不代表批准付款。',
    acknowledge: '我已看到',
    failed: '无法确认是否发送成功。请直接致电，或刷新查看分享状态。',
    acknowledgementFailed: '无法确认对方是否收到回执。请直接致电，或刷新查看分享状态。',
    zone: '新加坡时间',
  } : {
    title: 'Help request',
    message: 'I’m unsure what to do online. Please call me.',
    preview: 'Send this to their Trusted Circle inbox:',
    ask: 'Ask for a call',
    retry: 'Retry request',
    again: 'Send a new request',
    sending: 'Sending…',
    sent: 'Sent to their Trusted Circle inbox.',
    waiting: 'Waiting for acknowledgement. Refresh to check, or call directly if urgent.',
    seen: 'Acknowledged',
    meaning: 'Your contact saw your request.',
    limitation: 'This only confirms you saw the request. It doesn’t approve a payment.',
    acknowledge: 'I’ve seen this',
    failed: 'Couldn’t confirm delivery. Call directly or refresh to check sharing.',
    acknowledgementFailed: 'Couldn’t confirm acknowledgement. Call directly or refresh to check sharing.',
    zone: 'SGT',
  }
  const action = (
    <button className="circle-primary" disabled={pending} onClick={submit}>
      {senior ? (failed ? text.retry : text.ask) : text.acknowledge}
    </button>
  )
  const sent = receipt && <time dateTime={receipt.sent_at}>
    {new Date(receipt.sent_at).toLocaleString(zh ? 'zh-SG' : 'en-SG', {
      timeZone: 'Asia/Singapore', dateStyle: 'medium', timeStyle: 'short',
    })} {text.zone}
  </time>

  function status() {
    if (pending) return text.sending
    if (failed) return senior ? text.failed : text.acknowledgementFailed
    if (!senior) return seen ? text.seen : text.limitation
    if (!receipt) return <>{text.preview} “{text.message}”</>
    return (
      <>
        <strong>{seen ? text.seen : text.sent}</strong> {seen ? text.meaning : text.waiting}
        <br />{sent}
      </>
    )
  }

  return (
    <div className="circle-terms">
      {!senior && !failed && <p><strong>{text.message}</strong><br />{sent}</p>}
      <p role="status" aria-label={text.title}>{status()}</p>
      {senior && receipt && !failed ? (
        <details key={receipt.id}>
          <summary>{text.again}</summary>
          <p>“{text.message}”</p>
          {action}
        </details>
      ) : (senior || (!seen && !failed)) && action}
    </div>
  )
}
