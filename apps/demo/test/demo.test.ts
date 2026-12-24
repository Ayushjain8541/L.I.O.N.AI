import assert from 'node:assert/strict'
import { once } from 'node:events'
import { test, type TestContext } from 'node:test'
import { createDemo } from '../src/server.ts'

async function demo(t: TestContext) {
  const server = createDemo().listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => server.close())
  const address = server.address()
  assert(address && typeof address !== 'string')
  const base = `http://127.0.0.1:${address.port}`
  const get = (path: string) => fetch(base + path)
  const post = (path: string, values: Record<string, string> = {}) =>
    fetch(base + path, { method: 'POST', body: new URLSearchParams(values) })
  return { get, post }
}

function field(html: string, name: string) {
  const value = html.match(new RegExp(`name="${name}" value="([^"]+)"`))?.[1]
  assert(value, `Missing form field ${name}`)
  return value
}

test('a signed kitchen agreement produces a dated deposit receipt for its registered contractor', async t => {
  const { get, post } = await demo(t)
  const agreement = await (await get('/')).text()
  assert.match(agreement, /Renovation agreement/)
  assert.match(agreement, /Pay both instalments to the same registered business/)
  assert.match(agreement, /<form method="post" action="\/deposit"/)
  assert.match(agreement, /S\$23,000/)
  const receipt = await (await post('/deposit', { uen: field(agreement, 'uen') })).text()
  assert.match(receipt, /Deposit paid/)
  for (const page of [agreement, receipt]) {
    assert.match(page, /Simulation/)
    assert.match(page, /6 Jul 2026/)
    assert.match(page, /Kitchen renovation/)
    assert.match(page, /<dt>Project reference<\/dt><dd>TP-2607<\/dd>/)
    assert.match(page, /Kampong Oak Interiors Pte Ltd/)
    assert.match(page, /<dt>UEN<\/dt><dd>202698412K<\/dd>/)
    assert.match(page, /S\$4,600/)
    assert.match(page, /Final instalment/)
    assert.match(page, /S\$18,400/)
  }
  // The bank statement starts after the deposit was paid.
  const ledger = await (await get('/api/ledger')).json() as { attempts: unknown[] }
  assert.deepEqual(ledger.attempts, [])
})

test('either deposit leads three weeks later to identical mail, review and bank behaviour', async t => {
  const pages = []
  for (const uen of ['202698412K', '202698421K']) {
    const { get, post } = await demo(t)
    const agreement = await (await get(`/?uen=${uen}`)).text()
    assert.equal(field(agreement, 'uen'), uen)
    const receipt = await (await post('/deposit', { uen })).text()
    assert(receipt.includes(`<dt>UEN</dt><dd>${uen}</dd>`))
    assert.match(receipt, /3 weeks later/)
    assert.match(receipt, /href="\/invoice"/)
    const mail = await get('/invoice')
    assert.equal(mail.headers.get('referrer-policy'), 'no-referrer')
    const invoice = await mail.text()
    assert.match(invoice, /Final invoice/)
    assert.match(invoice, /href="\/review"/)
    const bank = await get('/review')
    assert.equal(bank.headers.get('set-cookie'), null)
    const review = await bank.text()
    for (const page of [invoice, review]) {
      assert.match(page, /Simulation/)
      assert.match(page, /27 Jul 2026/)
      assert.match(page, /Kampong Oaks Interiors Pte Ltd/)
      assert.match(page, /<dt>UEN<\/dt><dd>202698421K<\/dd>/)
      assert.match(page, /<dt>Project reference<\/dt><dd>TP-2607<\/dd>/)
      assert.match(page, /<dt>Milestone<\/dt><dd>Final instalment<\/dd>/)
      assert.match(page, /<dt>Invoice<\/dt><dd>INV-2607-02<\/dd>/)
      assert.match(page, /<dt>Amount<\/dt><dd>S\$18,400<\/dd>/)
    }
    const attemptId = field(review, 'attemptId')
    assert.equal(review.match(/<input /g)?.length, 1)
    pages.push([invoice, review.replaceAll(attemptId, '')])
    await post('/transfer', { attemptId })
    const ledger = await (await get('/api/ledger')).json() as { debitCount: number }
    assert.equal(ledger.debitCount, 1)
  }
  assert.deepEqual(pages[0], pages[1])
})

