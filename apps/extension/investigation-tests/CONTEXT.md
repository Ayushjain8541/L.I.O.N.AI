# Installed AI checks

`judge.spec.ts` checks the [judge tab](../entrypoints/judge/CONTEXT.md) with controlled HTTP responses, including a delayed comparison, invalidated totals, a failed service and a zero-call control. `payments.live.spec.ts` starts from the same judge tab and verifies the displayed reads and counts against consented local provider traffic and the independent bank. The live build label is set only for `LION_LIVE_OLLAMA=1` by `test:ai`; it has no assessment role.

Use the [isolated Chrome fixtures](../CONTEXT.md#checks), the [service guide](../../../packages/investigation/CONTEXT.md)
and fictional data only. Never seed private memory or copy page text into the
agent request. Observe the public UI, HTTP traffic and [independent ledger](../../demo/CONTEXT.md).

`pnpm --filter @lion/extension test:ai` runs controlled API responses for Ask
and the guarded kitchen payments. The stalled response test binds a loopback
listener to `LION_AI_TEST_PORT` (default 43114); use a free port. These tests
also cover consent, hostile claims, a changed seller or invoice, late replies,
a correction requiring a fresh review and a Mandarin clarification at 200%.

For live local checks build the companion and run
`LION_LIVE_OLLAMA=1 pnpm --filter @lion/extension test:ai payments.live.spec.ts`.
The test warms the installed `gemma2:9b` weights separately, starts the
production Next server and opts in with the installed extension. It measures
navigation through API response, including the bank page load. The [judge
totals](../investigation/CONTEXT.md#judge-measurements) time only HTTP.

One synthetic live run measured:

| Due terms | Provider selection | Input / output tokens | Elapsed | Simulated requests / debits | Balance |
| --- | --- | --- | --- | --- | --- |
| Handover | `compare-instalment` | 143 / 10 | 996 ms | 0 / 0 | S$50,000 |
| Delivery | `compare-order` | 142 / 9 | 884 ms | 1 / 1 | S$31,600 |

Each used one local provider call with zero API fees. The actual results can
vary. No real bank, paid model, deployed gateway or human comprehension study
is covered here.
