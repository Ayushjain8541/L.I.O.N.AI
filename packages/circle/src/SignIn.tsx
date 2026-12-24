import { useState, type FormEvent } from 'react'
import type { Circle } from '@lion/circle'

export function SignIn({ circle, zh, senior, signedIn }: {
  circle: Circle; zh: boolean; senior: boolean; signedIn: () => void
}) {
  const [address, setAddress] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  const { auth } = circle.client
  const demoEmail = senior ? 'senior@example.test' : 'contact@example.test'

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const data = new FormData(form, (event.nativeEvent as SubmitEvent).submitter)
    const email = address || String(data.get('email')).trim()
    setError(false)
    setBusy(true)
    try {
      if (!address) {
        const sent = await auth.signInWithOtp({ email })
        if (sent.error) throw sent.error
        if (!circle.simulation) return setAddress(email)
      }
      form.reset()
      const token = circle.simulation ? '00000000' : String(data.get('code')).trim()
      const verified = await auth.verifyOtp({ email, token, type: 'email' })
      if (verified.error || !verified.data.session) throw new Error('Sign-in failed')
      signedIn()
    } catch {
      setError(true)
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit}>
      <fieldset disabled={busy}>
        {circle.simulation ? (
          <>
            <button className="circle-primary" name="email" value={demoEmail}>{zh ? '使用' : 'Use'} {demoEmail}</button>
            {!senior && (
              <details>
                <summary>{zh ? '其他模拟账号' : 'Other demo accounts'}</summary>
                {['other@example.test', 'senior@example.test'].map(email => (
                  <button key={email} name="email" value={email}>{zh ? '使用' : 'Use'} {email}</button>
                ))}
              </details>
            )}
          </>
        ) : address ? (
          <>
            <p role="status">{zh ? '请查看电邮，切勿向他人透露验证码。' : 'Check your email. Keep your sign-in code private.'} {address}</p>
            <label>{zh ? '登录验证码' : 'Sign-in code'}
              <input key="code" name="code" autoComplete="off" inputMode="numeric" maxLength={12} required autoFocus />
            </label>
            <button className="circle-primary">{zh ? '登录' : 'Sign in'}</button>
            <button type="button" onClick={() => { setAddress(''); setError(false) }}>
              {zh ? '重新开始' : 'Start over'}
            </button>
          </>
        ) : (
          <>
            <p>{senior
              ? (zh ? '登录后即可邀请或移除可信联系人。' : 'Sign in to invite or remove a trusted contact.')
              : (zh ? '请使用收到邀请的电邮登录。' : 'Sign in with the email your friend or family member invited.')}</p>
            <label>{zh ? '您的电邮' : 'Your email'}
              <input key="email" name="email" type="email" autoComplete="email" required maxLength={254} />
            </label>
            <button className="circle-primary">{zh ? '发送登录验证码' : 'Send sign-in code'}</button>
          </>
        )}
      </fieldset>
      {busy && <p role="status">{zh ? '请稍候…' : 'Please wait…'}</p>}
      {error && <p role="alert">{address
        ? (zh ? '无法核实验证码。请检查后重试。' : 'We couldn’t verify the code. Check it and try again.')
        : (zh ? '暂时无法登录。本机保护和紧急求助仍可使用。' : 'Sign-in is unavailable. Local checks and emergency guidance still work.')}</p>}
    </form>
  )
}
