// Curated by checking these public pages on 24 December 2026. A refresh
// reconfirms a scoped statement and route. Only a release can add a new one.
export const reviewed = '2026-12-24';
export const registryVersion = `${reviewed}.1`;
export const gstGuide = 'https://www.govbenefits.gov.sg/government-benefits-schemes/gst-voucher/';
export const sources = {
  'sms-bank': {
    url: 'https://vouchers.cdc.gov.sg/residents/info/',
    statement: 'will never send SMSes asking for your personal information or banking details to claim the vouchers.',
    link: 'https://go.gov.sg/cdcv',
  },
  mobile: {
    url: 'https://vouchers.cdc.gov.sg/residents/faq/',
    statement: 'a One Time Password (OTP) will be sent to the mobile number you have keyed in for verification',
    link: 'https://signup.redeem.gov.sg/?lang=en-US',
  },
  payout: {
    url: gstGuide,
    statement: 'You can check and update your bank account details registered with us by logging in to our e-services with your Singpass.',
    link: 'https://www.govpayouts.gov.sg/cds/main/login',
  },
} as const;

export type SourceId = keyof typeof sources;

export async function confirmSource(id: SourceId): Promise<boolean> {
  const { url, statement, link } = sources[id];
  const response = await fetch(url, {
    credentials: 'omit', referrerPolicy: 'no-referrer', redirect: 'error', cache: 'no-store',
    signal: AbortSignal.timeout(3500),
  });
  if (response.status !== 200 || response.url !== url ||
      !response.headers.get('content-type')?.startsWith('text/html')) return false;
  // Read inert text; never navigate, execute scripts or render external markup.
  const html = (await response.text()).replace(/<script\b[^>]*>.*?<\/script>/gis, '');
  const text = html.replace(/<[^>]+>/g, ' ').replaceAll('(opens in new tab)', '').replace(/\s+/g, ' ');
  return html.includes(`href="${link}"`) && text.includes(statement);
}
