import type { Page } from '@playwright/test'
import { expect, openPopup, test } from '../tests/chrome'
import { openCircle, openLink, pair } from './flows'

async function openRecovery(page: Page, baseURL: string) {
  const popup = await openPopup(page)
  const guide = await openLink(popup, 'I’ve been scammed')
  await expect(guide).toHaveURL(`${baseURL}/recovery#en`)
  await expect(guide.getByRole('heading', { name: 'What happened?' })).toBeVisible()
  await guide.close()
}

test('a senior invites from settings, a contact accepts on mobile and the senior stops sharing', async ({ installed, page, baseURL }) => {
  const browser = installed.pages()[0]!
  await browser.route('https://shop.test/**', route => route.fulfill({ body: 'Shop' }))
  await browser.goto('https://shop.test/?secret=private-fixture')
  const traffic: string[] = []
  installed.on('request', request => {
    if (request.url().startsWith('http:')) traffic.push(request.url(), request.postData() ?? '', request.headers().referer ?? '')
  })
  await openRecovery(browser, baseURL!)
  const senior = await pair(browser, page)
  await openRecovery(browser, baseURL!)
  await senior.getByRole('button', { name: 'Stop sharing' }).click()
  await expect(senior.getByText(/No trusted contact/)).toBeVisible()
  await page.reload()
  await expect(page.getByText(/No invitations/)).toBeVisible()
  expect(traffic.join('')).not.toMatch(/shop\.test|private-fixture/)
})

test('Mandarin: the wrong account sees nothing; the invited account can decline', async ({ installed, page }) => {
  const popup = await openPopup(installed.pages()[0]!)
  await popup.getByRole('button', { name: 'Settings' }).click()
  await popup.getByRole('combobox').selectOption('zh-Hans')
  const senior = await openLink(popup, '信任圈')
  await expect(senior.getByRole('link', { name: '我被骗了' })).toHaveAttribute('href', /recovery#zh-Hans$/)
  await senior.getByRole('button', { name: /senior@example.test/ }).press('Enter')
  await expect(senior.getByText(/自动提醒/)).toBeVisible()
  await expect(senior.getByLabel('联系人的电邮')).toHaveValue('contact@example.test')
  await senior.getByRole('button', { name: '同意并邀请' }).press('Enter')
  await expect(senior.getByText(/等待对方/)).toBeVisible()
  await page.goto('/circle')
  await page.getByRole('button', { name: '中文' }).click()
  await expect(page.getByRole('link', { name: '我被骗了' })).toHaveAttribute('href', '/recovery#zh-Hans')
  await page.getByText('其他模拟账号').click()
  await page.getByRole('button', { name: /other@example.test/ }).click()
  await expect(page.getByText(/没有邀请/)).toBeVisible()
  await expect(page.getByText(/senior@example.test/)).toHaveCount(0)
  const secondTab = await page.context().newPage()
  await secondTab.goto('/circle')
  await expect(secondTab.getByText('other@example.test')).toBeVisible()
  await page.getByRole('button', { name: '退出登录' }).click()
  await expect(secondTab.getByRole('button', { name: /Use contact@example.test/ })).toBeVisible()
  await secondTab.close()
  await page.getByRole('button', { name: /contact@example.test/ }).click()
  await page.evaluate(() => { document.documentElement.style.fontSize = '200%' })
  await expect(page.getByText(/自动提醒/)).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.getByRole('button', { name: '拒绝邀请' }).click()
  await expect(page.getByText(/没有邀请/)).toBeVisible()
  await senior.getByRole('button', { name: '刷新' }).click()
  await expect(senior.getByText(/尚未设置/)).toBeVisible()
})

test('a pairing outage leaves local checks and the public recovery guide available', async ({ installed, baseURL }) => {
  const browser = installed.pages()[0]!
  await browser.route('https://shop.test/**', route => route.fulfill({
    contentType: 'text/html', body: '<label>Email<input type="email"></label>',
  }))
  await browser.goto('https://shop.test/')
  const senior = await openCircle(browser)
  await senior.route('**/auth/v1/**', route => route.fulfill({ status: 403, json: { message: 'Unavailable' } }))
  await senior.getByRole('button', { name: /senior@example.test/ }).click()
  await expect(senior.getByRole('alert')).toContainText(/Local checks/)
  await expect(senior.getByText(/Sharing is on/)).toHaveCount(0)
  await openRecovery(browser, baseURL!)
  const popup = await openPopup(browser)
  await popup.getByRole('button', { name: 'Ask L.I.O.N.' }).click()
  await expect(popup.getByRole('alert')).toContainText('email address')
})

test('another page cannot embed the contact consent controls', async ({ page }) => {
  await page.goto('/recovery')
  const frame = await page.evaluate(async () => {
    const embedded = document.createElement('iframe')
    embedded.src = '/circle'
    document.body.append(embedded)
    await new Promise(resolve => { embedded.onload = resolve })
    return embedded.contentDocument?.querySelector('h1')?.textContent ?? null
  })
  expect(frame).toBeNull()
})
