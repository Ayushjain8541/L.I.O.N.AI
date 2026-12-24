import { useEffect, useState } from 'react';
import { clearMemory, correctCompany, forgetCommitment, readMemory, setMemoryEnabled } from './memory';
import { isCompanyUen } from './deposit';
import { DeliverySettings } from '../routines/DeliverySettings';
import { resetOpenRoutines } from '../routines/memory';
import './memory.css';

function Correction({ zh, save, cancel }: { zh: boolean; save: (uen: string) => void; cancel: () => void }) {
  const [uen, setUen] = useState('');
  const [checked, setChecked] = useState(false);
  return (
    <>
      <label>
        {zh ? '公司统一编号（UEN）' : 'Company UEN'}
        <input autoFocus type="text" autoComplete="off" spellCheck={false} maxLength={10} value={uen}
          aria-describedby="company-help" onChange={e => {
            setUen(e.target.value.trim().toUpperCase());
            setChecked(false);
          }} />
      </label>
      <p id="company-help">{zh ? '请填写九个数字和一个字母。切勿填写银行账号。' :
        'Enter nine digits and a letter. Never enter a bank account number.'}</p>
      <label className="verify">
        <input type="checkbox" checked={checked} onChange={e => setChecked(e.target.checked)} />
        {zh ? '我已拨打原合约上的电话号码，核对了这个编号。' :
          'I checked this number by calling the company on my original contract.'}
      </label>
      <button className="primary" disabled={!isCompanyUen(uen) || !checked} onClick={() => save(uen)}>
        {zh ? '保存更正' : 'Save correction'}
      </button>
      <button className="plain" onClick={cancel}>{zh ? '取消' : 'Cancel'}</button>
    </>
  );
}

export function MemorySettings({ zh }: { zh: boolean }) {
  const [memory, setMemory] = useState<Awaited<ReturnType<typeof readMemory>>>();
  const [error, setError] = useState(false);
  const [editing, setEditing] = useState<string>();
  const [clearing, setClearing] = useState(false);
  useEffect(() => {
    readMemory().then(setMemory, () => setError(true));
  }, []);
  useEffect(() => {
    if (!memory) return;
    const next = Math.min(...[...memory.entries, ...memory.history, ...memory.routines].map(entry => entry.expiresAt));
    if (!Number.isFinite(next)) return;
    // Chrome clamps delays longer than a signed 32-bit integer.
    const timer = window.setTimeout(() => {
      if (memory.routines.some(r => r.expiresAt <= Date.now())) void resetOpenRoutines();
      readMemory().then(setMemory, () => setError(true));
    }, Math.min(2_147_483_647, next - Date.now()));
    return () => clearTimeout(timer);
  }, [memory]);

  async function update(change: Promise<void>) {
    try {
      await change;
      // Changing memory in the toolbar need not move focus on the page.
      // Invite open reviews to recheck locally without sharing the change.
      const url = ['*://localhost/*', '*://127.0.0.1/*'];
      for (const tab of await chrome.tabs.query({ url }).catch(() => [])) {
        if (tab.id != null) void chrome.tabs.sendMessage(tab.id, { type: 'lion:memory-changed' }).catch(() => {});
      }
      setMemory(await readMemory());
      setEditing(undefined);
      setClearing(false);
      setError(false);
    } catch {
      setError(true);
    }
  }
  return (
    <section className="memory">
      <details>
        <summary>{zh ? '记忆' : 'Memory'}</summary>
        {error && <p role="alert">{zh ? '请重新打开设置，查看能否读取或更改记忆。' : 'Please reopen Settings to check your saved memory.'}</p>}
        {memory && <>
          {!memory.enabled && <p role="status">{zh ? '记忆已关闭。不会使用或添加记忆。之前的记录将保留至到期。' :
            'Memory is off. Nothing will be used or added. Saved records stay on this device until they expire.'}</p>}
          <button onClick={() => update(setMemoryEnabled(!memory.enabled).then(resetOpenRoutines))}>
            {memory.enabled ? (zh ? '关闭记忆' : 'Turn off memory') : (zh ? '开启记忆' : 'Turn on memory')}
          </button>
        </>}
        {memory?.enabled && memory.entries.length === 0 && <p role="status">{zh ? '没有待付尾款。' : 'No active instalments.'}</p>}
        {memory?.entries.map(c => (
          <article key={c.revision}>
            <h2>{zh ? '厨房装修' : 'Kitchen renovation'} · {c.projectRef}</h2>
            <p>{zh ? '尾款：' : 'Final instalment: '}S${c.amountSgd.toLocaleString('en-SG')}</p>
            <p>UEN {c.businessUen}</p>
            <p>{c.provenance === 'user-correction' ? (zh ? '您已更正收款公司。' : 'You corrected the company.') :
              (zh ? '您确认尾款应付给合约和定金收据上的公司。' :
                'You confirmed the company on the agreement and deposit receipt.')}</p>
            <p>{zh ? '到期日：' : 'Expires '}{new Date(c.expiresAt).toLocaleDateString(zh ? 'zh-SG' : 'en-SG', { dateStyle: 'long' })}</p>
            {editing === c.revision ?
              <Correction zh={zh} save={uen => update(correctCompany(c, uen))} cancel={() => setEditing(undefined)} /> :
              <div className="memory-actions">
                <button onClick={() => setEditing(c.revision)}>{zh ? '更正公司' : 'Correct company'}</button>
                <button onClick={() => update(forgetCommitment(c))}>{zh ? '标为已完成' : 'Mark complete'}</button>
                <button className="plain" onClick={() => update(forgetCommitment(c))}>{zh ? '删除' : 'Delete'}</button>
              </div>}
          </article>
        ))}
        {memory && (clearing ? <>
          <p>{zh ? '清除此设备上所有记忆？' : 'Forget all saved memory on this device?'}</p>
          <div className="memory-actions">
            <button autoFocus onClick={() => setClearing(false)}>{zh ? '取消' : 'Cancel'}</button>
            <button onClick={() => update(clearMemory().then(resetOpenRoutines))}>{zh ? '立即清除' : 'Clear now'}</button>
          </div>
        </> : <button className="plain" onClick={() => setClearing(true)}>{zh ? '清除所有记忆' : 'Clear all memory'}</button>)}
        {memory?.enabled && <DeliverySettings zh={zh} saved={memory.routines} history={memory.history} update={update} />}
      </details>
    </section>
  );
}
