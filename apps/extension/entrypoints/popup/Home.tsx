import { leoInWindow, leoPortrait } from '../../portrait';
import { findings } from '../../findings';
import { useEffect, useRef, useState } from 'react';
import { visibleRequest, type Finding } from '../../check';
import { assessBenefit, extractBenefit, needsSignInCheck, type Assessment, type BenefitClaim } from '@lion/truthguard';
import { BenefitAnswer, BenefitQuestion, SmsCheck } from './BenefitAnswer';
import { guidanceService } from '../../guidance';
import { chooseCheck } from '../../investigation/client';
import type { Language } from '../../language';
import type { Site } from '../../site';

function status(site: Site | null, language: Language) {
  if (!site) return findings[language].unavailable;
  const zh = language === 'zh-Hans';
  if (site.guidanceOnly) return zh ? '只会自动查阅公开指南。' : 'Only public guidance is checked automatically.';
  if (site.monitoring) return zh ? `正在检查 ${site.hostname} 的请求。` : `Checking requests on ${site.hostname}.`;
  if (site.allowed) return zh ? `已允许访问 ${site.hostname}。` : `Site access is on for ${site.hostname}.`;
  return zh ? `未允许持续访问 ${site.hostname}。` : `Site access is off for ${site.hostname}.`;
}

interface Props {
  site: Site | null;
  language: Language;
  openSettings: () => void;
}

interface Clarification {
  candidate: BenefitClaim;
  local: Assessment;
}

async function observe(tabId: number) {
  try {
    const target = { tabId };
    const [[claim], [field]] = await Promise.all([
      chrome.scripting.executeScript({ target, func: extractBenefit }),
      chrome.scripting.executeScript<[], ReturnType<typeof visibleRequest>>({ target, func: visibleRequest }),
    ]);
    if (!claim?.documentId || claim.documentId !== field?.documentId) return;
    return { document: claim.documentId, claim: claim.result, field: field.result } as const;
  } catch {
    // Access or the active document may have changed.
  }
}

