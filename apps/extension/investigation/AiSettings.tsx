import { useEffect, useState } from 'react';
import { aiConfigured, hasAiConsent, setAiConsent } from './client';

export function AiSettings({ zh }: { zh: boolean }) {
  const [enabled, setEnabled] = useState<boolean>();
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => { void hasAiConsent().then(setEnabled); }, []);
  if (!aiConfigured || enabled === undefined) return null;
  async function toggle() {
    setSaving(true);
    try {
      await setAiConsent(!enabled);
      setEnabled(!enabled);
      setFailed(false);
    } catch {
      setFailed(true);
    } finally {
      setSaving(false);
    }
  }
  return (
    <section>
      <h2>{zh ? 'AI 辅助检查（可选）' : 'Optional AI checks'}</h2>
      <p id="ai-help">{zh ?
        '遇到不明确的补助或付款请求时，允许云端 AI 帮忙选择检查项目。只发送类别，例如补助种类、所需资料类型或付款用途。姓名、短信和填写的内容不会发送。' :
        'For unclear requests, let cloud AI suggest what to check. Only categories such as benefit type, information requested or payment purpose are sent. Names, messages and form entries stay here.'}</p>
      <button disabled={saving} aria-describedby="ai-help" onClick={toggle}>
        {enabled ? (zh ? '关闭 AI 检查' : 'Turn off AI checks') : (zh ? '允许 AI 检查' : 'Allow AI checks')}
      </button>
      {failed && <p role="alert">{zh ? '未能更改设置。' : 'I couldn’t change this setting.'}</p>}
    </section>
  );
}
