import type { BenefitClaim } from './claim.ts';
import { guidance } from './registry.ts';
import { gstGuide, reviewed } from './sources.ts';

export { extractBenefit, type BenefitClaim } from './claim.ts';
export { refreshGuidance } from './registry.ts';
export { registryVersion } from './sources.ts';

export interface Assessment {
  finding: 'contradicted' | 'supported' | 'unverified' | 'insufficient';
  advice: string;
  action: { label: string; url: string };
  evidence: { source: string; checked: string; scope: string; current?: boolean };
}

export function needsSignInCheck(claim: BenefitClaim) {
  return claim.request === 'payout' && claim.service === 'govpayouts';
}

export async function assessBenefit(
  claim: BenefitClaim,
  language: 'en' | 'zh-Hans',
  options: { signedInIndependently?: boolean; via?: 'companion' | URL } = {},
): Promise<Assessment> {
  const zh = language === 'zh-Hans';
  const action = claim.scheme === 'gst' ? {
    label: zh ? '查看消费税补助券官网' : 'Open the GST Voucher guide',
    url: gstGuide,
  } : {
    label: zh ? '查看社理会购物券领取指南' : 'Open the CDC claim guide',
    url: zh ? 'https://vouchers.cdc.gov.sg/residents/how-to-claim-and-spend-chinese/' :
      'https://vouchers.cdc.gov.sg/residents/how-to-claim-and-spend/',
  };
  if (claim.request === 'unknown') {
    return {
      finding: 'insufficient',
      advice: zh ? '资料不足，无法判断这个请求。请查阅官方指南。' :
        'There’s not enough information to check this request. See the official guide.',
      action,
      evidence: {
        source: action.url,
        checked: reviewed,
        scope: zh ? '仅凭计划名称或一个填写栏，无法判断您正在办理什么手续。' :
          'A scheme name or field alone doesn’t tell me which step you’re taking.',
      },
    };
  }
  const evidence = await guidance(claim.request, options.via);
  if (!evidence.current) {
    return {
      finding: 'unverified',
      advice: claim.request === 'sms-bank' ?
        (zh ? '透露银行资料可能让您损失金钱。我无法查阅最新指南，请勿回复。' :
          'Sharing bank details could cost you money. I can’t check the latest guidance, so don’t reply.') :
        (zh ? '我无法查阅最新指南。请先向有关机构核实。' :
          'I can’t check the latest guidance. Check directly with the scheme before sharing anything.'),
      action,
      evidence: {
        ...evidence,
        scope: zh ? '上次查阅的资料可能已过时，无法确认目前的办理步骤。' :
          'The last guidance may be out of date. I couldn’t confirm the current process.',
      },
    };
  }
  if (claim.request === 'payout') {
    const matches = needsSignInCheck(claim) && options.signedInIndependently === true;
    return {
      finding: matches ? 'supported' : 'unverified',
      advice: matches ?
        (zh ? '您可以更新领取补助的银行账户。切勿透露网银密码。' :
          'You can update your GST payout account after signing in with Singpass. Never share a bank password.') :
        (zh ? '我无法核实这个请求。请从政府网站登录。' :
          'I can’t verify this request. Start from the government website.'),
      action,
      evidence: {
        ...evidence,
        scope: zh ? '通过 Singpass 登录政府电子服务后，您可更新收款银行账户。' :
          'GovBenefits describes updating a GST Voucher cash payout account in e-services after signing in with Singpass.',
      },
    };
  }
  if (claim.request === 'mobile') {
    const matches = claim.service === 'redeem';
    return {
      finding: matches ? 'supported' : 'unverified',
      advice: matches ?
        (zh ? '领取购物券时，可能需要验证手机号码。切勿把验证码告诉别人。' :
          'Mobile verification is sometimes expected when claiming CDC Vouchers. Never share the code with anyone.') :
        (zh ? '我无法核实这个请求。请通过官方指南领取购物券。' :
          'I can’t verify this request. Start from the official claim guide.'),
      action,
      evidence: {
        ...evidence,
        scope: zh ? '社理会购物券的官方领取网站 signup.redeem.gov.sg 可能会验证您的手机号码。' :
          'The CDC claim service at signup.redeem.gov.sg may verify the mobile number that will receive your vouchers.',
      },
    };
  }
  return {
    finding: 'contradicted',
    advice: zh ? '透露银行资料可能让您损失金钱。请勿回复这条短信。' :
      'You could lose money by sharing bank details. Don’t reply to this SMS.',
    action,
    evidence: {
      ...evidence,
      scope: zh ? '领取社理会购物券时，政府绝不会通过短信索取银行资料。' :
        'RedeemSG and gov.sg never ask for bank details by SMS to claim CDC Vouchers.',
    },
  };
}
