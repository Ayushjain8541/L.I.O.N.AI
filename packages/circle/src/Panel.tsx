'use client'

import { useEffect, useRef, useState } from 'react'
import { loadCircle, type Circle, type Membership, type Pair } from '@lion/circle'
import { loadRequests, type Receipt } from '@lion/circle/requests'
import { Help } from './Help'
import { Alert, UrgentReport } from './Alert'
import { Notifications, unsubscribeDevice } from './Notifications'
import { SignIn } from './SignIn'

interface Props {
  circle: Circle | null
  language: 'en' | 'zh-Hans'
  // Only the extension invites. The companion shows received invitations.
  companionOrigin?: string
  onPairing?: (id?: string) => Promise<void>
  pushKey?: string
}

function Terms({ zh }: { zh: boolean }) {
  return (
    <div className="circle-terms">
      <p>{zh
        ? '配对后，联系人会收到求助信息。遇到紧急诈骗风险时，系统会自动提醒联系人，即使付款已被拦截。'
        : 'After pairing, the contact receives requests for help and automatic alerts for critical incidents, even if a payment was stopped.'}</p>
      <p>{zh
        ? '提醒通过推送通知或电邮发出，只列出时间、风险、涉及的机构、尝试的操作和已知结果，并请联系人打电话。'
        : 'Alerts by push notification or email ask the contact to call. They include only the time, concern, organisation if relevant, action and known outcome.'}</p>
      <p>{zh
        ? '联系人不能批准付款，也看不到浏览记录或设备上的记忆。双方随时可以停止分享。'
        : 'Contacts cannot approve payments or see browsing history or saved memories. Either person can stop sharing at any time.'}</p>
    </div>
  )
}

type Change = (operation?: () => PromiseLike<{ error: unknown }>) => void
type Snapshot = Membership & { receipts: Receipt[] | null; revision: number }

function Account({ membership, circle, companionOrigin, language, change, pushKey }: Props & {
  membership: Snapshot; circle: Circle; change: Change
}) {
  const zh = language === 'zh-Hans'
  const { client } = circle
  const { outgoing, incoming, receipts } = membership
  const remove = (pair: Pair) => change(() => client.rpc('circle_revoke', { pairing: pair.id }))
  const active = (pair: Pair) => {
    const senior = pair.senior_id === membership.user.id
    const participant = { circle, pairing: pair.id, senior, zh }
    const inbox = receipts?.filter(r => r.pair_id === pair.id)
    return <>
      <h2>{zh ? '已开启分享' : 'Sharing is on'}</h2>
      <p>{senior ? pair.contact_email : pair.senior_email}</p>
      {inbox?.filter(r => r.kind !== 'manual').map(receipt => (
        <Alert key={`${membership.revision}:${receipt.id}`} {...participant} receipt={receipt} />
      ))}
      {inbox && senior && (
        <UrgentReport key={`urgent:${membership.revision}`} {...participant}
          previous={inbox.some(r => r.kind === 'urgent')} refresh={() => change()} />
      )}
      {inbox ? (
        <Help key={membership.revision} {...participant} initial={inbox.find(r => r.kind === 'manual')} />
      ) : <p role="alert">{zh
        ? '无法查看求助信息。请刷新或直接致电。'
        : 'Couldn’t check requests. Refresh or call directly.'}</p>}
      {(pushKey || circle.simulation) && pair.contact_id === membership.user.id && (
        <Notifications circle={circle} pairing={pair.id} pushKey={pushKey} zh={zh} />
      )}
      <button onClick={() => remove(pair)}>{zh ? '停止分享' : 'Stop sharing'}</button>
      <details>
        <summary>{zh ? '会分享什么？' : 'What is shared?'}</summary>
        <Terms zh={zh} />
      </details>
    </>
  }
  if (companionOrigin) {
    if (outgoing?.accepted_at) return active(outgoing)
    if (outgoing) {
      return (
        <>
          <h2>{zh ? '等待对方接受邀请' : 'Waiting for acceptance'}</h2>
          <p>{outgoing.contact_email}</p>
          <p>{zh
            ? '目前没有分享。请致电对方，请他们在24小时内打开以下网址，用上述电邮登录。系统不会发送邀请电邮。'
            : 'Nothing is shared yet. Call them and ask them to sign in with that email here within 24 hours. No invitation email is sent.'}</p>
          <p>{zh ? '对方接受后，请刷新以在本机开启自动提醒。' :
            'After they accept, refresh here to start automatic alerts on this device.'}</p>
          <p><strong>{companionOrigin}/circle</strong></p>
          <button onClick={() => remove(outgoing)}>{zh ? '取消邀请' : 'Cancel invitation'}</button>
        </>
      )
    }
    return (
      <>
        <h2>{zh ? '尚未设置可信联系人' : 'No trusted contact yet'}</h2>
        <Terms zh={zh} />
        <form onSubmit={event => {
          event.preventDefault()
          const recipient = new FormData(event.currentTarget).get('recipient')
          change(() => client.rpc('circle_invite', { recipient }))
        }}>
          <label>{zh ? '联系人的电邮' : 'Contact’s email'}
            <input name="recipient" type="email" autoComplete="off" maxLength={254} required
              defaultValue={circle.simulation ? 'contact@example.test' : ''} readOnly={circle.simulation} />
          </label>
          <p>{zh
            ? '请先核对电邮。对方会看到您的电邮，接受邀请后才会开始分享。'
            : 'Check the address first. They’ll see your email. Sharing starts only if they accept.'}</p>
          <button className="circle-primary">{zh ? '同意并邀请' : 'Agree and invite'}</button>
        </form>
      </>
    )
  }
  const pairs = outgoing?.accepted_at ? [outgoing, ...incoming] : incoming
  if (!pairs.length) return <h2>{zh ? '没有邀请或配对' : 'No invitations or pairings'}</h2>
  return pairs.map(pair => (
    <section key={pair.id}>
      {pair.accepted_at ? active(pair) : (
        <>
          <h2>{zh ? '邀请您成为可信联系人' : 'Be a trusted contact?'}</h2>
          <p><strong>{pair.senior_email}</strong></p>
          <p>{zh ? '请先致电对方，确认邀请是本人发出的。' : 'Call them first to check they invited you.'}</p>
          <Terms zh={zh} />
          <button className="circle-primary" onClick={() => change(() => client.rpc('circle_accept', { invitation: pair.id }))}>
            {zh ? '同意并接受' : 'Agree and accept'}
          </button>
          <button onClick={() => change(() => client.rpc('circle_decline', { invitation: pair.id }))}>
            {zh ? '拒绝邀请' : 'Decline'}
          </button>
        </>
      )}
    </section>
  ))
}

