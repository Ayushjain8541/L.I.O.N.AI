import type { Language } from '../language';
import type { Concern } from './observe';

export function warningText(language: Language, concern: Concern | 'unknown', paused: boolean) {
  if (language === 'zh-Hans') {
    const detail = {
      'bank-account': '银行账号', 'bank-password': '网银密码', 'bank-code': '银行验证码', unknown: '银行资料',
    }[concern];
    return {
      title: paused ? '已暂停提交' : concern === 'unknown' ? '无法确定资料是否已发出' : `在这里输入可能泄露您的${detail}`,
      advice: paused ? `泄露${detail}可能让他人转走您的钱。如果已输入，请立即联系银行。` :
        concern === 'unknown' ? '如果已输入银行资料，请立即联系银行。' : '请直接打开快递公司的官方应用查看配送情况。',
      why: '为什么？',
      reason: `配送包裹通常不需要您的${detail}。网页可能在您提交前就读取您输入的资料。`,
      leave: '离开网页', dismiss: '关闭', options: '其他选项',
      acknowledge: '我了解分享这些资料的风险', resume: '仍要继续',
    };
  }
  const detail = {
    'bank-account': 'bank account number', 'bank-password': 'banking password', 'bank-code': 'banking code',
    unknown: 'banking details',
  }[concern];
  return {
    title: paused ? 'Form paused' : concern === 'unknown' ? 'I can’t tell if your details were sent' :
      `Typing here could expose your ${detail}`,
    advice: paused ? `Sharing your ${detail} could give someone access to your money. Call your bank if you entered it.` :
      concern === 'unknown' ? 'If you entered your banking details, call your bank now.' :
        'Check the delivery in the courier’s own app.',
    why: 'Why?',
    reason: `A courier usually doesn’t need your ${detail} to deliver a parcel. Sites can read what you type before you submit.`,
    leave: 'Leave page', dismiss: 'Dismiss', options: 'Other options',
    acknowledge: 'I understand the risk of sharing these details', resume: 'Continue anyway',
  };
}
