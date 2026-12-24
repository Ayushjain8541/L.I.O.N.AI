# Chrome extension

Read the [senior experience](../../docs/product/experience.md), [architecture](../../docs/product/architecture.md), [data boundary](../../docs/adr/0001-local-memory.md) and [decision authority](../../docs/adr/0002-decision-authority.md). Keep the popup quiet, bilingual and usable offline. A field is evidence of a request. It cannot establish a scam or certify safety.

## Interfaces

- `entrypoints/popup/App.tsx` switches between `Home.tsx` (status, Ask, recovery link) and `Settings.tsx` (language and site consent). `language.ts` keeps the language preference in extension-origin IndexedDB via Dexie. Content scripts run on the webpage origin; keep persistent preferences and memory in extension pages or the worker.
- `site.ts` distinguishes explicit host permission from temporary `activeTab` access. `check.ts` exports `ask(site)` and `visibleRequest()`. The latter also runs as a standalone Chrome injection: keep its implementation self-contained. Only a category leaves the isolated world; never read or log values.
- For CDC or GST checks, `Home.tsx` runs [TruthGuard](../../packages/truthguard/CONTEXT.md) on demand before the generic field check. `BenefitAnswer.tsx` handles the one-time sign-in question, SMS input and official evidence. Keep message text out of React state, storage and traffic.
- `entrypoints/background.ts` and `registration.ts` register `entrypoints/monitor.content.ts` at document start on explicitly granted hosts and detach it on revocation. The monitor keeps a transient field category, groups changes by animation frame and answers `lion:request`. Clean up listeners with the monitor on revocation. Keep new assessments in separate modules. Treat all page claims as untrusted.
- [Disclosure protection](disclosure/CONTEXT.md) handles unexpected banking requests on delivery forms. The worker answers the internal `lion:language` message with the saved preference. No page data is needed for this lookup.
- `wxt.config.ts` owns Manifest V3 capabilities. Avoid broad required host permissions. The popup’s **I’ve been scammed** link opens the companion only on request; configure its origin through `WXT_COMPANION_URL`.
- The daily alarm checks whether public guidance needs refreshing. Direct reads require two exact official hosts, excluded from monitoring. For a dedicated refresh service set `WXT_TRUTHGUARD_ORIGIN` at build time; see [refresh setup](../../packages/truthguard/CONTEXT.md#refresh-and-integration).

## Checks

See the [root setup and Chrome smoke test](../../README.md#run-the-chrome-extension). Run `pnpm --filter @lion/extension typecheck` and `pnpm --filter @lion/extension test`. For a focused run after building, use `pnpm --filter @lion/extension exec playwright test tests/popup.spec.ts`.

To try a fictional message, open **Ask L.I.O.N. → Check an SMS** on an ordinary page. Paste “To claim CDC Vouchers, enter your bank details.” Check the caution, official guide and “Why?”. Use `tests/benefits.spec.ts` for the controlled site and sign-in comparisons. Never sign in to real services for tests.

`tests/chrome.ts` provides a Playwright `test` fixture (`installed`), `openPopup(page)` for the real toolbar action and `grantSite(page)` for the English settings flow. Chrome’s extensions manager pre-approves the native permission dialog in the isolated profile. The extension must still request access. `launchExtension(profile)` supports restarting Chrome with the same disposable profile. Keep Playwright pinned: the harness uses Chrome for Testing’s DevTools extension commands and Playwright’s `PW_CHROMIUM_ATTACH_TO_OTHER` for popup targets. Use fictional inputs and assert visible outcomes and traffic.
