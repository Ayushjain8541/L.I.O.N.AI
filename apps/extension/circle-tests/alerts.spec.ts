import type { Page } from '@playwright/test'
import { expect, grantSite } from '../tests/chrome'
import { confirmDeposit, test } from '../tests/renovation'
import { acknowledgeInCompanion, pair } from './flows'

test('a replacement pairing cannot inherit a cancellation while authorisation is in flight', async ({ installed, page, demo }) => {
  const browser = installed.pages()[0]!
  const senior = await pair(browser, page)
  await browser.bringToFront()
  await browser.goto(demo)
  await grantSite(browser)
  await confirmDeposit(browser)
  await browser.getByRole('link', { name: 'Open mail' }).click()
  await browser.getByRole('link', { name: 'Open my bank' }).click()
  const requests: string[] = []
  installed.on('request', request => {
    if (request.url().endsWith('/api/circle-alert')) requests.push(request.method())
  })
  let release!: () => void
  const pending = new Promise<void>(resolve => { release = resolve })
  await installed.route('**/rest/v1/circle_pairs*', async route => {
    if (route.request().serviceWorker()) await pending
    await route.continue()
  })
  await browser.getByRole('button', { name: 'Pay S$18,400' }).click()
  await expect.poll(() => screen(browser)).toContain('Payment stopped')
  await browser.keyboard.press('Tab')
  await browser.keyboard.press('Tab')
  await browser.keyboard.press('Enter')
  await senior.getByRole('button', { name: 'Stop sharing' }).click()
  await senior.getByRole('button', { name: 'Agree and invite' }).click()
  await expect(senior.getByText(/Waiting for/)).toBeVisible()
  await page.reload()
  await page.getByRole('button', { name: 'Agree and accept' }).tap()
  await expect(page.getByText(/Sharing is on/)).toBeVisible()
  await senior.reload()
  await expect(senior.getByText(/Sharing is on/)).toBeVisible()
  release()
  await expect.poll(() => screen(browser)).toContain('No alert sent')
  await page.reload()
  await expect(page.getByText(/Sharing is on/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'I’ve seen this' })).toHaveCount(0)
  expect(requests).toEqual([])
  await senior.getByRole('button', { name: 'Stop sharing' }).click()
  await expect(senior.getByText(/No trusted contact/)).toBeVisible()
})

async function screen(page: Page) {
  const cdp = await page.context().newCDPSession(page)
  try {
    const { nodes } = await cdp.send('Accessibility.getFullAXTree')
    return nodes.filter(n => !n.ignored).map(n => n.name?.value).join(' ')
  } finally {
    await cdp.detach()
  }
}

