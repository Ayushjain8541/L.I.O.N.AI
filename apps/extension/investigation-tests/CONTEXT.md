# Installed AI checks

`judge.spec.ts` checks the [judge tab](../entrypoints/judge/CONTEXT.md) with controlled HTTP responses, including a delayed comparison, invalidated totals, a failed service and a zero-call control. `payments.live.spec.ts` starts from the same judge tab and verifies the displayed reads and counts against consented provider traffic and the independent bank. The configured provider label has no assessment role.

Use the [isolated Chrome fixtures](../CONTEXT.md#checks), the [service guide](../../../packages/investigation/CONTEXT.md)
and fictional data only. Never seed private memory or copy page text into the
agent request. Observe the public UI, HTTP traffic and [independent ledger](../../demo/CONTEXT.md).

`pnpm --filter @lion/extension test:ai` runs controlled API responses for Ask
and the guarded kitchen payments. The stalled response test binds a loopback
listener to `LION_AI_TEST_PORT` (default 43114); use a free port. These tests
also cover consent, hostile claims, a changed seller or invoice, late replies,
a correction requiring a fresh review and a Mandarin clarification at 200%.
The exact-invoice control exposes an invoice directly on a generic review
and rejects any model or document request. In the ambiguous case inspect
the selected GET for the handover certificate or delivery note. A proposed
purchase cannot pre-authorise Pay when the supporting document changes.
`companion.ts` starts and stops the production API for local live suites.

`pnpm --filter @lion/extension test:ai:hosted` checks pass verification, the category-only request, revocation, Mandarin quota fallback and slow reviews with an intercepted HTTPS service. All test builds replace the unpacked output. Rebuild for the intended deployment afterwards.

For explicitly authorised paid checks, first build the extension with `WXT_AI_ORIGIN` set to the [hosted demo](../../../packages/investigation/CONTEXT.md#hosted-demo). Keep that same variable set for the test and supply `LION_AI_PASS_FILE` pointing to an owner-only file outside the checkout containing the demo pass alone. Run `LION_HOSTED_TEST=live pnpm --filter @lion/extension exec playwright test -c investigation-tests/playwright.config.ts`. This uses a disposable browser, no Ollama and up to three model attempts. Leave tracing, video, screenshots and debug logging off.

For live local checks build the companion and run
`LION_LIVE_OLLAMA=1 pnpm --filter @lion/extension test:ai payments.live.spec.ts`.
The test warms the installed `gemma2:9b` weights separately, starts the
production Next server and opts in with the installed extension. It measures
navigation through API response, including the bank page load. The [judge
totals](../investigation/CONTEXT.md#judge-measurements) time only HTTP.

The live payment test also checks both document reads at Pay against the
bank ledger. See [verification](../../../docs/verification.md) for measured
token counts, timings and simulation limits. All bank activity is fictional.
Only the explicitly enabled hosted live tests use a paid model.
