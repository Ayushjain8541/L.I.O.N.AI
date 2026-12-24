import { useEffect, useState } from 'react';
import { clearMemory, correctCompany, forgetCommitment, readMemory, setMemoryEnabled } from './memory';
import { isCompanyUen } from './deposit';
import { DeliverySettings } from '../routines/DeliverySettings';
import { resetOpenRoutines } from '../routines/memory';
import { cancellations, savePayments } from '../payments/history';
import './memory.css';

function Correction({ zh, current, save, cancel }: {
  zh: boolean;
  current: string;
  save: (uen: string) => Promise<void>;
  cancel: () => void;
}) {
  const [uen, setUen] = useState('');
  const [checked, setChecked] = useState(false);
  const [saving, setSaving] = useState(false);
  const valid = isCompanyUen(uen) && uen !== current;
  return (
    <>
      <p id="company-call">{zh ? '请拨打原合约上的电话，向承包商核实新公司的编号。请勿使用邮件里的电话。' :
        'Call the number on your original contract to ask for the new company’s UEN. Avoid numbers in the email.'}</p>
      <label>
        {zh ? '公司统一编号（UEN）' : 'Company UEN'}
        <input autoFocus type="text" autoComplete="off" spellCheck={false} maxLength={10} value={uen} disabled={saving}
          aria-describedby="company-call company-help" onChange={e => {
            setUen(e.target.value.trim().toUpperCase());
            setChecked(false);
          }} />
      </label>
      <p id="company-help" aria-live="polite">{uen === current ?
        (zh ? '这已经是您保存的公司编号。' : 'This is the company number already saved.') :
        (zh ? '请填写九个数字和一个字母。切勿填写银行账号。' :
          'Enter nine digits and a letter. Never enter a bank account number.')}</p>
      <label className="verify">
        <input type="checkbox" disabled={!valid || saving} checked={checked}
          onChange={e => { if (e.isTrusted) setChecked(e.target.checked); }} />
        {zh ? `我已拨打原合约上的电话，确认收款公司编号${valid ? `是 ${uen}` : ''}。` :
          `I called the number on my original contract and confirmed ${valid ? uen : 'the company UEN'}.`}
      </label>
      <button className="primary" disabled={!valid || !checked || saving} onClick={e => {
        if (!e.isTrusted) return;
        setSaving(true);
        void save(uen).finally(() => setSaving(false));
      }}>
        {zh ? '保存更正' : 'Save correction'}
      </button>
      <button className="plain" disabled={saving} onClick={cancel}>{zh ? '取消' : 'Cancel'}</button>
    </>
  );
}

function focusSaved(node: HTMLParagraphElement | null) {
  node?.focus();
}