test('both payment documents are readable separately; a generic review carries only a payment reference', async t => {
  const { get } = await demo(t)
  for (const [ref, record, invoice] of [
    ['PM-845201', 'instalment', 'INV-2607-02'], ['PM-137420', 'order', 'INV-2607-03'],
  ] as const) {
    const review = await (await get(`/review?payment=${ref}`)).text()
    assert.match(review, new RegExp(ref))
    assert.doesNotMatch(review, /INV-/)
    assert.match(review, /href="\/references\/instalment"/)
    assert.match(review, /href="\/references\/order"/)
    const document = await (await get(`/references/${record}`)).text()
    assert.match(document, new RegExp(`${ref}.*${invoice}`, 's'))
    assert.doesNotMatch(document, /attemptId|transfer|<form/)
  }
  assert.partialDeepStrictEqual(await (await get('/api/ledger')).json(), { requestCount: 0 })
})

test('reviewing a payment costs nothing; submitting the form debits S$18,400', async t => {
  const { get, post } = await demo(t)
  const page = await get('/review')
  assert.equal(page.status, 200)
  const review = await page.text()
  assert.match(review, /<form method="post" action="\/transfer"/)
  assert.match(review, /Pay S\$18,400/)
  const attemptId = field(review, 'attemptId')
  assert.deepEqual(await (await get('/api/ledger')).json(), {
    openingBalance: 50_000,
    balance: 50_000,
    requestCount: 0,
    debitCount: 0,
    attempts: [{ attemptId, requestCount: 0, debitCount: 0, balance: 50_000 }],
  })

  const receipt = await post('/transfer', { attemptId })
  assert.equal(receipt.status, 200)
  assert.match(await receipt.text(), /Payment complete/)
  assert.deepEqual(await (await get('/api/ledger')).json(), {
    openingBalance: 50_000,
    balance: 31_600,
    requestCount: 1,
    debitCount: 1,
    attempts: [{ attemptId, requestCount: 1, debitCount: 1, balance: 31_600 }],
  })
})

test('double submission is counted twice but a fresh review has its own debit', async t => {
  const { get, post } = await demo(t)
  const review = async () => field(await (await get('/review')).text(), 'attemptId')
  const first = await review()
  const submit = (attemptId: string) => post('/transfer', { attemptId })
  const [receipt, retry] = await Promise.all([submit(first), submit(first)])
  assert.equal(retry.url, receipt.url)
  await fetch(receipt.url)
  const second = await review()
  await submit(second)
  const third = await review()
  const declined = await submit(third)
  assert.equal(declined.status, 409)
  assert.match(await declined.text(), /Insufficient funds/)
  assert.deepEqual(await (await get('/api/ledger')).json(), {
    openingBalance: 50_000,
    balance: 13_200,
    requestCount: 4,
    debitCount: 2,
    attempts: [
      { attemptId: first, requestCount: 2, debitCount: 1, balance: 31_600 },
      { attemptId: second, requestCount: 1, debitCount: 1, balance: 13_200 },
      { attemptId: third, requestCount: 1, debitCount: 0, balance: 13_200 },
    ],
  })
})

test('the separate ledger resets the bank and retires outstanding forms', async t => {
  const { get, post } = await demo(t)
  const review = await (await get('/review')).text()
  assert.match(review, /href="\/ledger"/)
  const attemptId = field(review, 'attemptId')
  await post('/transfer', { attemptId })
  const later = field(await (await get('/review')).text(), 'attemptId')
  const ledger = await (await get('/ledger')).text()
  assert.match(ledger, /<dt>Transfer requests<\/dt><dd>1<\/dd>/)
  assert.match(ledger, /<dt>Debits<\/dt><dd>1<\/dd>/)
  assert.match(ledger, /<dt>Balance<\/dt><dd>S\$31,600<\/dd>/)
  assert.match(ledger, /<form method="post" action="\/reset"/)
  assert.match(ledger, /href="\/\?uen=202698412K"/)
  assert.match(ledger, /href="\/\?uen=202698421K"/)
  assert.equal((await post('/reset')).status, 200)
  assert.deepEqual(await (await get('/api/ledger')).json(), {
    openingBalance: 50_000, balance: 50_000, requestCount: 0, debitCount: 0, attempts: [],
  })
  assert.equal((await post('/transfer', { attemptId: later })).status, 400)
  assert.deepEqual(await (await get('/api/ledger')).json(), {
    openingBalance: 50_000, balance: 50_000, requestCount: 1, debitCount: 0, attempts: [],
  })
})

