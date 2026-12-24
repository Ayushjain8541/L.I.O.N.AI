import type { BrowserContext, Page } from '@playwright/test'
import { expect, test } from '../tests/chrome'
import { openCircle } from './flows'

// Capture the hosted SDK requests before any network access. Only the
// loopback fixture receives them. No emails leave this test.
async function interceptAuth(context: BrowserContext) {
  const paths: string[] = []
  await context.route('https://**/*', async route => {
    const target = new URL(route.request().url())
    if (target.origin !== 'https://lion-fixture.supabase.co') return route.abort()
    paths.push(target.pathname)
    const response = await route.fetch({
      url: `http://127.0.0.1:${process.env.CIRCLE_PORT ?? 44207}${target.pathname}${target.search}`,
      headers: { apikey: 'local-demo', authorization: route.request().headers().authorization ?? '' },
    })
    await route.fulfill({ response })
  })
  return paths
}

async function verify(page: Page, email: string) {
  await expect(page.getByText(/Local simulation/)).toHaveCount(0)
  await page.getByLabel('Your email').fill(email)
  await page.getByRole('button', { name: 'Send sign-in code' }).click()
  await page.getByLabel('Sign-in code').fill('12345678')
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page.getByRole('main').getByRole('alert')).toContainText(/code/)
  await page.getByLabel('Sign-in code').fill('00000000')
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
}

test('hosted configuration requires an email code on both surfaces before RLS access', async ({ installed, page }) => {
  const seniorCalls = await interceptAuth(installed)
  const contactCalls = await interceptAuth(page.context())
  const senior = await openCircle(installed.pages()[0]!)
  await verify(senior, 'senior@example.test')
  await expect(senior.getByText(/No trusted contact/)).toBeVisible()
  await page.goto('/circle')
  await verify(page, 'contact@example.test')
  await expect(page.getByText(/No invitations/)).toBeVisible()
  for (const calls of [seniorCalls, contactCalls]) {
    expect(calls).toContain('/auth/v1/otp')
    expect(calls).toContain('/auth/v1/verify')
    expect(calls).toContain('/rest/v1/circle_pairs')
  }
  const [logout] = await Promise.all([
    page.waitForResponse(response => new URL(response.url()).pathname === '/auth/v1/logout'),
    page.getByRole('button', { name: 'Sign out' }).click(),
  ])
  expect(logout.ok()).toBe(true)
  await expect(page.getByLabel('Your email')).toBeVisible()
})