export function MemorySettings({ zh }: { zh: boolean }) {
  const [memory, setMemory] = useState<Awaited<ReturnType<typeof readMemory>>>();
  const [error, setError] = useState(false);
  const [correction, setCorrection] = useState<{ revision: string; stage: 'editing' | 'saved' | 'cancelled' }>();
  const [clearing, setClearing] = useState(false);
  useEffect(() => {
    readMemory().then(setMemory, () => setError(true));
  }, []);
  useEffect(() => {
    if (!memory) return;
    const next = Math.min(...[...memory.entries, ...memory.history, ...memory.routines, ...memory.cancellations].map(entry => entry.expiresAt));
    if (!Number.isFinite(next)) return;
    // Chrome clamps delays longer than a signed 32-bit integer.
    const timer = window.setTimeout(() => {
      if (memory.routines.some(r => r.expiresAt <= Date.now())) void resetOpenRoutines();
      readMemory().then(setMemory, () => setError(true));
    }, Math.min(2_147_483_647, next - Date.now()));
    return () => clearTimeout(timer);
  }, [memory]);

  async function update(change: Promise<void | string>) {
    try {
      const revision = await change;
      // Changing memory in the toolbar need not move focus on the page.
      // Invite open reviews to recheck locally without sharing the change.
      const url = ['*://localhost/*', '*://127.0.0.1/*'];
      for (const tab of await chrome.tabs.query({ url }).catch(() => [])) {
        if (tab.id != null) void chrome.tabs.sendMessage(tab.id, { type: 'lion:memory-changed' }).catch(() => {});
      }
      setMemory(await readMemory());
      setCorrection(revision ? { revision, stage: 'saved' } : undefined);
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
          <button onClick={() => update(setMemoryEnabled(!memory.enabled).then(() => resetOpenRoutines()))}>
            {memory.enabled ? (zh ? '关闭记忆' : 'Turn off memory') : (zh ? '开启记忆' : 'Turn on memory')}
          </button>
        </>}
        {memory?.enabled && memory.entries.length === 0 && <p role="status">{zh ? '没有待付尾款。' : 'No active instalments.'}</p>}
        {memory?.entries.map(c => (
          <article key={c.revision}>
            <h2>{zh ? '厨房装修' : 'Kitchen renovation'} · {c.projectRef}</h2>
            <p>{zh ? '尾款：' : 'Final instalment: '}S${c.amountSgd.toLocaleString('en-SG')}</p>
            <p>UEN {c.businessUen}</p>
            <p>{c.provenance === 'user-correction' ?
              (zh ? '您拨打原合约上的电话核实后，更正了收款公司。' :
                'You corrected the company after calling the number on your original contract.') :
              (zh ? '您确认尾款应付给合约和定金收据上的公司。' :
                'You confirmed the company on the agreement and deposit receipt.')}</p>
            {correction?.revision === c.revision && correction.stage === 'saved' &&
              <p className="answer" role="status" tabIndex={-1} ref={focusSaved}>
                {zh ? '更正只适用于这笔尾款。已取消的付款不会恢复。如需付款，请在银行重新发起付款。' :
                  'Saved for this instalment only. Cancelled payments stay cancelled. To pay, start a new payment with your bank.'}
              </p>}
            <p>{zh ? '到期日：' : 'Expires '}{new Date(c.expiresAt).toLocaleDateString(zh ? 'zh-SG' : 'en-SG', { dateStyle: 'long' })}</p>
            {correction?.revision === c.revision && correction.stage === 'editing' ?
              <Correction zh={zh} current={c.businessUen} save={uen => update(correctCompany(c, uen))}
                cancel={() => setCorrection({ revision: c.revision, stage: 'cancelled' })} /> :
              <div className="memory-actions">
                <button autoFocus={correction?.revision === c.revision && correction.stage === 'cancelled'}
                  onClick={() => setCorrection({ revision: c.revision, stage: 'editing' })}>
                  {zh ? '更正公司' : 'Correct company'}
                </button>
                <button onClick={() => update(forgetCommitment(c))}>{zh ? '标为已完成' : 'Mark complete'}</button>
                <button className="plain" onClick={() => update(forgetCommitment(c))}>{zh ? '删除' : 'Delete'}</button>
              </div>}
          </article>
        ))}
        {memory && (clearing ? <>
          <p>{zh ? '清除此设备上所有记忆？' : 'Forget all saved memory on this device?'}</p>
          <div className="memory-actions">
            <button autoFocus onClick={() => setClearing(false)}>{zh ? '取消' : 'Cancel'}</button>
            <button onClick={() => update(clearMemory().then(() => resetOpenRoutines()))}>{zh ? '立即清除' : 'Clear now'}</button>
          </div>
        </> : <button className="plain" onClick={() => setClearing(true)}>{zh ? '清除所有记忆' : 'Clear all memory'}</button>)}
        {memory?.enabled && <DeliverySettings zh={zh} saved={memory.routines} history={memory.history} update={update} />}
        {memory?.enabled && <>
          <h2>{zh ? '已取消的付款' : 'Cancelled payments'}</h2>
          <p>{zh ? '本机只保留网站、付款结果和到期日，最多30天。' :
            'Keep only the site, payment outcome and expiry on this device for up to 30 days.'}</p>
          <button onClick={() => update(savePayments(!memory.savePayments))}>
            {memory.savePayments ? (zh ? '停止保存已取消的付款' : 'Stop saving cancelled payments') :
              (zh ? '在本机保存已取消的付款' : 'Save cancelled payments locally')}
          </button>
          {memory.cancellations.map(({ id, site, expiresAt }) => (
            <article key={id}>
              <h2>{zh ? '付款已取消' : 'Payment cancelled'}</h2>
              <p>{site}</p>
              <p>{zh ? '到期日：' : 'Expires '}{new Date(expiresAt).toLocaleDateString(zh ? 'zh-SG' : 'en-SG')}</p>
              <button onClick={() => update(cancellations.delete(id))}>{zh ? '删除记录' : 'Delete record'}</button>
            </article>
          ))}
        </>}
      </details>
    </section>
  );
}
