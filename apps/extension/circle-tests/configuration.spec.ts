import { expect, test } from '../tests/chrome'
import { openCircle } from './flows'

test('hosted credentials without a companion origin cannot start pairing', async ({ installed }) => {
  await installed.route('https://**/*', route => route.abort())
  const tab = await openCircle(installed.pages()[0]!)
  await expect(tab.getByText(/isn’t configured/)).toBeVisible()
  await expect(tab.getByLabel('Your email')).toHaveCount(0)
  await expect(tab.getByRole('link', { name: 'I’ve been scammed' })).toBeVisible()
})
