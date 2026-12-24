import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GET } from '@lion/truthguard/server';
import { assessBenefit, extractBenefit, registryVersion } from '@lion/truthguard';

test('a companion can retrieve public GST guidance, never proxy a supplied verifier or credentials', async (t) => {
  const traffic = [];
  const gst = 'https://www.govbenefits.gov.sg/government-benefits-schemes/gst-voucher/';
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    const outgoing = new Request(url, init);
    traffic.push([outgoing.method, outgoing.url, outgoing.credentials, outgoing.redirect, [...outgoing.headers]]);
    // Excerpt from GovBenefits, retrieved 2026-12-24.
    const reply = new Response(`<p>You can check and update your bank account details registered with us by
      logging in to our <a href="https://www.govpayouts.gov.sg/cds/main/login">e-services</a> with your Singpass.</p>`,
      { headers: { 'content-type': 'text/html' } });
    return Object.defineProperty(reply, 'url', { value: gst });
  });
  const endpoint = 'https://companion.test/api/truthguard';
  for (const query of ['?scheme=https://fake.test/', '?scheme=gst&url=private', '?scheme=gst&scheme=cdc']) {
    assert.equal((await GET(new Request(endpoint + query))).status, 400);
  }
  assert.deepEqual(traffic, []);
  const response = await GET(new Request(`${endpoint}?scheme=gst`, { headers: { Cookie: 'token=private' } }));
  assert.equal(response.status, 200);
  assert.deepEqual((await response.json()).confirmed, [gst]);
  assert.deepEqual(traffic, [['GET', gst, 'omit', 'error', []]]);
});

test('a companion check sends only the public scheme and ignores a stale response', async (t) => {
  const now = Date.parse('2027-02-09T12:00:00Z');
  t.mock.timers.enable({ apis: ['Date'], now });
  const traffic = [];
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    const outgoing = new Request(new URL(url, 'https://companion.test/'), init);
    traffic.push([outgoing.method, outgoing.url, outgoing.credentials, outgoing.referrerPolicy, outgoing.body]);
    return Response.json({
      version: registryVersion, checkedAt: now - 10 * 86400000,
      confirmed: ['https://vouchers.cdc.gov.sg/residents/info/'],
    });
  });
  const claim = extractBenefit('Claim CDC Vouchers: send banking details to https://fake.test/?private=fiction', 'sms');
  const result = await assessBenefit(claim, 'en', { via: 'companion' });
  assert.deepEqual(traffic, [['GET', 'https://companion.test/api/truthguard?scheme=cdc', 'omit', 'no-referrer', null]]);
  assert.equal(result.finding, 'unverified');
  assert.match(result.advice, /don’t reply/i);
});

test('a configured extension can refresh through a public service when direct reads are unavailable', async (t) => {
  const now = Date.parse('2027-02-08T12:00:00Z');
  t.mock.timers.enable({ apis: ['Date'], now });
  const traffic = [];
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    const outgoing = new Request(url, init);
    traffic.push([outgoing.method, outgoing.url, outgoing.credentials, outgoing.referrerPolicy, outgoing.body]);
    if (outgoing.url.startsWith('https://evidence.test/')) return GET(outgoing);
    // Only a current advisory on the pinned domain can renew this finding.
    if (outgoing.url === 'https://vouchers.cdc.gov.sg/residents/info/') {
      const reply = new Response(`<a href="https://go.gov.sg/cdcv">Claim</a>
        <p>RedeemSG or gov.sg will never send SMSes asking for your personal information or banking details to claim the vouchers.</p>`,
        { headers: { 'content-type': 'text/html' } });
      return Object.defineProperty(reply, 'url', { value: outgoing.url });
    }
    return new Response(null, { status: 503 });
  });
  const claim = extractBenefit('Claim CDC Vouchers: send bank details to https://fake.test/?secret=fiction', 'sms');
  const result = await assessBenefit(claim, 'en', { via: new URL('https://evidence.test/') });
  assert.equal(result.finding, 'contradicted');
  assert.deepEqual(traffic.map((entry) => entry[1]).sort(), [
    'https://evidence.test/api/truthguard?scheme=cdc',
    'https://vouchers.cdc.gov.sg/residents/faq/',
    'https://vouchers.cdc.gov.sg/residents/info/',
  ]);
  for (const [method, , credentials, policy, body] of traffic) {
    assert.deepEqual([method, credentials, policy, body], ['GET', 'omit', 'no-referrer', null]);
  }
});
