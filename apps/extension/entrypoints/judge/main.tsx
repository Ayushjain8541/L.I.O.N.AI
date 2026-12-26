import { leoPortrait } from '../../portrait';
import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { mayObserve, memoryControl } from '../../commitments/memory';
import { getLanguage } from '../../language';
import { hasAiConsent } from '../../investigation/client';
import { Investigation } from './Investigation';
import { Comparison } from './Comparison';
import { blockedBy, LedgerChanged, observe, permission, restart, site, validPort, type History, type Reading } from './simulator';
import { Monitor } from './Monitor';
import './judge.css';

function Judge({ zh }: { zh: boolean }) {
  const t = (en: string, cn: string) => zh ? cn : en;
  const [allowed, setAllowed] = useState<boolean>();
  const [enabled, setEnabled] = useState(true);
  const [consent, setConsent] = useState(false);
  const [active, setActive] = useState<History>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [blocked, setBlocked] = useState<string>();
  const unavailable = t('Unavailable. Check simulator access and retry.', '暂时无法读取。请检查模拟网站访问权限后再试。');
  const [results, setResults] = useState<Partial<Record<History, Reading>>>({});
  const generation = useRef(0);

  async function access() {
    const [grant, memory, consent] = await Promise.all([mayObserve(site.origin), memoryControl(), hasAiConsent()]);
    setAllowed(!!grant);
    setEnabled(memory.enabled);
    setConsent(consent);
    return grant && memory.enabled;
  }
  useEffect(() => {
    let pending = false;
    const id = generation.current;
    async function refresh() {
      if (pending || busy || id !== generation.current || document.hidden) return;
      pending = true;
      try {
        const ready = await access();
        if (!active) return;
        if (!ready) throw new Error();
        const reading = await observe(active);
        if (id === generation.current) {
          setResults(old => ({ ...old, [active]: reading }));
          setError(undefined);
        }
      } catch (reason) {
        if (id === generation.current) {
          if (active) setResults(old => ({ ...old, [active]: undefined }));
          if (reason instanceof LedgerChanged) {
            setActive(undefined);
            setError(t('Ledger changed outside this view. Reset and start again.', '银行记录已在其他页面重置，请重新开始。'));
          } else setError(unavailable);
        }
      } finally {
        pending = false;
      }
    }
    void refresh();
    const timer = window.setInterval(refresh, 1000);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [active, busy]);

  async function start(key: History) {
    setBusy(true);
    setBlocked(undefined);
    try {
      const reason = await blockedBy();
      if (reason) {
        setBlocked(reason === 'question'
          ? t('Close the deposit question before resetting.', '请先关闭定金确认窗口，再重置。')
          : t('Close other simulator receipts, invoices and bank reviews first.', '请先关闭其他模拟收据、发票和付款页面。'));
        return;
      }
      ++generation.current;
      setActive(undefined);
      setResults(old => ({ ...old, [key]: undefined }));
      setError(undefined);
      await restart(key, zh);
      setActive(key);
    } catch {
      setError(t('Reset incomplete. Check the simulator and retry before replaying.', '重置未完成。请检查模拟网站并重试。'));
    } finally {
      setBusy(false);
    }
  }

  const counts = active && results[active]?.counts;
  return <main>
    <header>
      <div className="wrap">
        <div className="line">
          <div className="brand"><span ref={leoPortrait} aria-hidden="true" data-mood={counts && counts.differentRecipient ? 'danger' : busy || (counts && counts.pending) ? 'analysing' : counts && (counts.sameRecipient || counts.separateOrder) ? 'safe' : 'idle'} style={{display:"inline-block",flex:"none",width:42,height:42}}><img src="/icons/48.png" alt="" width="42" height="42" /></span>
            <strong>L.I.O.N.</strong> <span>{t('Judge view', '评审视图')}</span>
          </div>
          <span className="simulation">{t('Simulation · No real money', '模拟体验 · 不涉及真实款项')}</span>
        </div>
        <div className="story">
          <div>
            <h1>{zh ? <>谁会收到 <em>S$18,400</em>？</> : <>Who gets the <em>S$18,400</em>?</>}</h1>
            <p>{t('Same bank screen in A and B. Only the deposit recipient changes.', 'A 和 B 的银行付款页面完全相同，只有定金收款方不同。')}</p>
          </div>
          <div className="timeline">
            <div><time dateTime="2026-07-06">{t('6 Jul', '7月6日')}</time>{t('S$4,600 deposit', 'S$4,600 定金')}</div>
            <span>{t('3 weeks later', '三周后')}</span>
            <div><time dateTime="2026-07-27">{t('27 Jul', '7月27日')}</time>{t('Pay Kampong Oaks', '付给 Kampong Oaks')}</div>
          </div>
        </div>
      </div>
    </header>
    <div className="wrap">
    {allowed === false && <section className="access line">
      <p>{t(`Allow L.I.O.N. to check pages on ${site.hostname} whenever you visit, across all ports. Use a disposable profile with fictional data.`,
        `每次访问 ${site.hostname} 的任何端口时，允许 L.I.O.N. 检查网页。请用临时浏览器配置和虚构资料。`)}</p>
      <button onClick={async event => {
        if (!event.isTrusted) return;
        try {
          setError(await chrome.permissions.request(permission) ? undefined : unavailable);
          await access();
        } catch { setError(unavailable); }
      }}>{t('Allow simulator access', '允许访问模拟网站')}</button>
    </section>}
    <Monitor allowed={allowed} enabled={enabled} zh={zh} />
    {!enabled && <p role="alert">{t('Turn on Memory in extension settings first.', '请先在扩展程序设置中开启记忆。')}</p>}
    {(blocked || error) && <p role="alert">{blocked || error}</p>}
    <ol className="journey" aria-label={t('How L.I.O.N. checks a payment', '付款检查步骤')}>
      <li><b>1</b><div><strong>{t('Remember', '记住')}</strong>{t('Who received the deposit?', '定金付给了谁？')}</div></li>
      <li><b>2</b><div><strong>{t('Reason', '分析')}</strong>{t('Does this bill match the agreement?', '账单与合约是否一致？')}</div></li>
      <li><b>3</b><div><strong>{t('Intervene', '介入')}</strong>{t('Pause a mismatch or ask for clarity.', '如有出入，暂停付款或询问。')}</div></li>
    </ol>
    <div className="line heading">
      <h2 id="comparison">{t('Simulated transfers', '模拟转账对比')}</h2>
      <p role="status">{busy ? t('Resetting…', '正在重置…') : t('Opening balance after deposit: S$50,000', '付定金后期初余额：S$50,000')}</p>
      <a href={`${site.origin}/ledger${zh ? '?lang=zh' : ''}`} target="_blank" rel="noreferrer">
        {t('View bank ledger', '查看银行记录')} <span aria-hidden="true">↗</span>
      </a>
    </div>
    <Comparison zh={zh} active={active} results={results} disabled={!allowed || !enabled || busy} start={start} />
    <Investigation counts={counts} consent={consent} zh={zh} active={active} />
    <footer>
      <p><strong>{t('A & B', 'A 和 B')}</strong> {t('Confirm deposit → Open mail → Open my bank → Pay.', '确认定金 → 查看邮件 → 打开网上银行 → 支付。')}</p>
      <p><strong>C</strong> {t('Confirm deposit → Bank ledger → Kitchen bills → Handover or delivery.', '确认定金 → 银行记录 → 厨房账单 → 核对交接付款或送货付款。')}</p>
    </footer>
    <details>
      <summary>{t('Reset scope & measurement notes', '重置范围和测量说明')}</summary>
      <p>{t('Each start closes the previous simulator tab, forgets this project and resets this simulated bank and the profile’s measurement totals. Other rows are earlier snapshots held only in this tab. Use one dedicated profile and simulator.',
        '每次开始会关闭上次模拟页面、忘记此装修项目、重置模拟银行和此浏览器配置的测量总数。其他行仅在此标签页保留上次记录。请使用独立的浏览器配置和模拟网站。')}</p>
      <p>{t('The dates are fictional. Company checks run on Pay. Only the bank counts transfer requests and debits. Zero alone cannot prove a stop. “—” means no measurement. HTTP time covers investigation requests only. Fees are estimates.',
        '日期为虚构。按支付时核对公司。转账请求和扣款次数由模拟银行记录，单凭零次无法证明付款已被制止。“—”表示没有测量数据。HTTP 耗时只计算调查请求，费用为估算值。')}</p>
    </details>
    </div>
  </main>;
}

// Measurements are shared by the whole profile. Hold one presenter lock
// for the lifetime of this document, across all simulator ports.
void navigator.locks.request('lion-judge', { ifAvailable: true }, async lock => {
  const language = await getLanguage();
  document.documentElement.lang = language;
  const zh = language === 'zh-Hans';
  if (zh) document.title = '评审视图 | L.I.O.N.';
  const root = createRoot(document.getElementById('root')!);
  if (!lock || !validPort) {
    root.render(<p role="alert">{!lock
      ? (zh ? '已打开另一个评审页面。请关闭后再重新加载。' : 'Another judge tab is open. Close it before reloading this tab.')
      : (zh ? '模拟网站端口无效。' : 'Invalid simulator port.')}</p>);
    return;
  }
  root.render(<Judge zh={zh} />);
  await new Promise<void>(resolve => window.addEventListener('pagehide', () => resolve(), { once: true }));
  root.unmount();
});
window.addEventListener('pageshow', event => { if (event.persisted) location.reload(); });
