# Companion

For recovery and language changes, read the [senior experience](../../docs/product/experience.md). For new routes, check [architecture](../../docs/product/architecture.md), the [data boundary](../../docs/adr/0001-local-memory.md) and [decision authority](../../docs/adr/0002-decision-authority.md). Next.js ships version-specific guides under `node_modules/next/dist/docs/app/`.

## Interfaces

- `pages/api/investigate.ts` mounts the [consented investigation service](../../packages/investigation/CONTEXT.md) on Node for the extension. It is disabled without explicit server configuration. Keep provider credentials and the private gateway token server-side. The route relies on the raw HTTP body and peer address.

- `/recovery` is public and accepts no incident data. The extension opens this path at `WXT_COMPANION_URL` (default `http://localhost:3000`). Keep the link free of query parameters. `/` redirects here until the companion home is added.
- `/circle` is the invited contact's inbox. `lib/circle.ts` provides the browser's authenticated Supabase client. `next.config.ts` prevents framing the consent screen. See [Trusted Circle](../../packages/circle/CONTEXT.md) for synthetic accounts, hosted email-code setup, reusable flows and `pnpm --filter @lion/extension test:circle`. Keep `/recovery` independent of account and sharing state.
- Add independent App Router pages beside `app/recovery`. Reuse `components/companion-header.tsx` with `en` or `zh-Hans`, and the wrapping, large-target shadcn/ui Button in `components/ui`. The lion in `public/lion.svg` mirrors the extension mark so each app builds independently.
- `app/recovery/recovery.tsx` keeps the choice and language in the open page only. A Chinese browser starts in Simplified Chinese after hydration. The language button keeps the current step. Keep both translations in `copy.ts`. With scripts disabled the server-rendered page offers bank and police routes in both languages.
- Never collect evidence, send the choice, dial automatically, or imply that a bank, police or family member has been contacted. Once loaded the guidance works without a connection; opening external sources requires connectivity. The suspicious-app path displays numbers for use on a different phone.

## Checking Singapore guidance

Before changing `checked` in `app/recovery/singapore.ts`, open **every** referenced official page. Verify the [domestic bank hotlines](https://www.scamshield.gov.sg/bank-s-anti-scam-hotline/) including their `tel:` targets, [ScamShield helpline](https://www.scamshield.gov.sg/check-for-scams/scamshield-helpline/), and [police reporting and emergency guidance](https://www.police.gov.sg/e-services/lodge-police-report). Check the actions and evidence advice against the other linked ScamShield pages. Review both translations and update the independent phone expectations and test clocks in `tests/`.

The review date records a manual check. Recheck before deploying and within 90 days. Outside the review window (Singapore time on the device), direct dialing gives way to the official directory or helpline page. Omit unconfirmed entries. Never substitute a number from a submitted message.

## Run and check

From the workspace root with Node 22.13+ and pnpm 10.34.10:

```sh
pnpm install --frozen-lockfile
pnpm --filter @lion/companion dev
```

Open `http://localhost:3000/recovery`. No environment keys, sign-in or other running package is required. To check a production build separately:

```sh
pnpm --filter @lion/companion exec playwright install chromium --no-shell
pnpm --filter @lion/companion typecheck
pnpm --filter @lion/companion build
pnpm --filter @lion/companion test
```

The test command builds and serves the app on loopback port `43103` (`COMPANION_TEST_PORT` overrides it). Keep `playwright-core`, the axe peer dependency, at the same version as `@playwright/test`. The journeys exercise mobile touch, keyboard and focus, large text, narrow layouts, an axe scan, bilingual fallback, offline choices and expiry. They inspect dial links and intercept police navigation. Never place real calls or file reports during tests.