export function CirclePanel(props: Props) {
  const { circle, language, companionOrigin } = props
  const zh = language === 'zh-Hans'
  const [membership, setMembership] = useState<Snapshot | null>(null)
  const [busy, setBusy] = useState(true)
  const [failed, setFailed] = useState(false)
  const latest = useRef(0)

  async function change(operation?: () => PromiseLike<{ error: unknown }>) {
    if (!circle) return
    const request = ++latest.current
    setBusy(true)
    setFailed(false)
    try {
      if (operation && (await operation()).error) throw new Error('Change failed')
      const next = await loadCircle(circle)
      if (request === latest.current && props.onPairing) {
        const pair = next?.outgoing
        await props.onPairing(pair?.accepted_at && pair.contact_id ? pair.id : undefined)
      }
      const paired = next?.outgoing?.accepted_at || next?.incoming.some(pair => pair.accepted_at)
      const receipts = paired ? await loadRequests(circle).catch(() => null) : []
      if (request === latest.current) setMembership(next && { ...next, receipts, revision: request })
    } catch {
      if (request === latest.current) setFailed(true)
    } finally {
      if (request === latest.current) setBusy(false)
    }
  }
  useEffect(() => {
    if (!circle) return
    void change()
    const { data } = circle.client.auth.onAuthStateChange(event => {
      if (event !== 'SIGNED_OUT') return
      void props.onPairing?.()
      ++latest.current
      setMembership(null)
      setFailed(false)
      setBusy(false)
    })
    return () => data.subscription.unsubscribe()
  }, [circle])

  if (!circle) return <p role="status">{zh
    ? '此版本尚未设置信任圈。本机保护和紧急求助仍可使用。'
    : 'Trusted Circle isn’t configured here. Local checks and emergency guidance still work.'}</p>
  const { client } = circle
  return (
    <div className="circle">
      {circle.simulation && <p className="circle-demo">{zh
        ? '本地模拟 · 仅限虚构账号 · 模拟通知和电邮'
        : 'Local simulation · Test accounts · Simulated notifications and email'}</p>}
      {busy && <p role="status">{zh ? '正在核实…' : 'Checking…'}</p>}
      <fieldset disabled={busy} aria-live="polite" aria-busy={busy}>
        {failed ? (
          <>
            <p role="alert">{zh
              ? '无法确认分享状态。请重试。紧急求助仍可使用。'
              : 'We couldn’t confirm sharing. Please check again. Emergency guidance is still available.'}</p>
            <button onClick={() => change()}>{zh ? '重试' : 'Try again'}</button>
          </>
        ) : membership ? (
          <Account {...props} membership={membership} circle={circle} change={change} />
        ) : !busy ? (
          <SignIn circle={circle} zh={zh} senior={!!companionOrigin} signedIn={() => change()} />
        ) : null}
        {(membership || failed) && (
          <div className="circle-account">
            {membership && <p>{membership.user.email}</p>}
            {!failed && <button onClick={() => change()}>{zh ? '刷新' : 'Refresh'}</button>}
            <p>{companionOrigin
              ? (zh ? '退出登录后，配对仍会保留，但此扩展程序会停止自动发送提醒，直到您重新登录。'
                : 'Signing out keeps your pairing but stops automatic alerts from this extension until you sign back in.')
              : (zh ? '退出登录后，配对仍会保留。' : 'Signing out keeps your pairing.')}</p>
            <button onClick={() => change(async () => {
              if (!circle.simulation && props.pushKey) await unsubscribeDevice().catch(() => {})
              return client.auth.signOut({ scope: 'local' })
            })}>
              {zh ? '退出登录' : 'Sign out'}
            </button>
          </div>
        )}
      </fieldset>
    </div>
  )
}
