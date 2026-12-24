# Delivery routines and disclosure history

Read [protection](../../../docs/product/protection.md), [local memory](../../../docs/adr/0001-local-memory.md), [decision authority](../../../docs/adr/0002-decision-authority.md) and the [submit guard](../disclosure/CONTEXT.md).

## Behaviour and boundaries

- `watchRoutines()` in `monitor.ts` waits for a trusted input event in a delivery form on a granted site. Viewing an ordinary form stays quiet. A non-modal question leaves focus in the field. `question.ts` accepts only a trusted **Yes, remember** in a closed shadow tree after rechecking the form. Dismissal, repetition and page messages cannot confirm a routine.
- `scope.ts` supports direct, same-origin POSTs to a short list of public delivery routes. It recognises delivery wording, address and optional email or phone fields. A different route or set of categories requires a fresh comparison. Unrecognised fields, recipients, mixed purposes, money instructions and uncertain destinations get a reminder without a save option. The check covers the form, not surrounding claims or the server’s actual behaviour. Arbitrary paths, queries, page text and field values stay out of memory.
- `registerDeliveries()` in `worker.ts` checks the sender, host permission, message categories and scope. `memory.ts` compares the exact origin including port, activity, route identifier, categories, confirmation and delivery policy revision. Increment `policy` when eligibility changes. One confirmation per origin lasts 30 days; confirming a new scope replaces the previous one. No model, registry write or external request is involved. Familiarity has no path to change warnings or release a pause.
- `protectDisclosures` calls `onDisclosure` for observed events. Keep only sensitive requests and actual submission events. Each local record contains origin, categories, outcome and expiry. Coalesce identical records, keep at most 50 and expire after 30 days. A prevented native submission does not establish that the site received nothing. A bypass leaves the outcome unknown.
- Shared [memory controls](../memory.ts) govern reads and writes in extension-origin Dexie transactions. Expired records are removed on access. **Settings → Memory** lets the senior forget a routine, delete a record, clear everything or suspend persistent memory. An unexpired record can be restored by turning memory back on. Revoking site access detaches the monitor; deleting a record is separate.

## Local verification

Confirming or forgetting a routine invalidates open monitors for that exact origin after the write. The next edit must compare the newly saved scope.

After [Chrome setup](../../../README.md#run-the-chrome-extension), run `pnpm --filter @lion/extension test tests/disclosure.spec.ts` and `pnpm --filter @lion/extension typecheck`. The installed extension uses isolated profiles and a local simulated shop. Its server counts POSTs and discards bodies. The tests cover changed requests, quiet repeats, privacy controls, direct submission bypass, English and Simplified Chinese, keyboard use and zoom. No credentials or external service configuration are required.
