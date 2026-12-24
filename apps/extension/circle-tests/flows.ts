import type { Locator, Page } from '@playwright/test'
import { expect, openPopup } from '../tests/chrome.ts'

export async function openLink(popup: Page, name: string) {
  const [tab] = await Promise.all([
    popup.context().waitForEvent('page', { timeout: 5000 }),
    popup.getByRole('link', { name }).click().catch(error => {
      // Chrome can dismiss the toolbar popup before the click resolves.
      if (!popup.isClosed()) throw error
    }),
  ])
  return tab
}

export async function openCircle(browser: Page) {
  const popup = await openPopup(browser)
  await popup.getByRole('button', { name: 'Settings' }).click()
  return openLink(popup, 'Trusted Circle')
}

/** Pair through both installed surfaces in the English synthetic demo. */
export async function pair(browser: Page, contact: Page) {
  const senior = await openCircle(browser)
  await contact.goto('/circle')
  await pairTabs(senior, contact)
  return senior
}

export async function pairTabs(senior: Page, contact: Page) {
  await senior.bringToFront()
  await expect(senior.getByText(/Local simulation/)).toBeVisible()
  await senior.getByRole('button', { name: /senior@example.test/ }).click()
  await expect(senior.getByText(/automatic alerts for critical incidents/i)).toBeVisible()
  await expect(senior.getByText(/approve payments/)).toBeVisible()
  await expect(senior.getByLabel('Contact’s email')).toHaveValue('contact@example.test')
  await senior.getByRole('button', { name: 'Agree and invite' }).click()
  await expect(senior.getByText(/Waiting for/)).toBeVisible()
  await expect(senior.getByText(/\/circle$/)).toBeVisible()
  await contact.bringToFront()
  await contact.getByRole('button', { name: /contact@example.test/ }).click()
  await expect(contact.getByText(/automatic alerts for critical incidents/i)).toBeVisible()
  await expect(contact.getByText(/approve payments/)).toBeVisible()
  await expect(contact.getByText(/senior@example.test/)).toBeVisible()
  await contact.getByRole('button', { name: 'Agree and accept' }).click()
  await expect(contact.getByText(/Sharing is on/)).toBeVisible()
  await senior.bringToFront()
  await senior.getByRole('button', { name: 'Refresh' }).click()
  await expect(senior.getByText(/Sharing is on/)).toBeVisible()
}

/** Pass the contact page, or scope to one request when several are visible. */
export async function acknowledgeInCompanion(inbox: Page | Locator) {
  await inbox.getByRole('button', { name: 'I’ve seen this' }).tap()
  await expect(inbox.getByText('Acknowledged', { exact: true })).toBeVisible()
}
