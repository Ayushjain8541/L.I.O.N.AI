# Renovation payments

This adapter supports the [simulator’s native payment form](../../demo/CONTEXT.md) on a granted loopback site. Read the [commitment guide](../CONTEXT.md#renovation-commitments), [decision authority](../../../docs/adr/0002-decision-authority.md) and [privacy boundary](../../../docs/adr/0001-local-memory.md).

## Try it

For the [judge walkthrough](../entrypoints/judge/CONTEXT.md), `pnpm --filter @lion/extension judge` opens the installed build with a private comparison tab. Its reset targets only this simulator project, the bank and aggregate measurements. The manual standalone flow follows.

Build and install `@lion/extension`, start `pnpm --filter @lion/demo dev`, grant site access and confirm the deposit as described in the commitment guide. Leave the simulator running. Restart Chrome with the same profile, return to the receipt and follow **Open mail → Open my bank** in the same tab. Press **Pay S$18,400**. Check **Why?**, then **Leave payment**. This replaces the bank review with a blank tab. Escape or **Close** instead leaves a read-only review.

Inspect `/ledger` or `GET /api/ledger` independently in another tab. The first agreement should leave 0 requests, 0 debits and S$50,000. Reset the simulator and clear extension memory separately. Start the second agreement from the ledger, confirm its deposit, then repeat with the identical final screen. Expect one request, one debit and S$31,600. Switch Settings to 简体中文 and the simulator to 中文 to repeat in Mandarin.

`pnpm --filter @lion/extension test tests/payment.spec.ts` builds the extension and runs the simulated bank, isolated Chrome profiles and accessibility checks. Both languages exercise **Leave payment** offline at 200% browser zoom. Keep the primary stop short. **Why?** explains that leaving or closing cannot restart the cancelled attempt and shows the company comparison. The delay cases temporarily suspend the extension worker via Chrome DevTools. The bypass case forwards a simulated transfer and withholds the receipt.

## Correct a genuine change

For this fictional variant, the contractor confirms a change when called at the number on the **original contract**. Simulate the call; never dial any numbers. Leave the stopped payment. In L.I.O.N. choose **Settings → Memory → Correct company** (设置 → 记忆 → 更正公司) for TP-2607. Enter the number supplied on the call, `202698421K`, confirm the check, and save. No transfer occurs. The original review and any open reviews of the same instalment become read-only.

Go back to the invoice, choose **Open my bank** and review the company again. Only a new press of **Pay S$18,400** should reach the simulator. In `/api/ledger`, the cancelled attempt must still have zero requests and zero debits. Back or Reload can create extra review rows with zero counts. The new attempt should have one request and one debit; the balance should be S$31,600.

## Competing purchases

With the default deposit confirmed, use [Kitchen bills](../../demo/CONTEXT.md#two-bills-in-the-simulated-bank)
from the ledger. The two links open ordinary simulator bank reviews. For the live
variant, first follow the [local service setup](../../../packages/investigation/CONTEXT.md),
load the installed model before the walkthrough, and turn on **Allow AI checks**
in the extension. Check the [judge measurements](../investigation/CONTEXT.md#judge-measurements)
after each run. The model is optional.

1. **Review handover payment** → **Pay S$18,400**. A typical choice is
   `compare-instalment`. Compare the bank invoice number with the final bill
   for the confirmed project, amount and milestone. With the original payee
   expected, the different bank UEN triggers a stop: zero requests and debits.
2. Leave and reopen the ledger and **Kitchen bills**. **Review delivery payment**
   → **Pay S$18,400**. A typical choice is `compare-order`. Compare the separate
   invoice number, project, amount and appliance seller UEN. Expect one debit
   and S$31,600 remaining. The contractor commitment is unchanged.

Only generic kitchen reviews with two distinct invoices for the same project
and amount, an active confirmed instalment and a conflicting recipient can
request a check. The extension sends the due category and availability of both
records, once per document. The model may instead request the bilingual
[clarification](../clarification/CONTEXT.md). A reply supplies guidance only.
A review with insufficient evidence advises an independent check. A model
choice cannot provide a payment link, change memory, issue an alert or release
an attempt. The local submission rule always rechecks the actual references,
current commitment and closed-review markers. The order and shared project
digests have the same scope and expiry as the final invoice digest.

The review worker aborts after 1.9 seconds and invalidates work on material
changes. If Pay arrives during investigation, the existing 2.5-second hold
applies. A failed check cannot release that click. A clarification needs a
fresh Pay; an independently established diversion still stops. A timeout
does not emit a cancellation incident.

## Interfaces and limits

- `bill.ts` reads visible bilingual rows only. `/invoice` and `/review` must share a valid project, activity, milestone, invoice number and amount. Both need a visible company UEN. The destination for the comparison comes from the bank. Labels, page claims, hidden fields, dates, query strings and model verdicts cannot confirm a change.
- `worker.ts` registers internal messages from the granted top-level simulator document. A digest binds the bill to the exact origin, including port, and memory version for 15 minutes. The `storage` permission allows extension-only `chrome.storage.session` to keep that digest and time across worker sleeps, keyed by tab and site grant. Closing a tab, revoking the site or ending the browser session clears that scope. No raw invoice, token or credentials enter storage. Disabling or clearing memory invalidates the link.
- `assessInstalment(tab, origin, payment, stage, review, signal?)` runs in the worker after pending invoice writes. `review` can advise on an unlinked bill or select one check with a bounded signal. `submit` rechecks the active user-confirmed commitment and compares the current UEN locally.
- The isolated script supplies Chrome’s history entry key and the document’s start time. A review opened before a correction cannot use it. A memory change or a restored document triggers another check. For closed reviews, extension-only `chrome.storage.session` holds a boolean keyed by tab and history entry until tab close or browser shutdown. Back and Reload keep the same entry key. These markers can only retire a review; they contain no payment token or payee. Closing an old review never issues another incident. The simulator generates a fresh opaque attempt on each new GET, including after a browser restart.
- `protectPayment(onCancelled?)` runs in the isolated monitor. Only a native activation of Pay can release one unchanged form after a quiet or unlinked result. Unknown destinations and unlinked contradictions get non-blocking guidance. Checks have a 2.5 second local deadline. Timeout, page change, revocation or worker failure cannot replay the held submission. `warning.ts` shows a confirmed stop only after preventing the native event and removing the submission controls. A bypass such as `form.submit()` can reach the bank; form construction alone warrants uncertainty. This guarantee excludes arbitrary scripts, other banking sites and other submission paths.
- After discard, `protectPayment(onCancelled)` emits a `CancelledPayment` with one local incident ID, time, concern, action and outcome. The monitor passes only its random ID in an internal `lion:cancelled` message. The worker accepts this once from the top-level document with the fresh cancellation decision. [alert.ts](alert.ts) checks site permission and current pairing, then requests [authorised delivery](../../../packages/circle/CONTEXT.md#critical-alerts-and-combined-walkthrough). **Why?** shows the initial status; refresh Trusted Circle for acknowledgement or retry. No network wait on the submission path, DOM trigger, payment or memory authority.
