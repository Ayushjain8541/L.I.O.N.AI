# Optional AI checks in the extension

See [service configuration and live checks](../../../packages/investigation/CONTEXT.md), [local memory](../../../docs/adr/0001-local-memory.md) and [decision authority](../../../docs/adr/0002-decision-authority.md).

## Consent

`AiSettings.tsx` in the extension popup alone changes `setAiConsent`. `hasAiConsent()` reads the Dexie preference in the extension origin. It starts off and is bound to the configured service origin. No endpoint, invalid origin, unavailable preference or different endpoint keeps AI off. Never take consent from a page, content script message or model. No provider key, saved text or case history belongs here.

## Investigation interface

Import `chooseCheck` from `investigation/client.ts` in an extension page or worker. Use it **once** per unresolved investigation after local screening. Pass a caller `AbortSignal` when the current action can change. The API allows one model call and one read or clarification. `null` means continue locally with the remaining uncertainty. Keep payment holds, deadline handling, sender validation and evidence checks in the caller. Invalidate on changed context and never replay a held or cancelled transaction.

- Ask: `Home.tsx` first calls `assessBenefit`. Only an insufficient request with a recognised category qualifies. The allowed pairs are CDC/mobile and GST/bank. Use the selected guidance without adding service or sign-in evidence. If the model abstains, the popup asks a single question. A **Yes** only identifies which guidance to show.
- Competing commitments: use `{ kind: 'competing-payments', invoice: 'handover' | 'delivery' | 'unclear', available: 'instalment' | 'order' | 'both' }`. These are **untrusted clues** and the kinds of local records available. Do not include a reference, recipient, amount, site, account, name, scenario or expected verdict. With no relevant records or no ambiguity, stay local.

```ts
const choice = await chooseCheck({ kind: 'competing-payments', invoice, available }, signal);
if (!choice || choice.check === 'clarify') return askWhichPurchase();
const evidence = await choice.read(async (name) => {
  if (name === 'compare-instalment') return compareContractLocally();
  if (name === 'compare-order') return compareApplianceLocally();
  return null;
});
```

The callback is caller-owned and read-only. Recheck provenance, validity and relevance before using the result. `read` can run once and returns `null` on failure. Never treat a selected comparison as a finding. `choice.usage` describes a validated response. The client waits up to 13 seconds for HTTP and limits the reply to 512 bytes. Use a shorter signal for time-sensitive work and bound the local read independently.

## Judge measurements

`getAiMeasurements()` reads one local aggregate row. `requests` counts attempted API requests, `modelCalls` counts provider attempts reported by the API, `failures` counts unavailable or invalid choices, and `elapsedMs` sums client round trips. `inputTokens`, `outputTokens` and `estimatedMicroUsd` sum validated usage only. Failures may leave usage unknown. `cdc-mobile`, `gst-payout`, `compare-instalment` and `compare-order` count completed reads, including checks returning insufficient evidence. `clarify` counts abstentions. Compare before/after totals or use `resetAiMeasurements()` between synthetic runs. Resetting measurements leaves consent unchanged. Keep measurements out of the senior interface.
