# Optional AI checks in the extension

See [service configuration and live checks](../../../packages/investigation/CONTEXT.md), [local memory](../../../docs/adr/0001-local-memory.md) and [decision authority](../../../docs/adr/0002-decision-authority.md).

## Consent

`AiSettings.tsx` in the extension popup alone changes `setAiConsent`. `hasAiConsent()` reads the Dexie preference in the extension origin. It starts off and is bound to the configured service origin. No endpoint, invalid origin, unavailable preference or different endpoint keeps AI off. Never take consent from a page, content script message or model. No provider key, saved text or case history belongs here.

For an HTTPS [hosted demo](../../../packages/investigation/CONTEXT.md#hosted-demo), consent instead uses a verified demo pass in `chrome.storage.session`, restricted to trusted extension contexts. **Settings → AI demo pass → Allow AI checks** validates it via `HEAD` without sending any facts. Only `POST` uses the limited quota. Turning checks off, reloading the extension or quitting Chrome clears this access. Never embed a pass in the build or enable content-script access to session storage.

## Investigation interface

Import `chooseCheck` from `investigation/client.ts` in an extension page or worker. Use it **once** per unresolved investigation after local screening. Pass a caller `AbortSignal` when the current action can change. The API allows one model call and one read or clarification. `null` means continue locally with the remaining uncertainty. Keep payment holds, deadline handling, sender validation and evidence checks in the caller. Invalidate on changed context and never replay a held or cancelled transaction.

- Ask: `Home.tsx` first calls `assessBenefit`. Only an insufficient request with a recognised category qualifies. The allowed pairs are CDC/mobile and GST/bank. Use the selected guidance without adding service or sign-in evidence. If the model abstains, the popup asks a single question. A **Yes** only identifies which guidance to show.
- Competing commitments: use `{ kind: 'competing-payments', invoice: 'handover' | 'delivery' | 'unclear', available: 'instalment' | 'order' | 'both' }`. These are **untrusted clues** from visible due terms and the kinds of linked documents available. Do not include a reference, recipient, amount, site, account, name, scenario or expected verdict. With no relevant records or no ambiguity, stay local. A validated `proposal` matching a completed comparison may set a tentative read preference for this review only. It expires with the comparison. The agent cannot confirm or change the saved payee.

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

The [private judge tab](../entrypoints/judge/CONTEXT.md) reads these counts. Each reset advances a local numeric generation and clears all counts in the same transaction. The client counts attempts as they start, uses `pending` until a response or failure and ignores late measurement writes from earlier generations. This counter has no role in choosing or evaluating a check. Never report pending or unavailable usage as a confirmed zero.

`getAiMeasurements()` reads one local aggregate row. `requests` counts attempted API requests, `modelCalls` counts provider attempts reported by the API, `failures` counts unavailable or invalid choices, and `elapsedMs` sums client round trips. `inputTokens`, `outputTokens` and `estimatedMicroUsd` sum validated usage only. Failures may leave usage unknown. `cdc-mobile`, `gst-payout`, `compare-instalment` and `compare-order` count completed reads, including checks returning insufficient evidence. `clarify` counts abstentions. Compare before/after totals or use `resetAiMeasurements()` between synthetic runs. Resetting measurements leaves consent unchanged. Keep measurements out of the senior interface.

For the judge page, import `getAiMeasurements` and `resetAiMeasurements` from
`investigation/client.ts` in the extension origin. Both are asynchronous.
The same row includes three local comparison counts at submission:
`sameRecipient` and `differentRecipient` for an exact final invoice linked to
a confirmed job, and `separateOrder` for an exact appliance invoice and seller.
These are completed checks, including on zero-call runs. Only the simulator
ledger establishes receipt and debit. Recording is best effort and asynchronous;
refresh after the interaction. End any open review before resetting. If an API
request failed, provider use and costs may be unknown even when the totals are zero.
The [payment guide](../payments/CONTEXT.md) describes the two-bill walkthrough.
