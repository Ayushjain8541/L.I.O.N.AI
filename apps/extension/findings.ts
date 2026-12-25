import type { Finding } from './check';
import type { Language } from './language';

export const findings: Record<Language, Record<Finding, string>> = {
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