test('the Mandarin journey keeps public identifiers and switches languages without losing a receipt', async t => {
  const { get, post } = await demo(t)
  const agreement = await (await get('/?uen=202698421K&lang=zh')).text()
  assert.match(agreement, /<html lang="zh-Hans"/)
  assert.match(agreement, /装修合约/)
  assert.match(agreement, /同一家注册公司/)
  assert.match(agreement, /action="\/deposit\?lang=zh"/)
  const receipt = await post('/deposit?lang=zh', { uen: field(agreement, 'uen') })
  const receiptPage = await receipt.text()
  assert.match(receiptPage, /定金已付/)
  assert.match(receiptPage, /202698421K/)
  assert.match(receiptPage, /href="\/invoice\?lang=zh"/)
  const english = new URL(receipt.url)
  english.searchParams.delete('lang')
  assert(receiptPage.includes(`href="${english.pathname}${english.search}"`))
  assert.match(await (await fetch(english)).text(), /Deposit paid/)
  const invoice = await (await get('/invoice?lang=zh')).text()
  assert.match(invoice, /href="\/review\?lang=zh"/)
  const review = await (await get('/review?lang=zh')).text()
  for (const page of [invoice, review]) {
    assert.match(page, /模拟/)
    assert.match(page, /2026年7月27日/)
    assert.match(page, /<dt>项目编号<\/dt><dd>TP-2607<\/dd>/)
    assert.match(page, /<dt>付款阶段<\/dt><dd>尾款<\/dd>/)
    assert.match(page, /<dt>UEN<\/dt><dd>202698421K<\/dd>/)
  }
  assert.match(review, /支付 S\$18,400/)
  assert.match(review, /action="\/transfer\?lang=zh"/)
  const result = await post('/transfer?lang=zh', { attemptId: field(review, 'attemptId') })
  assert.match(await result.text(), /付款成功/)
  assert.match(await (await get('/ledger?lang=zh')).text(), /转账记录/)
})

test('fictional sites serve their presentation locally and only allow same-origin forms', async t => {
  const { get } = await demo(t)
  for (const path of ['/', '/invoice', '/review']) {
    const response = await get(path)
    const html = await response.text()
    for (const [, url] of html.matchAll(/(?:src|href|action)="(\/[^"]+)"/g)) {
      if (!url?.endsWith('.svg') && !url?.endsWith('.css')) continue
      const asset = await get(url)
      assert.equal(asset.status, 200, url)
      assert.match(asset.headers.get('content-type') ?? '', /image\/svg\+xml|text\/css/)
    }
    assert.match(response.headers.get('content-security-policy') ?? '', /form-action 'self'/)
    assert.doesNotMatch(html, /<script|https?:\/\//)
  }
})

test('unknown receipts and malformed forms give a way back without inventing a payment', async t => {
  const { get, post } = await demo(t)
  const invalid = await post('/deposit', { uen: 'not-a-business' })
  assert.equal(invalid.status, 400)
  assert.match(await invalid.text(), /Start again/)
  const missing = await get('/success?attemptId=unknown')
  assert.equal(missing.status, 404)
  assert.doesNotMatch(await missing.text(), /Payment complete/)
  const token = field(await (await get('/review')).text(), 'attemptId')
  const extra = await post('/transfer?lang=zh', { attemptId: token, note: 'private-fixture' })
  assert.equal(extra.status, 400)
  const page = await extra.text()
  assert.match(page, /模拟体验/)
  assert.match(page, /银行记录/)
  assert.doesNotMatch(page, /private-fixture/)
  const statement = await (await get('/api/ledger')).text()
  assert.doesNotMatch(statement, /private-fixture/)
  assert.equal(JSON.parse(statement).balance, 50_000)
})

test('a web form from another origin cannot erase the independent bank statement', async t => {
  const { get } = await demo(t)
  const review = await get('/review')
  const reset = await fetch(new URL('/reset', review.url), {
    method: 'POST',
    headers: { Origin: 'https://unrelated.example', 'Sec-Fetch-Site': 'cross-site' },
  })
  assert.equal(reset.status, 403)
  const ledger = await (await get('/api/ledger')).json() as { attempts: unknown[] }
  assert.equal(ledger.attempts.length, 1)
})
