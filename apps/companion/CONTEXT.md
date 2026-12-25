# Companion

For recovery and language changes, read the [senior experience](../../docs/product/experience.md). For new routes, check [architecture](../../docs/product/architecture.md), the [data boundary](../../docs/adr/0001-local-memory.md) and [decision authority](../../docs/adr/0002-decision-authority.md). Next.js ships version-specific guides under `node_modules/next/dist/docs/app/`.

## Interfaces

- `pages/api/investigate.ts` mounts the [consented investigation service](../../packages/investigation/CONTEXT.md) on Node for the extension. It is disabled without explicit server configuration. Keep the provider key, gateway secret and private quota store credential server-side. The route relies on the raw HTTP body and peer address. The [hosted demo](../../packages/investigation/CONTEXT.md#hosted-demo) verifies the extension's limited pass using `HEAD` and reserves an attempt only for a valid `POST`.
- `/` checks a deliberately submitted message, link or screenshot. It needs no account, extension, contact, cloud model or clipboard permission.
- `/recovery` is public and accepts no incident data. The extension opens this path at `WXT_COMPANION_URL` (default `http://localhost:3000`). Keep the link free of query parameters. From the checker, extension and Circle, `#en` or `#zh-Hans` takes precedence over the browser language. `Contacts` rechecks the 90-day review window at expiry, on resume and before dialing.
- `/circle` is the invited contact's inbox. `lib/circle.ts` provides the browser's authenticated Supabase client. `next.config.ts` prevents framing the consent screen. See [Trusted Circle](../../packages/circle/CONTEXT.md) for synthetic accounts, hosted email-code setup, reusable flows and `pnpm --filter @lion/extension test:circle`. Keep `/recovery` independent of account and sharing state.
- The optional **Open Trusted Circle** link under recovery's trusted help passes only a local language fragment. A paired senior can explicitly send an urgent report from `/circle`. The contact can opt in to the `/circle`-scoped `public/circle-alerts.js` worker. Opening a notification never acknowledges it. `/api/circle-alert` mounts the Node [delivery service](../../packages/circle/CONTEXT.md#hosted-configuration). Synthetic sessions and providers run in the separate loopback demo.
- Add independent App Router pages beside `app/recovery`. Reuse `components/companion-header.tsx` with `en` or `zh-Hans`, and the wrapping, large-target shadcn/ui Button in `components/ui`. The lion in `public/lion.svg` mirrors the extension mark so each app builds independently.
- `app/recovery/recovery.tsx` keeps the choice and language in the open page only. A Chinese browser starts in Simplified Chinese after hydration. The language button keeps the current step. Keep both translations in `copy.ts`. With scripts disabled the server-rendered page offers bank and police routes in both languages.
- Never collect evidence, send the choice, dial automatically, or imply that a bank, police or family member has been contacted. Once loaded the guidance works without a connection; opening external sources requires connectivity. The suspicious-app path displays numbers for use on a different phone.

## Guided checks and presentation

The home cards open message, link and photo workflows within `Checker`. Quick check uses the same submission rules. Back preserves an unfinished draft. Keep the original out of the URL, logs, durable storage and results. `guide.ts` contains bilingual workflow labels. `copy.ts` contains shared errors and advice. The [shared presentation files](../../packages/leo/CONTEXT.md) supply the mascot and theme.

Results show the recognised category, risk, advice and optional evidence. Keep a bare link unverified. A failed public guidance refresh respects the registry’s 15-minute retry interval. Browser speech is opt-in and reads advice, never raw input. The checking flow does not alert Trusted Circle.

## Private mobile checks

- `app/check/checker.tsx` owns the language, entry view and explicit `check(text)` action. Keep pasted text in the unnamed, uncontrolled input. Clear it on submission, clearing or leaving. The screenshot workflow accepts file selection, image paste and drop. Preview the local object URL and allow removal or replacement before the user explicitly starts OCR. Both paths use `messageStatus` and accept up to 8,000 characters, matching [TruthGuard](../../packages/truthguard/CONTEXT.md).
- On a slow first load the server-rendered textbox and screenshot button stay disabled until their handlers are ready. Keep the recovery link available throughout. [Screenshot journeys](tests/screenshot.spec.ts) hold back scripts to verify this, then activate the picker by keyboard.
- `app/check/submission.ts` strips embedded links before extracting a claim. A link alone can suggest a scheme from the host or path only. No submission establishes a service origin or sign-in. Never render, prefetch or log a pasted destination. `check-result.tsx` keeps only categories and public guidance. For a request for banking details, show the precaution without assuming which app delivered it; keep the official SMS scope in **Why this result?**. Unknown messages lead to the independent ScamShield helpline page.
- `app/api/truthguard/route.ts` exposes the shared public GET handler. On expiry the client requests only `/api/truthguard?scheme=cdc` or `?scheme=gst`, without credentials or referrer. The server checks pinned statements and links. Rate-limit this endpoint at deployment; allow outbound HTTPS to `vouchers.cdc.gov.sg` and `www.govbenefits.gov.sg`. After loading, checks work offline; expired evidence stays uncertain on failure. Opening official links or a new page requires connectivity.

### On-device screenshot reader

- `app/check/screenshot.ts` starts a dedicated `public/ocr/reader.js` worker only after **Check this image**. The worker reads English and Simplified Chinese together, independent of the chosen interface language. Accept PNG, JPEG or WebP up to 12 MB; bound the canvas to 8 megapixels and 8,192 pixels per side. Terminate on completion, error, cancellation, leaving or a 30-second timeout. Keep pixels and text out of persistent storage, logs and requests. Never display or follow a recognised link.
- Tesseract confidence is a heuristic. A mean below 85, any word below 60, indistinct stroke edges or fewer than four letters prompts a clearer image or paste. Text can still be missed, especially around small icons, unusual fonts or mixed layouts. The checker receives only a successful reading and immediately reduces it to categories.
- Use the package `dev` and `build` scripts. `scripts/ocr.mjs` copies the pinned engine, compact language data and Apache license under `public/ocr/vendor/`. Deploy these files with `public/ocr/NOTICE.txt`. Serve `.wasm` as WebAssembly and `.gz` as gzip files without extra content decoding. Keep `/ocr/` on the app origin. The initial check downloads about 7.6 MB of public assets on demand. Only those assets are eligible for the reader’s one-day HTTP cache. After loading the page, a repeat scan can work offline while the files are cached. If unavailable, the user can paste instead.

## Checking Singapore guidance

Before changing `checked` in `app/recovery/singapore.ts`, open **every** referenced official page. Verify the [domestic bank hotlines](https://www.scamshield.gov.sg/bank-s-anti-scam-hotline/) including their `tel:` targets, [ScamShield helpline](https://www.scamshield.gov.sg/check-for-scams/scamshield-helpline/), and [police reporting and emergency guidance](https://www.police.gov.sg/e-services/lodge-police-report). Check the actions and evidence advice against the other linked ScamShield pages. Review both translations and update the independent phone expectations and test clocks in `tests/`.

The review date records a manual check. Recheck before deploying and within 90 days. Outside the review window (Singapore time on the device), direct dialing gives way to the official directory or helpline page. Omit unconfirmed entries. Never substitute a number from a submitted message.

## Run and check

From the workspace root with Node 22.13+ and pnpm 10.34.10:

```sh
pnpm install --frozen-lockfile
pnpm --filter @lion/companion dev
```

Open `http://localhost:3000/` or `http://localhost:3000/recovery`. No environment keys, sign-in or other running package is required for these pages. To check a production build separately:

```sh
pnpm --filter @lion/companion exec playwright install chromium --no-shell
pnpm --filter @lion/companion typecheck
pnpm --filter @lion/companion build
pnpm --filter @lion/companion test
```

The test command builds and serves the app on loopback port `43103` (`COMPANION_TEST_PORT` overrides it). Keep `playwright-core`, the axe peer dependency, at the same version as `@playwright/test`. The journeys exercise mobile touch, keyboard and focus, large text, narrow layouts, an axe scan, bilingual fallback, offline choices and expiry. They inspect dial links and intercept police navigation. Never place real calls or file reports during tests.

Use `pnpm --filter @lion/companion test tests/check.spec.ts` for the checker and its traffic. With the dev server running, `curl 'http://localhost:3000/api/truthguard?scheme=cdc'` and the same command for `gst` exercise live public sources. Expect the CDC advisory and FAQ, and the GST Voucher guide, respectively. Treat a missing confirmation as unavailable evidence.

Run `pnpm --filter @lion/companion test tests/screenshot.spec.ts` with a Simplified Chinese system font installed. Chromium captures fictional messages as screenshots and checks actual recognition, clarification, cancellation, accessibility, offline behaviour and network traffic. For a manual check, take a screenshot of “To claim your CDC Vouchers, send your bank details.” Select **Check a screenshot** on `/` and compare with pasting that text.
