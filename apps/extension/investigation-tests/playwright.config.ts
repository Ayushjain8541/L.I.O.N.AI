import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: '.',
  testMatch: process.env.LION_HOSTED_TEST === 'mock' ? ['hosted.spec.ts']
    : process.env.LION_HOSTED_TEST === 'live' || process.env.LION_LIVE_OLLAMA === '1'
      ? ['live.spec.ts', 'payments.live.spec.ts']
    : ['ask.spec.ts', 'payments.spec.ts', 'judge.spec.ts'],
  timeout: 30_000,
  workers: 1,
  reporter: 'list',
});
