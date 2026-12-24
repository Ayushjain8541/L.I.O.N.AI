# Sensitive disclosures

Read the [extension guide](../CONTEXT.md), [protection rules](../../../docs/product/protection.md), [senior experience](../../../docs/product/experience.md) and [data boundary](../../../docs/adr/0001-local-memory.md).

## Scope and interfaces

- `observeDisclosure(form, submitter?)` in `observe.ts` recognises delivery activity from the form’s headings, labels and buttons. It returns only the site and destination origins, activity, categories of visible editable inputs and the leading concern. A postal address or a password alone is insufficient. Viewing ordinary delivery details and phone verification stays quiet. A bank account request gets a non-modal warning. A delivery request for a banking password, PIN or bank verification code also qualifies for a pause on imminent supported submission.
- [Delivery routines](../routines/CONTEXT.md) share `observeDisclosure` and `category(input)` to recognise a narrow, address-based activity when editing begins. `watchRoutines().onDisclosure` receives the guard’s outcomes for private history and withdraws any lower-priority question. Never consult familiarity before warning or preventing submission.
- The permission-gated monitor creates `protectDisclosures(onEvent?)` once, calls `check()` on grouped changes and `stop()` on revocation or invalidation. The optional local callback receives `DisclosureEvent` with a `request` and `outcome`: `requested`, `attempted`, `paused` or `unknown`. A repeated observation is suppressed while its facts remain unchanged. `paused` means Chrome’s native submit default was prevented. Neither that fact nor a dismissal establishes a verified non-disclosure. Keep this callback observational; do not delay the capture listener for memory, a model or a network lookup.
- `warning.ts` renders one closed-shadow dialog with extension-owned copy. Only a trusted acknowledgement and **Continue anyway** can call `requestSubmit` once for the held form and submitter. Escape, dismissal and revocation discard the attempt. **Leave page** replaces the document with `about:blank` locally. A changed destination or changed request invalidates the pause. Never use this reversible path to resume a cancelled payment.

## Limits and checks

The pause compares the resolved action again immediately before release, including relative paths affected by a document base or history change. Keep the effective URL inside that pause only. No path, query or private value belongs in a disclosure record.

This covers cancellable native HTTP(S) submissions in the permitted top document. Pages can read input as it is entered, send their own requests, or bypass `submit` via `form.submit()`. A `formdata` event without a corresponding release can justify uncertainty; it supplies no proof of delivery. Never read its payload. An immediate navigation can hide guidance.

From the repository root, run `pnpm --filter @lion/extension typecheck` and `pnpm --filter @lion/extension test tests/disclosure.spec.ts` after [Chrome setup](../../../README.md#run-the-chrome-extension). Each test uses an isolated installed extension and a loopback server on an ephemeral port. The server counts submission paths and discards request bodies. Check the Chrome accessibility tree, keyboard, both languages, 200% zoom, permission changes, duplicate events and actual request counts.
