import { defineConfig } from '@playwright/test'
import { createECDH } from 'node:crypto'

const port = Number(process.env.CIRCLE_PORT ?? 44207)
const companion = Number(process.env.CIRCLE_COMPANION_PORT ?? 44107)
const demo = `http://127.0.0.1:${port}`
const incomplete = process.env.CIRCLE_TEST_OTP === 'incomplete'
const verifyEmail = incomplete || process.env.CIRCLE_TEST_OTP === '1'
const baseURL = `${verifyEmail ? 'https' : 'http'}://127.0.0.1:${companion}`
const url = verifyEmail ? 'https://lion-fixture.supabase.co' : ''
const key = verifyEmail ? 'sb_publishable_fixture' : ''

export default defineConfig({
  testDir: '.',
  testMatch: incomplete ? 'configuration.spec.ts' : verifyEmail ? 'auth.spec.ts' : ['pairing.spec.ts', 'help.spec.ts', 'alerts.spec.ts', 'judge.spec.ts'],
  workers: 1,
  timeout: 30_000,
  reporter: 'list',
  use: { baseURL, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, channel: 'chromium',
    // Include service-worker script loads on the self-signed loopback origin.
    launchOptions: { args: verifyEmail ? ['--ignore-certificate-errors'] : [] },
  },
  webServer: [
    {
      command: 'pnpm build && pnpm --filter @lion/circle demo',
      cwd: '..',
      env: {
        CIRCLE_DEMO: '1', CIRCLE_PORT: String(port), CIRCLE_COMPANION_PORT: String(companion),
        WXT_CIRCLE_DEMO_URL: verifyEmail ? '' : demo, WXT_COMPANION_URL: incomplete ? '' : baseURL,
        WXT_SUPABASE_URL: url, WXT_SUPABASE_PUBLISHABLE_KEY: key,
      },
      port,
      timeout: 120_000,
    },
    {
      command: verifyEmail ? `pnpm build && node scripts/test-https.mjs ${companion}` :
        `pnpm build && pnpm start --hostname 127.0.0.1 --port ${companion}`,
      cwd: '../../companion',
      env: {
        NEXT_TELEMETRY_DISABLED: '1', NEXT_PUBLIC_CIRCLE_DEMO_URL: verifyEmail ? '' : demo,
        NEXT_PUBLIC_SUPABASE_URL: url, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: key,
        NEXT_PUBLIC_CIRCLE_VAPID_KEY: verifyEmail ? createECDH('prime256v1').generateKeys().toString('base64url') : '',
      },
      port: companion,
      timeout: 120_000,
    },
  ],
})