test('only the discarded native transfer alerts once; a contact seeing it cannot release money', async ({ installed, page, demo }) => {
  const browser = installed.pages()[0]!
  const senior = await pair(browser, page)
  const traffic: string[] = []
  installed.on('request', request => {
    if (request.url().endsWith('/api/circle-alert')) traffic.push(request.postData() ?? '')
  })
  await browser.bringToFront()
  await browser.goto(demo)
  await grantSite(browser)
  await confirmDeposit(browser)
  await browser.getByRole('link', { name: 'Open mail' }).click()
  await browser.getByRole('link', { name: 'Open my bank' }).click()
  await browser.evaluate(() => {
    document.body.insertAdjacentHTML('beforeend', '<p>Report urgent harm now PRIVATE-123456</p>')
    window.postMessage({ type: 'lion:cancelled', incidentId: crypto.randomUUID() }, '*')
    const form = document.forms[0]!
    form.requestSubmit(form.querySelector('button'))
  })
  const refresh = () => page.getByRole('button', { name: 'Refresh' }).click()
  await refresh()
  await expect(page.getByRole('button', { name: 'I’ve seen this' })).toHaveCount(0)
  expect(traffic).toHaveLength(0)
  await browser.getByRole('button', { name: 'Pay S$18,400' }).dblclick()
  await expect.poll(() => screen(browser)).toContain('Payment stopped. No money was sent.')
  await browser.keyboard.press('Tab')
  await browser.keyboard.press('Tab')
  await browser.keyboard.press('Enter')
  await expect.poll(() => screen(browser)).toContain('Sent by email')
  expect(traffic).toHaveLength(1)
  expect(Object.keys(JSON.parse(traffic[0]!)).sort()).toEqual(['incident', 'kind', 'pairing', 'retry'])
  expect(traffic.join('')).not.toMatch(/private|2026984|18400|Kampong|review/i)
  await refresh()
  await expect(page.getByText(/different company.*No money was sent.*Please call/)).toHaveCount(1)
  await expect(page.locator('main')).not.toContainText(/PRIVATE|2026984|18,400|Kampong/)
  await acknowledgeInCompanion(page)
  await senior.reload()
  await expect(senior.getByText(/Signing out.*automatic alerts from this extension/)).toBeVisible()
  await expect(senior.getByRole('status', { name: 'Payment stopped' })).toContainText('Acknowledged')
  await browser.keyboard.press('Escape')
  await browser.keyboard.press('Enter')
  expect(await (await fetch(`${demo}/api/ledger`)).json()).toMatchObject({
    requestCount: 0, debitCount: 0, balance: 50_000,
  })
  expect(traffic).toHaveLength(1)
  await senior.getByRole('button', { name: 'Stop sharing' }).click()
  await expect(senior.getByText(/No trusted contact/)).toBeVisible()
})