export function Home({ site, language, openSettings }: Props) {
  const [answer, setAnswer] = useState<Finding | Assessment | BenefitClaim | Clarification | 'sms' | 'checking'>();
  const zh = language === 'zh-Hans';
  const companion = import.meta.env.WXT_COMPANION_URL || 'http://localhost:3000';
  const source = useRef<Awaited<ReturnType<typeof observe>>>(undefined);
  const running = useRef<AbortController | undefined>(undefined);
  useEffect(() => () => running.current?.abort(), []);

  async function current(signal: AbortSignal) {
    if (!source.current || !site) return !signal.aborted; // Deliberately pasted SMS.
    const fresh = await observe(site.tabId);
    if (signal.aborted) return false;
    if (JSON.stringify(fresh) === JSON.stringify(source.current)) return true;
    running.current?.abort();
    source.current = undefined;
    setAnswer(fresh?.field ?? 'unavailable');
    return false;
  }

  async function checkBenefit(claim: BenefitClaim, signedInIndependently = false, declined?: Assessment) {
    running.current?.abort();
    const controller = new AbortController();
    running.current = controller;
    const { signal } = controller;
    setAnswer('checking');
    if (!await current(signal)) return;
    if (declined) return setAnswer(declined);
    // Only while an asynchronous check is outstanding. Re-read again at
    // publication and before applying any answer, including a negative one.
    const timer = source.current && setInterval(() => void current(signal), 200);
    try {
      const result = await investigate(claim, signedInIndependently, signal);
      if (await current(signal)) setAnswer(result);
    } finally {
      if (timer) clearInterval(timer);
      controller.abort();
    }
  }

  async function investigate(claim: BenefitClaim, signedInIndependently: boolean, signal: AbortSignal) {
    const local = await assessBenefit(claim, language, { signedInIndependently, via: guidanceService });
    if (local.finding !== 'insufficient' || claim.request !== 'unknown') return local;
    const facts = claim.scheme === 'cdc' && claim.detail === 'mobile' ?
      { kind: 'benefit', scheme: 'cdc', detail: 'mobile' } as const :
      claim.scheme === 'gst' && claim.detail === 'bank' ?
        { kind: 'benefit', scheme: 'gst', detail: 'bank' } as const : null;
    const choice = facts && await current(signal) && await chooseCheck(facts, signal);
    if (!choice || !await current(signal)) return local;
    // Neither model selection nor an answer about intent can supply service
    // origin or sign-in evidence. Both checks stay unverified.
    const candidate: BenefitClaim = claim.scheme === 'cdc' ?
      { scheme: 'cdc', request: 'mobile' } : { scheme: 'gst', request: 'payout' };
    if (choice.check === 'clarify') return { candidate, local };
    const result = await choice.read(() => assessBenefit(candidate, language, { via: guidanceService }));
    return result ?? local;
  }

  async function checkPage() {
    if (!site) return setAnswer('sms');
    setAnswer('checking');
    const frame = await observe(site.tabId);
    source.current = frame;
    const claim = frame?.claim;
    if (!claim) setAnswer(frame?.field ?? 'unavailable');
    else if (needsSignInCheck(claim)) setAnswer(claim);
    else await checkBenefit(claim);
  }

  const back = () => setAnswer(undefined);
  const sms = () => { source.current = undefined; setAnswer('sms'); };
  if (answer === 'checking') return <main><span ref={leoPortrait} aria-hidden="true" data-mood="analysing" style={{display:'block',width:50,height:50}} /><p role="status">{zh ? '正在检查请求…' : 'Checking the request…'}</p></main>;
  if (answer === 'sms') return <SmsCheck language={language} check={checkBenefit} back={back} />;
  if (typeof answer === 'object') {
    if ('candidate' in answer) {
      return <BenefitQuestion language={language} purpose={answer.candidate.scheme}
        choose={(yes) => checkBenefit(answer.candidate, false, yes ? undefined : answer.local)} />;
    }
    if ('request' in answer) {
      return <BenefitQuestion language={language} purpose="sign-in"
        choose={(signedIn) => checkBenefit(answer, signedIn)} />;
    }
    return <BenefitAnswer answer={answer} language={language} back={back} sms={sms} />;
  }

  return (
    <main className="home">
      <header className="overlook">
      <h1><span className="window" aria-hidden="true"><span ref={leoInWindow} data-mood={answer ? 'caution' : 'idle'}><img src="/icons/48.png" alt="" width="48" height="48" /></span></span> L.I.O.N.</h1>
      <div className={'site-card' + (site?.monitoring ? ' connected' : '')}>
        <strong>{site?.monitoring ? (zh ? '正在后台检查' : 'Background checks on')
          : !site ? (zh ? '此页面不支持检查' : 'Page checks unavailable')
          : site.allowed ? (zh ? '尚未连接' : 'Waiting for connection')
          : (zh ? '仅按需检查' : 'On-demand checks only')}</strong>
        <p role="status">{status(site, language)}</p>
        {!site && <small>{zh ? '打开普通网页，或在下方检查短信。' : 'Open a regular website or check a message below.'}</small>}
        {site && !site.monitoring && !site.guidanceOnly && <small>{site.allowed
          ? (zh ? '请刷新网页并重新打开扩展程序。' : 'Reload the page and reopen L.I.O.N.')
          : (zh ? '可在设置中允许后台检查。' : 'Allow background checks in Settings.')}</small>}
      </div>
      </header>
      <button className="primary" autoFocus onClick={checkPage}>
        <svg aria-hidden="true" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round">
          <path d="M7 3h10a5 5 0 0 1 5 5v5a5 5 0 0 1-5 5h-6l-6 4v-4.4A5 5 0 0 1 2 13V8a5 5 0 0 1 5-5Z" />
          <path d="M7 10.5h2m2 0h2m2 0h2" />
        </svg>
        {site ? (zh ? '询问 L.I.O.N.' : 'Ask L.I.O.N.') : (zh ? '检查短信' : 'Check an SMS')}
      </button>
      {answer && <p className="answer" role="alert">{findings[language][answer]}</p>}
      {!answer && <nav aria-label={zh ? '快捷操作' : 'Quick actions'}>
        {site && <button onClick={sms}>{zh ? '检查短信' : 'Check an SMS'}</button>}
        <a href={companion + '/#' + language} target="_blank" rel="noreferrer">{zh ? '检查信息、链接或截图' : 'Check a link or screenshot'}</a>
        <a href="/circle.html" target="_blank" rel="noreferrer">{zh ? '信任圈' : 'Trusted Circle'}</a>
      </nav>}
      <footer>
        <a href={`${companion}/recovery#${language}`} target="_blank" rel="noreferrer">
          <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8">
            <circle cx="12" cy="12" r="9.25"/><circle cx="12" cy="12" r="4"/>
            <path d="m5.5 5.5 3.7 3.7m5.6 5.6 3.7 3.7M5.5 18.5l3.7-3.7m5.6-5.6 3.7-3.7"/>
          </svg>
          {zh ? '我被骗了' : 'I’ve been scammed'}
        </a>
        <button className="plain" onClick={openSettings}>
          <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
            <path d="M3 7h4m5 0h9M3 17h9m5 0h4"/><circle cx="9.5" cy="7" r="2.5"/><circle cx="14.5" cy="17" r="2.5"/>
          </svg>
          {zh ? '设置' : 'Settings'}</button>
        {answer && <button className="plain" onClick={sms}>{zh ? '检查短信' : 'Check an SMS'}</button>}
      </footer>
    </main>
  );
}
