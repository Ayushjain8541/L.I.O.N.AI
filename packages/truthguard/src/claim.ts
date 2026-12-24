export type BenefitClaim =
  | { scheme: 'cdc'; request: 'sms-bank' | 'mobile'; service?: 'redeem' }
  | { scheme: 'gst'; request: 'payout'; service?: 'govpayouts' }
  | { scheme: 'gst' | 'cdc'; request: 'unknown'; detail?: 'mobile' | 'bank' };

// Also runs as a standalone chrome.scripting injection. Only categories leave
// the isolated world. Never read form values, page links or URL parameters.
export function extractBenefit(message?: string, channel?: 'sms'): BenefitClaim | null {
  let text = message?.slice(0, 8000) ?? '';
  let complete = message !== undefined && message.length < 8000;
  if (message === undefined) {
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let i = 0; i < 1000 && text.length < 8000; i++) {
      const node = walker.nextNode();
      if (!node) {
        complete = true;
        break;
      }
      const parent = node.parentElement;
      if (!parent || parent.closest('textarea, select, script, style, [contenteditable]') ||
          !parent.checkVisibility({ visibilityProperty: true, opacityProperty: true })) continue;
      text += ' ' + node.textContent?.slice(0, 8000 - text.length);
    }
  }
  text = text.normalize('NFKC').replace(/\s+/g, ' ');
  const origin = message === undefined ? location.origin : undefined;
  const gst = /\bgst\s*v(?:oucher)?s?\b|消费税补助券/i.test(text);
  const cdc = /\bcdc\s*vouchers?\b|(?:社理会|CDC)\s*(?:邻里)?购物券/i.test(text);
  const claim = cdc && /\b(?:claim|claiming|redeem)\b|领取|申领/i.test(text);
  const sms = channel === 'sms' || /\bsms\b|\btext message\b|短信|简讯/i.test(text);
  const bank = /bank(?:ing)? (?:account|details|information|credentials|login)|银行(?:账[户号]|资料|信息|详情)/i;
  const request = /\b(?:enter|provide|send|share|submit|key in|reply|verify|confirm|ask(?:s|ing)? for)\b|提供|填写|输入|提交|回复|发送/i;
  const warning = /\b(?:never|do not|don['’]t|will not)\b|绝不|不会|请勿|切勿/i;
  // An affirmative request can cover several comma-separated fields.
  // Stop carrying it at a warning, but ignore secrecy instructions after the details.
  const asksForBank = text.split(/[.!?。！？;；]|\bbut\b|但是|但/i).some(sentence => {
    let requested = false;
    return sentence.split(',').some(part => {
      const verb = part.search(request);
      const detail = part.search(bank);
      if (verb >= 0) requested = true;
      const beforeRequest = detail < 0 ? part : part.slice(0, Math.max(verb, detail));
      if (warning.test(beforeRequest)) requested = false;
      return requested && detail >= 0;
    });
  });
  if (claim && sms && asksForBank) {
    return { scheme: 'cdc', request: 'sms-bank' };
  }
  // Do not replace a password warning with support for a different step.
  if (message === undefined && (gst || cdc) &&
      Array.from(document.querySelectorAll('input[type="password"]:enabled:not([readonly])'))
        .some((field) => field.checkVisibility({ visibilityProperty: true, opacityProperty: true }))) return null;
  if (gst && /update|change|更新|更改/i.test(text) && /bank account|bank details|银行账[号户]/i.test(text)) {
    return {
      scheme: 'gst', request: 'payout',
      service: origin === 'https://www.govpayouts.gov.sg' ? 'govpayouts' : undefined,
    };
  }
  if (claim && !bank.test(text) && /\b(?:mobile|phone)\b|手机/i.test(text) &&
      /\b(?:verify|verification|one.time code|otp)\b|验证/i.test(text)) {
    return {
      scheme: 'cdc', request: 'mobile',
      service: origin === 'https://signup.redeem.gov.sg' ? 'redeem' : undefined,
    };
  }
  // Offer a category only for one unambiguous request in the bounded scan.
  // This is still insufficient to establish the purpose, service or sign-in.
  if (complete && cdc !== gst && !warning.test(text) &&
      !/password|passcode|\botp\b|one.time code|密码|验证码/i.test(text) &&
      (request.test(text) || /\bregister\b|登记|注册/i.test(text))) {
    const phone = /\b(?:mobile|phone)\b|手机/i.test(text);
    if (cdc && phone && !bank.test(text)) return { scheme: 'cdc', request: 'unknown', detail: 'mobile' };
    if (gst && !phone && bank.test(text)) return { scheme: 'gst', request: 'unknown', detail: 'bank' };
  }
  return cdc || gst ? { scheme: cdc ? 'cdc' : 'gst', request: 'unknown' } : null;
}
