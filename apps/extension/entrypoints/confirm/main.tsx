import { leoPortrait } from '../../portrait';
import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { confirmDeposit, type Proposal } from '../../commitments/memory';
import { getLanguage } from '../../language';
import '../popup/popup.css';
import './confirm.css';

function Question({ proposal }: { proposal?: Proposal }) {
  const [failed, setFailed] = useState(!proposal);
  const [saving, setSaving] = useState(false);
  const [unsure, setUnsure] = useState(false);
  const zh = document.documentElement.lang === 'zh-Hans';
  const close = () => window.close();
  async function save() {
    if (!proposal || saving) return;
    setSaving(true);
    try {
      await confirmDeposit(proposal);
      close();
    } catch {
      setFailed(true);
    }
  }
  return (
    <main onKeyDown={event => { if (event.key === 'Escape') close(); }}>
      <div className="brand"><span ref={leoPortrait} aria-hidden="true" data-mood={failed || unsure ? 'caution' : 'analysing'} style={{display:"inline-block",flex:"none",width:40,height:40}}><img src="/icons/48.png" width="40" height="40" alt="" /></span> L.I.O.N.</div>
      {failed || !proposal || unsure ? <>
        {unsure ? <p role="status">{zh ? '未保存这笔尾款。请拨打原合约上的电话，向承包商确认。' :
          'Nothing was saved. Call your contractor using the number on your original contract.'}</p> :
          <p role="alert">{zh ? '未能保存这笔尾款。请查看记忆设置。' : 'I couldn’t save this instalment. Check your memory settings.'}</p>}
        <button autoFocus onClick={close}>{zh ? '关闭' : 'Close'}</button>
      </> : <>
        <h1 tabIndex={-1} ref={node => { node?.focus(); }}>
          {zh ? '装修尾款也要付给收定金的那家公司吗？' : 'Is the renovation balance due to the same company you paid the deposit to?'}
        </h1>
        <p className="answer">S${proposal.amountSgd.toLocaleString('en-SG')} · {proposal.projectRef}<br />UEN {proposal.businessUen}</p>
        <p>{zh ? '选择“是”，我会在这台设备上记住这笔尾款 90 天。' :
          'If you say yes, I’ll remember this instalment on this device for 90 days.'}</p>
        <button className="primary" disabled={saving} onClick={event => { if (event.isTrusted) void save(); }}>
          {zh ? '是，同一家公司' : 'Yes, same company'}
        </button>
        <div className="alternatives">
          <button disabled={saving} onClick={close}>{zh ? '不是' : 'No'}</button>
          <button disabled={saving} onClick={() => setUnsure(true)}>{zh ? '不确定' : 'I’m not sure'}</button>
        </div>
      </>}
    </main>
  );
}

async function start() {
  const [language, proposal] = await Promise.all([
    getLanguage(), chrome.runtime.sendMessage({ type: 'lion:proposal' }).catch(() => undefined),
  ]);
  document.documentElement.lang = language;
  createRoot(document.getElementById('root')!).render(<Question proposal={proposal} />);
}
void start();
