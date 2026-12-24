import { useState } from 'react';
import { ask, type Finding } from '../../check';
import { assessBenefit, extractBenefit, needsSignInCheck, type Assessment, type BenefitClaim } from '@lion/truthguard';
import { BenefitAnswer, BenefitQuestion, SmsCheck } from './BenefitAnswer';
import { guidanceService } from '../../guidance';
import { chooseCheck } from '../../investigation/client';
import type { Language } from '../../language';
import type { Site } from '../../site';

const findings: Record<Language, Record<Finding, string>> = {
  en: {
    phone: 'This page asks for a phone number. Check who will receive it before sharing.',
    email: 'This page asks for an email address. Check who will receive it before sharing.',
    otp: 'This page asks for a one-time code. Check what the code approves before entering it.',
    password: 'This page asks for a password. Check the web address before signing in.',
    unknown: 'I can’t tell what this page is asking for. Check with the organisation directly if you’re unsure.',
    unavailable: 'I can’t check this page.',
  },
  'zh-Hans': {
    phone: '此网页要求您填写电话号码。请先确认谁会收到您的资料。',
    email: '此网页要求您填写电子邮箱地址。请先确认谁会收到您的资料。',
    otp: '此网页要求您输入一次性验证码。请先确认验证码会批准什么操作。',
    password: '此网页要求您输入密码。请先核对网址。',
    unknown: '我无法判断此网页要求您做什么。如果不确定，请直接向有关机构核实。',
    unavailable: '我无法检查此网页。',
  },
};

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

export function Home({ site, language, openSettings }: Props) {
  const [answer, setAnswer] = useState<Finding | Assessment | BenefitClaim | Clarification | 'sms' | 'checking'>();
  const zh = language === 'zh-Hans';
  const companion = import.meta.env.WXT_COMPANION_URL || 'http://localhost:3000';

  async function checkBenefit(claim: BenefitClaim, signedInIndependently = false) {
    setAnswer('checking');
    const local = await assessBenefit(claim, language, { signedInIndependently, via: guidanceService });
    if (local.finding !== 'insufficient' || claim.request !== 'unknown') return setAnswer(local);
    const facts = claim.scheme === 'cdc' && claim.detail === 'mobile' ?
      { kind: 'benefit', scheme: 'cdc', detail: 'mobile' } as const :
      claim.scheme === 'gst' && claim.detail === 'bank' ?
        { kind: 'benefit', scheme: 'gst', detail: 'bank' } as const : null;
    const choice = facts && await chooseCheck(facts);
    if (!choice) return setAnswer(local);
    // Neither model selection nor an answer about intent can supply service
    // origin or sign-in evidence. Both checks stay unverified.
    const candidate: BenefitClaim = claim.scheme === 'cdc' ?
      { scheme: 'cdc', request: 'mobile' } : { scheme: 'gst', request: 'payout' };
    if (choice.check === 'clarify') return setAnswer({ candidate, local });
    const result = await choice.read(() => assessBenefit(candidate, language, { via: guidanceService }));
    setAnswer(result ?? local);
  }

  async function checkPage() {
    if (!site) return setAnswer('sms');
    setAnswer('checking');
    const [frame] = await chrome.scripting.executeScript({
      target: { tabId: site.tabId },
      func: extractBenefit,
    }).catch(() => []);
    const claim = frame?.result;
    if (!claim) setAnswer(await ask(site));
    else if (needsSignInCheck(claim)) setAnswer(claim);
    else await checkBenefit(claim);
  }

  const back = () => setAnswer(undefined);
  const sms = () => setAnswer('sms');
  if (answer === 'checking') return <main><p role="status">{zh ? '正在检查请求…' : 'Checking the request…'}</p></main>;
  if (answer === 'sms') return <SmsCheck language={language} check={checkBenefit} back={back} />;
  if (typeof answer === 'object') {
    if ('candidate' in answer) {
      return <BenefitQuestion language={language} purpose={answer.candidate.scheme}
        choose={(yes) => yes ? checkBenefit(answer.candidate) : setAnswer(answer.local)} />;
    }
    if ('request' in answer) {
      return <BenefitQuestion language={language} purpose="sign-in"
        choose={(signedIn) => checkBenefit(answer, signedIn)} />;
    }
    return <BenefitAnswer answer={answer} language={language} back={back} sms={sms} />;
  }

  return (
    <main>
      <h1><img src="/icons/48.png" alt="" width="48" height="48" /> L.I.O.N.</h1>
      <p role="status">{status(site, language)}</p>
      <button className="primary" autoFocus onClick={checkPage}>
        <svg aria-hidden="true" viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round">
          <path d="M7 3h10a5 5 0 0 1 5 5v5a5 5 0 0 1-5 5h-6l-6 4v-4.4A5 5 0 0 1 2 13V8a5 5 0 0 1 5-5Z" />
          <path d="M7 10.5h2m2 0h2m2 0h2" />
        </svg>
        {zh ? '询问 L.I.O.N.' : 'Ask L.I.O.N.'}
      </button>
      {answer && <p className="answer" role="alert">{findings[language][answer]}</p>}
      <footer>
        <a href={`${companion}/recovery#${language}`} target="_blank" rel="noreferrer">
          {zh ? '我被骗了' : 'I’ve been scammed'}
        </a>
        <button className="plain" onClick={openSettings}>{zh ? '设置' : 'Settings'}</button>
        {answer && <button className="plain" onClick={sms}>{zh ? '检查短信' : 'Check an SMS'}</button>}
      </footer>
    </main>
  );
}
