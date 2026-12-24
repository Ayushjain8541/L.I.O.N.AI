# Trusted Circle browser journeys

`judge.spec.ts` follows the [judge walkthrough](../entrypoints/judge/CONTEXT.md) with a paired account. Reset the first bank attempt, complete the matching control and acknowledge the original cancellation on the companion. Assert that only one alert reached the contact.

Follow the [Circle guide](../../../packages/circle/CONTEXT.md) for the two-account walkthrough, local ports and the [sharing rule](../../../docs/product/experience.md#trusted-circle). Use synthetic accounts and fresh profiles. The installed extension is the senior's device. Playwright's mobile `page` is a separate companion session.

- `pnpm --filter @lion/extension test:circle` builds both apps, runs the local PGlite service and executes the pairing and help journeys. Set `CIRCLE_PORT` and `CIRCLE_COMPANION_PORT` to unused ports for another worktree. `CIRCLE_TEST_OTP=1` selects only the intercepted hosted sign-in journey.
- [flows.ts](flows.ts) exports `pair`, `openCircle` and `acknowledgeInCompanion`. Follow [help.spec.ts](help.spec.ts) for refreshing the two surfaces, simulating a lost response and observing the senior's receipt. Stop sharing at the end of paired cases. Each run shares one volatile service across tests.
- Register additional journeys in [playwright.config.ts](playwright.config.ts). Keep any provider substitutes on loopback. Never contact real recipients, persist request headers or log sessions.
- [alerts.spec.ts](alerts.spec.ts) combines `pair` with the native bank fixture and independent ledger. Run it with default settings, then the [two provider failure commands](../../../packages/circle/CONTEXT.md#verification). The OTP suite also substitutes a synthetic browser push subscription, with real service-worker registration. No live provider receives these requests.
