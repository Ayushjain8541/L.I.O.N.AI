import { leoPortrait } from '../../portrait';
import { useEffect, useRef, useState } from 'react';
import { extractBenefit, type Assessment, type BenefitClaim } from '@lion/truthguard';
import type { Language } from '../../language';

interface SmsProps {
  language: Language;
  back: () => void;
  check: (claim: BenefitClaim) => void;
}

export function SmsCheck({ language, back, check }: SmsProps) {
  const zh = language === 'zh-Hans';
  const message = useRef<HTMLTextAreaElement>(null);
  const [unknown, setUnknown] = useState(false);
  function submit() {
    const input = message.current!;
    const claim = extractBenefit(input.value, 'sms');
    input.value = '';
    if (claim) check(claim);
    else setUnknown(true);
  }
  return (
    <main>
      <label htmlFor="sms">{zh ? '购物券或补助券短信' : 'CDC or GST Voucher SMS'}</label>
      <textarea id="sms" ref={message} autoFocus rows={4} maxLength={8000} autoComplete="off"
        spellCheck={false} aria-describedby="sms-help" onInput={() => setUnknown(false)} />
      <p id="sms-help">{zh ? '短信只在此设备上检查。请删去密码、验证码和个人资料。' :
        'Your message stays on this device. Leave out passwords, codes and personal details.'}</p>
      {unknown && <p role="alert">{zh ? '我无法核实这条短信。请向有关机构查询。' :
        'I can’t verify this SMS. Check directly with the organisation.'}</p>}
      <button className="primary" onClick={submit}>{zh ? '检查短信' : 'Check an SMS'}</button>
      <button className="plain" onClick={back}>{zh ? '返回' : 'Back'}</button>
    </main>
  );
}

interface QuestionProps {
  language: Language;
  purpose: 'sign-in' | 'cdc' | 'gst';
  choose: (yes: boolean) => void;
}

export function BenefitQuestion({ language, purpose, choose }: QuestionProps) {
  const zh = language === 'zh-Hans';
  const question = useRef<HTMLHeadingElement>(null);
  useEffect(() => question.current?.focus(), []);
  const prompts = {
    'sign-in': zh ? '您是自己打开政府网站并用 Singpass 登录的吗？' :
      'Did you open the government site yourself and sign in with Singpass?',
    cdc: zh ? '您是要验证手机号码来领取社理会购物券吗？' :
      'Are you verifying a mobile number to claim CDC Vouchers?',
    gst: zh ? '您是要更新领取消费税补助券的银行账户吗？' :
      'Are you updating the bank account for your GST Voucher payout?',
  };
  return (
    <main>
      <h2 ref={question} tabIndex={-1}>{prompts[purpose]}</h2>
      <div className="choices">
        <button onClick={() => choose(true)}>{zh ? '是' : 'Yes'}</button>
        <button onClick={() => choose(false)}>{zh ? '不是' : 'No'}</button>
        <button onClick={() => choose(false)}>{zh ? '不确定' : 'Unsure'}</button>
      </div>
    </main>
  );
}

interface Props {
  answer: Assessment;
  language: Language;
  back: () => void;
  sms: () => void;
}

export function BenefitAnswer({ answer, language, back, sms }: Props) {
  const zh = language === 'zh-Hans';
  const alert = useRef<HTMLParagraphElement>(null);
  useEffect(() => alert.current?.focus(), [answer]);
  const { advice, action, evidence } = answer;
  return (
    <main>
      <h1><span ref={leoPortrait} aria-hidden="true" data-mood={answer.finding === 'supported' ? 'safe' : answer.finding === 'contradicted' ? 'danger' : 'caution'} style={{display:"inline-block",flex:"none",width:43,height:43}}></span> L.I.O.N.</h1>
      <p className="answer" role="alert" ref={alert} tabIndex={-1}>{advice}</p>
      <a className="primary" target="_blank" rel="noreferrer" href={action.url}>{action.label}</a>
      <details>
        <summary>{zh ? '为什么？' : 'Why?'}</summary>
        <p>{evidence.scope}</p>
        <a href={evidence.source} target="_blank" rel="noreferrer">{new URL(evidence.source).hostname}</a>
        <p>{zh ? '查阅日期：' : 'Checked: '}<time>{evidence.checked}</time></p>
      </details>
      <footer>
        <button className="plain" onClick={back}>{zh ? '返回' : 'Back'}</button>
        <button className="plain" onClick={sms}>{zh ? '检查短信' : 'Check an SMS'}</button>
      </footer>
    </main>
  );
}
