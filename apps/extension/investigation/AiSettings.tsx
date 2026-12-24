import { useEffect, useRef, useState } from 'react';
import { aiConfigured, hasAiConsent, hostedAi, setAiConsent } from './client';

export function AiSettings({ zh }: { zh: boolean }) {
  const [enabled, setEnabled] = useState<boolean>();
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const pass = useRef<HTMLInputElement>(null);
  useEffect(() => { void hasAiConsent().then(setEnabled); }, []);
  if (!aiConfigured || enabled === undefined) return null;
  async function toggle() {
    setSaving(true);
    try {
      await setAiConsent(!enabled, pass.current?.value);
      setEnabled(!enabled);
      setFailed(false);
    } catch {
      setFailed(true);
    } finally {
      if (pass.current) pass.current.value = '';
      setSaving(false);
    }
  }
  return (
    <section>
      <h2>{zh ? 'AI 辅助检查（可选）' : 'Optional AI checks'}</h2>
      <p id="ai-help">{zh ?
        '遇到不明确的补助或付款请求时，允许 AI 帮忙选择检查项目。只发送类别，例如补助种类、所需资料类型或付款用途。姓名、短信和填写的内容不会发送。' :
        'For unclear requests, let AI suggest what to check. Only categories such as benefit type, information requested or payment purpose are sent. Names, messages and form entries stay here.'}</p>
      {hostedAi && <>
        <p id="ai-session">{zh ? '本演示使用 OpenAI 云端服务。退出 Chrome 后需重新开启。' :
          'This demo uses OpenAI in the cloud. AI checks turn off when you quit Chrome.'}</p>
        {!enabled && <label>{zh ? 'AI 演示通行码' : 'AI demo pass'}
          <input type="password" ref={pass} maxLength={64} disabled={saving} autoComplete="off"
            spellCheck={false} aria-describedby="ai-session" />
        </label>}
      </>}
      <button disabled={saving} aria-describedby="ai-help" onClick={toggle}>
        {enabled ? (zh ? '关闭 AI 检查' : 'Turn off AI checks') : (zh ? '允许 AI 检查' : 'Allow AI checks')}
      </button>
      {failed && <p role="alert">{hostedAi && !enabled
        ? (zh ? '无法开启 AI。请检查通行码和网络连接。本机检查仍然有效。' :
          'AI is off. Check your demo pass and connection. Local checks still work.')
        : (zh ? '未能更改设置。' : 'I couldn’t change this setting.')}</p>}
    </section>
  );
}
