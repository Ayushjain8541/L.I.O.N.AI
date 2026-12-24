# Payment clarification

Read [protection](../../../docs/product/protection.md), [decision authority](../../../docs/adr/0002-decision-authority.md)
and the [data boundary](../../../docs/adr/0001-local-memory.md). Use the
[practice transfers](../../demo/CONTEXT.md#practice-transfers) with a granted
loopback site. This adapter understands the visible English and Simplified
Chinese labels and short offers used there. It makes no external calls.

- `observe.ts` reduces a trusted same-tab bank link click to the item, amount
  and expected direction, or an appliance order’s amount, project and public
  seller UEN. Treat this as a hypothesis. Never forward raw text, recipient
  names, query strings or field values. Neither URL paths nor the clock select
  a verdict.
- `worker.ts` allows one handoff to the next monitored document in that tab
  and exact origin within a minute. Revocation deletes pending offers even
  when the tab is away. A lost worker, revoked grant, disabled
  memory or missing evidence leaves no basis for comparison. An appliance
  order competes only with an active, confirmed final instalment for the same
  project and amount with a different UEN.
- `watch.ts` matches the visible outgoing transfer. A purchase, explicit
  appliance purpose or missing link stays quiet. Changes to the transfer
  invalidate answers. Focus, visibility and Settings changes trigger local
  rechecks of permission, memory version and commitment revision. Every
  answer also rechecks them; corrections describe the company confirmed
  without claiming an earlier payment. The review
  expires after five minutes or at the commitment expiry, whichever comes first.
  The answer has no effect on future visits. No payment is held, submitted
  or cancelled here.

## Reusing the question for a bounded investigation (T17)

The [bank guard](../payments/protect.ts) reuses `clarify(language, 'renovation',
amountSgd, assess)` from `question.ts` when two purchases remain plausible
and the permitted check selects a clarification. Use **one** caller per review.
Keep the returned close function and call it on invalidation. Supply the saved
extension language and locally validated amount. The model cannot supply copy,
answers, consent or an action.

`assess` receives the trusted choice and returns a `Guidance` value or promise for the
same dialog. `linked` confirms only the senior’s intended purchase. Recheck
the current bill, commitment and payee locally. For `separate`, assess the
appliance independently. A contradictory seller or invoice needs guidance.
`unsure` leaves the link unresolved and offers help. `change` withdraws the
previous choice and returns to `ask`; `dismissed` supplies no confirmation.
`refund` applies to the bicycle only. The close control dismisses advice.
Keep supported submission handling separate: an answer alone cannot
authorise, cancel or replay a payment. Discard late results when evidence or
an answer changes.

Run `pnpm --filter @lion/extension test tests/clarification.spec.ts` from the
workspace root. The tests drive the installed MV3 extension and real simulator,
including Chrome’s accessibility tree, keyboard, browser zoom and HTTP traffic.