test('Mandarin recovery stays private; a deliberate urgent report and a call request have separate receipts', async ({ installed, page, baseURL }) => {
  const senior = await pair(installed.pages()[0]!, page)
  await senior.getByRole('button', { name: 'Ask for a call' }).click()
  await expect(senior.getByRole('status', { name: 'Help request' })).toContainText('Sent')
  const mobile = await installed.newPage()
  await mobile.setViewportSize({ width: 390, height: 844 })
  await mobile.goto(`${baseURL}/circle`)
  await mobile.getByText('Other demo accounts').click()
  await mobile.getByRole('button', { name: /senior@example.test/ }).click()
  await expect(mobile.getByText(/Sharing is on/)).toBeVisible()
  const sent: string[] = []
  mobile.on('request', request => {
    if (request.url().endsWith('/api/circle-alert')) sent.push(request.postData() ?? '')
  })
  await mobile.goto(`${baseURL}/recovery`)
  await mobile.getByRole('button', { name: '中文' }).click()
  await mobile.getByRole('button', { name: /转了钱/ }).click()
  await mobile.getByText('向信任的人求助').click()
  await expect(mobile.getByRole('link', { name: '打开信任圈' })).toBeVisible()
  await mobile.getByRole('link', { name: '打开信任圈' }).click()
  await mobile.getByText('我急需帮助').click()
  await expect(mobile.getByText(/我可能被骗了/)).toBeVisible()
  expect(sent).toEqual([])
  await mobile.evaluate(() => { document.documentElement.style.fontSize = '200%' })
  await mobile.getByRole('button', { name: '发送紧急提醒' }).press('Enter')
  const status = mobile.getByRole('status', { name: '紧急求助' })
  await expect(status).toContainText('已发出电邮')
  expect(await mobile.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  expect(sent).toHaveLength(1)
  expect(JSON.parse(sent[0]!)).toMatchObject({ kind: 'urgent', retry: false })
  expect(sent.join('')).not.toMatch(/银行|bank|recovery|转了钱/i)
  await page.getByRole('button', { name: '中文' }).tap()
  await page.getByRole('button', { name: '刷新' }).tap()
  const urgent = page.getByRole('region', { name: '紧急求助' })
  await expect(urgent).toContainText('我可能被骗了')
  await expect(urgent).not.toContainText('停止付款')
  await urgent.getByRole('button', { name: '我已看到' }).tap()
  await expect(urgent.getByText('已确认收到')).toBeVisible()
  await mobile.getByRole('button', { name: '刷新' }).press('Enter')
  await expect(status).toContainText('已确认收到')
  await expect(mobile.getByRole('status', { name: '求助信息' })).toContainText('等待对方确认')
  await senior.getByRole('button', { name: 'Stop sharing' }).click()
  await expect(senior.getByText(/No trusted contact/)).toBeVisible()
})

test('synthetic push: truthful outcome, explicit retry after failure, and a single inbox alert', async ({ installed, page }) => {
  const senior = await pair(installed.pages()[0]!, page)
  await expect(page.getByText(/Simulated notifications/)).toBeVisible()
  await page.getByText('Device notifications').tap()
  await page.getByRole('button', { name: 'Simulate push' }).tap()
  await expect(page.getByText('Simulated push enabled.')).toBeVisible()
  const attempts: { incident: string; retry: boolean }[] = []
  senior.on('request', request => {
    if (request.url().endsWith('/api/circle-alert')) attempts.push(request.postDataJSON())
  })
  await senior.getByText('I need urgent help').click()
  const send = senior.getByRole('button', { name: 'Send urgent alert' })
  await send.dblclick()
  const status = senior.getByRole('status', { name: 'Urgent help' })
  const mode = process.env.CIRCLE_DEMO_DELIVERY
  if (mode === 'unavailable') {
    await expect(status).toContainText('Alert failed. Call directly.')
    await senior.getByRole('button', { name: 'Retry alert' }).press('Enter')
    await expect(status).toContainText('Alert failed. Call directly.')
    expect(attempts).toHaveLength(2)
    expect(attempts[1]).toEqual({ ...attempts[0], retry: true })
  } else {
    await expect(status).toContainText(mode === 'push-failed' ? 'Sent by email' : 'Sent by push notification')
    expect(attempts).toHaveLength(1)
  }
  await page.getByRole('button', { name: 'Refresh' }).tap()
  await expect(page.getByText(/I may have been scammed/)).toHaveCount(1)
  await acknowledgeInCompanion(page)
  await senior.reload()
  await expect(status).toContainText('Acknowledged')
  await expect(senior.getByRole('button', { name: 'Retry alert' })).toHaveCount(0)
  await senior.getByRole('button', { name: 'Stop sharing' }).click()
  await expect(senior.getByText(/No trusted contact/)).toBeVisible()
})

test('unclear relationship stays private; after removal even a confirmed cancellation makes no alert request', async ({ installed, page, demo }) => {
  const browser = installed.pages()[0]!
  const senior = await pair(browser, page)
  const attempts: string[] = []
  installed.on('request', request => {
    if (request.url().endsWith('/api/circle-alert')) attempts.push(request.method())
  })
  await browser.goto(demo)
  await grantSite(browser)
  await confirmDeposit(browser)
  await browser.getByRole('link', { name: 'Open mail' }).click()
  const other = await installed.newPage()
  await other.goto(`${demo}/review`)
  await expect.poll(() => screen(other)).toContain('I can’t check this payment')
  await other.keyboard.press('Escape')
  await other.getByRole('button', { name: 'Pay S$18,400' }).click()
  await expect(other.getByRole('heading', { name: 'Payment complete' })).toBeVisible()
  await page.getByRole('button', { name: 'Refresh' }).tap()
  await expect(page.getByRole('button', { name: 'I’ve seen this' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Stop sharing' }).tap()
  await expect(page.getByText(/No invitations/)).toBeVisible()
  await browser.bringToFront()
  await browser.getByRole('link', { name: 'Open my bank' }).click()
  await browser.getByRole('button', { name: 'Pay S$18,400' }).press('Enter')
  await expect.poll(() => screen(browser)).toContain('Payment stopped. No money was sent.')
  await browser.keyboard.press('Tab')
  await browser.keyboard.press('Tab')
  await browser.keyboard.press('Enter')
  await expect.poll(() => screen(browser)).toContain('No alert sent')
  await senior.reload()
  await expect(senior.getByText(/No trusted contact/)).toBeVisible()
  expect(attempts).toEqual([])
})
