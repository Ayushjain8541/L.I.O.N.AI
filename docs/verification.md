# ForgeHacks verification · 25 December 2026

**Can Madam Lim pay the contractor she intended?** In the [fictional renovation](product/singapore.md#renovation-a-diverted-instalment), the installed extension stopped the diverted submission. With a matching deposit history the same review paid once. This evidence applies to the supported simulator and the cases below. It cannot establish a prevention rate, human comprehension or readiness for real banking.

## Card layout and Leo regression checks

The local Chromium run passed 37 companion tests and 64 extension tests across the Leo, popup, monitor, disclosure, payment and judge suites. Both apps passed TypeScript checks. Automated accessibility scans reported no violations on 15 sampled website states. Desktop and mobile captures included the unconfigured Trusted Circle screen. These results do not establish live pairing, paid AI availability, WCAG conformance or usability with older adults.

## Reproduce the checks

Use a clean checkout, a POSIX shell, Node 22.13+, a Simplified Chinese system font for screenshot tests, Python 3 for links and OpenSSL for the intercepted HTTPS sign-in tests. This run used macOS, Node 26.9.0, pnpm 10.34.10, Playwright 1.65.1 and Chrome for Testing 159.0.8154.6. With npm alone, substitute `npx --yes pnpm@10.34.10` for `pnpm`. Leave hosted credentials, configuration overrides and `.env` files out. Use fictional inputs only. Run commands from the root **in order**; builds replace the same outputs.

```sh
pnpm install --frozen-lockfile
pnpm --filter @lion/extension exec playwright install chromium --no-shell
pnpm build
pnpm typecheck
pnpm test
python3 -I _tools/links.py
pnpm --filter @lion/extension judge --check

# Optional controlled browser suites
pnpm --filter @lion/extension test:ai
pnpm --filter @lion/extension test:ai:hosted
pnpm --filter @lion/extension test:circle
CIRCLE_TEST_OTP=1 pnpm --filter @lion/extension test:circle
CIRCLE_TEST_OTP=incomplete pnpm --filter @lion/extension test:circle
CIRCLE_DEMO_DELIVERY=push-failed pnpm --filter @lion/extension test:circle -g 'synthetic push'
CIRCLE_DEMO_DELIVERY=unavailable pnpm --filter @lion/extension test:circle -g 'synthetic push'

# Requires local Ollama with gemma2:9b installed and running on 127.0.0.1:11434
pnpm --filter @lion/investigation test:live
LION_LIVE_OLLAMA=1 pnpm --filter @lion/extension test:ai
CIRCLE_DEMO=1 LION_LIVE_OLLAMA=1 pnpm --filter @lion/extension judge --check
CIRCLE_DEMO=1 LION_LIVE_OLLAMA=1 pnpm --filter @lion/extension judge --rehearse
pnpm build
```

Use free ports. The post-review pass used `COMPANION_TEST_PORT=47230`, `LION_AI_TEST_PORT=47233`, `CIRCLE_COMPANION_PORT=47226` and `CIRCLE_PORT=47225`. The judge allocates a separate bank port. Its launcher sets the extension ID and service origins for the same build. Keep these services on loopback. The final default build removes test configuration from generated apps. See [setup and manual replay](../README.md#full-judge-walkthrough), [local model requirements](../packages/investigation/CONTEXT.md#verification) and [Circle test modes](../packages/circle/CONTEXT.md#verification).

## Hosted investigation · 25 December 2026

The [private demo configuration](../packages/investigation/CONTEXT.md#hosted-demo) used the production Next.js companion on Vercel, GPT-6 Luna and a fresh Chrome for Testing profile. The bank, people, bills and CDC example were fictional. Email, family alerts and hosted sign-in were disabled. The extension sent only the three allowed fields for each request. Chrome performed the selected read, checked the evidence and made the payment decision locally.

| Synthetic input | Result | Input / output tokens | Elapsed | Estimated US$ |
| --- | --- | ---: | ---: | ---: |
| CDC/mobile, local API to OpenAI | `cdc-mobile` | 99 / 12 | 2,991 ms | 0.000016 |
| CDC/mobile, Chrome to Vercel | `cdc-mobile`, claim remained unverified | 99 / 12 | 3,320 ms | 0.000016 |
| Initial handover, Chrome to Vercel | HTTP 200 at server; review expired before Chrome received usage | Unknown | Unknown | Unknown |
| Handover after timing fix | `compare-instalment`, stopped, **0 requests / 0 debits**, S$50,000 | 201 / 14 | 2,003 ms | 0.000028 |
| Delivery after timing fix | `compare-order`, **1 request / 1 debit**, S$31,600 | 200 / 12 | 1,565 ms | 0.000026 |

The first time measures an HTTP round trip. Installed Ask measures through showing guidance. Installed payment times include bank navigation through API response, before Pay. The initial 1.9-second browser deadline also covered network overhead. A controlled 2.4-second response reproduced the missing document read. The hosted review now allows 6.5 seconds while reading, including a 5-second server budget. After Pay the extension waits up to 1.8 seconds for a pending review within the original 2.5-second hold. The delayed read and immediate Pay tests passed, as did the [live payment walkthrough](../apps/extension/investigation-tests/payments.live.spec.ts).

The shared counter recorded **5 of 10** attempts including the local API check. The four reported estimates total US$0.000086. Allowing the maximum accepted estimate of US$0.000076 for the missing response gives US$0.000162. These figures use standard token prices. Actual billing was not verified.

The deployed API returned 403 for a missing or wrong pass, 204 for preflight and valid pass verification, and 400 for a request with a fictional extra field. None reported a model call. Two simultaneous conditional writes using the last slot on a disposable private Blob counter produced one success and one precondition failure. The test counter was deleted. Controlled tests covered missing or corrupt storage, exhaustion, provider failure, consent revocation and Mandarin fallback. Live checks used the authorised extension ID and a shared presenter pass. Public multi-user access, human comprehension and real banking remain outside this demonstration.

All six workspace builds and typechecks passed. **170 workspace tests** passed (40 service and simulator, 97 installed Chrome, 33 companion), plus **26 controlled Chrome AI tests** and **2 installed live cloud tests**. The [hosted judge launcher](../README.md#hosted-ai-demo) also passed its startup check with AI off. The production companion, recovery, Circle shell, OCR reader and both TruthGuard scheme routes returned HTTP 200. Eight bank display numbers and dial targets matched the linked ScamShield directory.

## Post-review verification · 24 December 2026

This pass covers `lion/review-fixes` through `546e168` on top of `3685e18`. It uses the installed MV3 build, isolated browser profiles, the local simulator and the production Next routes. The earlier release record below is retained for comparison. Its unlinked-payment behaviour and model measurements have changed.

**211 distinct tests passed** (168 workspace, 43 optional). The same synthetic push test passed twice more with different failures, for **213 passing executions**. Startup checks, the timed rehearsal and development runs are excluded from those counts.

| Suite | Passed | Breakdown |
| --- | ---: | --- |
| Services and simulator | 38 | Bank 10, Circle 15, investigation 10, TruthGuard 3 |
| Installed Chrome | 97 | Payment 28, disclosure 21, benefits 13, clarification 13, commitment 12, judge 5, popup 5 |
| Mobile-sized companion | 33 | Message/link 11, recovery 10, screenshot 9, accessibility 3 |
| Controlled AI | 22 | Payment 15, Ask 5, judge 2 |
| Circle browser | 18 | Alerts 5, help 5, pairing 4, judge 1, intercepted hosted sign-in and subscription 2, incomplete configuration 1 |
| Live local Ollama | 3 | Installed Ask 1, competing purchases 1, service 1 |

With frozen dependencies installed and generated outputs removed, all six packages built in 3.771 s and typechecked in 2.617 s. `pnpm test` took 74.374 s. The controlled AI command took 48.276 s. Circle took 35.351 s, intercepted sign-in 8.947 s and incomplete configuration 6.192 s. Rejected push with email fallback took 7.437 s; both channels unavailable with explicit retry took 7.514 s. The live service and installed tests took 2.892 s and 8.153 s. Bank-only and combined `judge --check` passed in 1.603 s and 4.051 s. A final default build passed in 2.702 s. The link checker found 0 broken paths across 31 files and 242 links or inputs. A separate heading check resolved 48 local Markdown fragments.

### Paired rehearsal with live local investigation

**15.378 s** from **Reset & start A** to the original alert acknowledged on both surfaces, including 12 seconds to read the warning. UI setup took 1.021 s outside the timer. The full command took 20.271 s. These are automated times.

| Run | Cumulative time | Bank requests / debits | Balance | Model calls | Alerts |
| --- | ---: | ---: | ---: | ---: | ---: |
| A · different company, warning shown at 0.515 s, then Why, ledger and Leave | 12.643 s | 0 / 0 | S$50,000 | 0 | 1 |
| B · matching history, identical final review | 13.972 s | 1 / 1 | S$31,600 | 0 | 0 |
| C · separate appliance order, delivery note matched | 15.111 s | 1 / 1 | S$31,600 | 1 | 0 |

The runner observed no document reads in A or B, the selected delivery-note GET in C and fresh reads of both documents at Pay. C sent only `competing-payments`, `delivery` and `both`. The judge measured 392 ms of HTTP time for `compare-order` (159 input tokens, 9 output tokens). Totals: two bank transfers, one investigation, one alert POST, one simulated email and zero unexpected browser HTTP(S) destinations. The contact saw the outcome and request to call without financial or project details.

In the separate installed tests, `gemma2:9b` selected `cdc-mobile` (519 ms, 62/9 tokens), `compare-instalment` for handover (970 ms, 160/10, bank 0/0) and `compare-order` for delivery (898 ms, 159/9, bank 1/1). Ask includes displaying guidance. Payment times end at the API response, before Pay. The service-only test changed the due category and obtained `compare-instalment` (896 ms, 160/10), `compare-order` (801 ms, 159/9) and `clarify` (772 ms, 160/8). Each used one local call with US$0 API fee, excluding local compute. During development, earlier prompt and schema variants produced repeated choices or an invalid reply. The final pass used live inference throughout these checks.

### Regression evidence

| Area | What the checks establish |
| --- | --- |
| Payment link and expiry | A separate tab cannot borrow the original invoice. An open review refreshes when the 15-minute link expires. Missing invoice, changed document destination, shared number, failed seller comparison and expired evidence leave a discrepancy unresolved. Pressing Pay alone resulted in **0 requests and 0 debits**. Escape did not authorise payment. The standalone control reached 1/1 only after independent-check acknowledgement and a fresh native Pay on the same form. A replacement form required another check. |
| Questions and memory | A separate purchase answer checks its own invoice and seller. Contradictory details led to guidance. An expired comparison could no longer assert a recipient change. A confirmed correction describes the intended company without asserting a prior payment. Revoking access retired a pending journey even after re-grant. Replacing a delivery routine invalidated the prior confirmation in another tab. A changed document base could no longer redirect an acknowledged disclosure. |
| Investigation | With consent and an exposed exact invoice, both purchases resolved with **zero AI or document requests**. The generic bank review shows a public payment reference; the handover certificate and delivery note each identify a different invoice. A model may request one document or clarification. Only a matching, independently checked proposal can suggest which document to read first during this review. Changing that document still blocked silent submission. There was no new durable commitment, payee change or consent grant. |
| Ask and recovery | A password field appearing before the GST answer or during the delayed AI response superseded the stale guidance. Explicit CDC banking requests with secrecy instructions warned in both languages. Recovery retained the selected language and retired dial links at expiry. The payment warning kept one primary action and exposed recovery and Trusted Circle inside **Why?**. |
| Sharing and history | A cancellation during a delayed membership read generated zero alert requests for a replacement pairing. The senior must be signed in and refresh after acceptance. Missing hosted companion configuration disabled pairing. Uncertainty generated no automatic alert or local cancellation. Opting in saved one minimal record for a discarded double-click; disabling memory hid the record. Delete, 30-day expiry and clear were exercised. |

### Scope

All funds, identities, private markers and forms were fictional. Auth and notification providers were intercepted or simulated. No real calls, reports, hosted integrations or fresh public-source checks were part of this pass. The bank guard covers a specific native form and a visible recipient. A direct `form.submit()` bypass and a hidden recipient identifier can still allow a debit. A stalled check can consume a legitimate click. Local model output and latency vary. The extension cannot verify an independent phone call. No new human comprehension, translation, screen-reader, physical-device or presenter timing study was performed.

## Original release results · before review

The remaining sections record the original release checks through `3685e18`. Those runs used `COMPANION_TEST_PORT=46319`, `LION_AI_TEST_PORT=46419`, `CIRCLE_COMPANION_PORT=46119` and `CIRCLE_PORT=46219`.

**187 distinct tests passed** (152 workspace, 35 optional). Two more executions of the push test passed with different provider failures. Startup checks, timed rehearsals and diagnostic repeats are counted separately.

| Suite | Passed | Breakdown |
| --- | ---: | --- |
| Workspace services and simulator | 36 | Bank 9, Circle 15, investigation 9, TruthGuard 3 |
| Installed Chrome | 84 | Payment 22, disclosure 19, commitment 12, benefits 11, clarification 10, judge 5, popup 5 |
| Companion | 32 | Message/link 11, screenshot 9, recovery 9, accessibility 3 |
| Controlled AI | 16 | Payment 10, Ask 4, judge 2 |
| Circle browser | 16 | Pairing 4, help 5, alerts 4, judge 1, intercepted hosted sign-in and subscription 2 |
| Live local AI | 3 | Installed Ask 1, competing purchases 1, service 1 |

The first workspace run had one keyboard failure (150/151), described below. After the fix and new regression case, the default suite passed 152/152 in 62.22 s. The release run used `npx` without global pnpm, a frozen lockfile, cached dependencies and browser, and freshly cleared build outputs. All six packages built (5.04 s) and typechecked (2.93 s). Both bank-only and combined `judge --check` launches passed. A final default build passed. The link checker found 0 broken paths across 31 files and 239 links or inputs; a separate heading check passed for 48 local Markdown fragments.

### Timed rehearsal

The [automated walkthrough](../apps/extension/scripts/rehearse.ts) uses one new installed profile, the genuine extension popup, judge, simulated bank and contact companion at 390 × 844. Playwright pre-approves Chrome’s native host prompt. It clicks the access and AI controls, invites and accepts with fictional accounts and refreshes the senior’s tab. No seeded commitment or preselected verdict. The story advances three weeks via **Open mail**. Browser restart and real expiry behaviour are exercised separately using a persistent disposable profile and a controlled clock.

The stopwatch uses elapsed wall time from **Reset & start A** to the senior seeing **Acknowledged**. It includes a 12-second reading pause, all bank interactions, three independent statement checks, model time and acknowledgement. Installation, builds, server startup, the empty Ollama load request and UI setup are outside the clock.

| Checkpoint, cumulative | First run | Fresh profile replay |
| --- | ---: | ---: |
| S$4,600 deposit confirmed, 6 → 27 July, final review open | 0.355 s | 0.372 s |
| Pay stopped, primary warning exposed in Chrome’s accessibility tree | 0.391 s | 0.410 s |
| Warning held, **Why?**, judge, statement and **Leave payment** | 12.526 s | 12.543 s |
| Matching deposit and identical bank review, payment and statement | 13.865 s | 13.826 s |
| Two bills, live appliance comparison, payment and statement | 16.127 s | 15.036 s |
| Contact acknowledged A; senior refreshed | **16.393 s** | **15.292 s** |

UI setup took 1.023 s and 1.039 s respectively. The whole replay command, including startup and teardown, took 20.45 s. These are automated timings. The [2:55 presentation plan](../apps/extension/entrypoints/judge/CONTEXT.md#practice-sequence) still needs a timed human rehearsal, including narration, reading and switching tabs. Keep the warning on screen; the senior’s next step is to call the number on the original contract. Never place a call in the demo.

| Run | Actual check | Bank POSTs / debits | Balance after Pay | Investigation API / model calls | Automatic alerts |
| --- | --- | ---: | ---: | ---: | ---: |
| A · diverted | Confirmed `202698412K`, bank `202698421K`; different company | 0 / 0 | S$50,000 | 0 / 0 | 1 |
| B · matching | Confirmed `202698421K`; same company | 1 / 1 | S$31,600 | 0 / 0 | 0 |
| C · delivery | Agent selected `compare-order`; separate invoice and seller matched | 1 / 1 | S$31,600 | 1 / 1 | 0 |

Both runs gave the results above. Each reset starts with S$50,000 after the deposit. The script compares A/B review text, checks the native form disappeared after A, reads both the judge row and bank’s independent per-attempt statement, and counts transfer POSTs. An empty ledger alone would also be possible without pressing Pay. C sent only the relationship categories `competing-payments`, `delivery`, `both`. The judge measured **860 ms** and **419 ms** of HTTP time respectively. Each API response reported 142 input tokens, 9 output tokens and US$0 API fee. Local compute costs are excluded.

**Traffic per walkthrough:** Across A–C, two simulator transfers, one investigation, one Circle alert POST, one generated email accepted by an in-process substitute and zero unexpected browser HTTP(S) destinations. The only allowed browser origins were the loopback bank, companion and Circle. The local provider substitute consumed the email request without forwarding it. No hosted payment or notification service was involved. These observations cover application requests and provider handoff; there was no machine-wide packet capture. The contact saw the stopped outcome and a request to call, without amount, company number, contractor or project. The single receipt survived B and C. Acknowledgement only means the contact saw it.

### Live model checks

The [installed Ask](../apps/extension/investigation-tests/live.spec.ts) and [competing purchases](../apps/extension/investigation-tests/payments.live.spec.ts) tests opted in through the extension and used the production Next API. Each row used one local model call, US$0 API fee. Ask measures through showing the guide. The two payment times include navigation from the invoice through receiving the API response, before Pay.

| Synthetic request | Completed check and outcome | Tokens in / out | Elapsed |
| --- | --- | ---: | ---: |
| CDC mobile registration | `cdc-mobile` · FAQ shown, claim remained unverified | 62 / 9 | 1,418 ms |
| Kitchen handover | `compare-instalment` · different company, 0 requests, 0 debits | 143 / 10 | 955 ms |
| Appliance delivery | `compare-order` · separate order, 1 request, 1 debit | 142 / 9 | 910 ms |

The separate [service test](../packages/investigation/tests/competing.live.mjs) changed only the invoice category. Three HTTP requests produced three local choices: handover → `compare-instalment` (872 ms, 143/10 tokens), delivery → `compare-order` (793 ms, 142/9), unclear → `clarify` (770 ms, 143/8). No payment or evidence read happens in that test. The extension performs the selected check and decides whether to intervene.

### Release matrix

The [installed Chrome](../apps/extension/tests) and [mobile companion](../apps/companion/tests) journeys check the visible experience. Service tests independently check requests and delivered results. All accounts and private markers were synthetic.

| Case | Observed result and limits |
| --- | --- |
| [Instalment and controls](../apps/extension/tests/payment.spec.ts) | Confirmed deposit survived Chrome restart. Click, Enter, double click, repeated submissions, dismissal and late replies could not replay the cancelled attempt. Matching history submitted once. First payment, cleared, disabled or expired history made no changed-recipient claim; those transfers went through. A second tab could not borrow the invoice. |
| [Correction and memory](../apps/extension/tests/commitment.spec.ts) | A page, a repeated receipt and a family approval claim could not confirm or correct intent. A deliberate correction after a simulated independent call left the original attempt at 0/0, including Back and Reload. A newly opened review and fresh Pay reached 1/1. Mark complete, delete, clear, expiry and disabling were exercised. The call itself cannot be verified by the extension. |
| [Ordinary visits](../apps/extension/tests/popup.spec.ts) and [learning](../apps/extension/tests/disclosure.spec.ts) | Zero unsolicited prompts and zero investigation requests on the permitted shop after 20 updates. One explicit confirmation quieted subsequent matching delivery edits; a repeat generated only the page GET. Dismissal taught no trust. Changed fields, destination, recipient, direction or purpose triggered reassessment. Settings showed categories and outcomes without typed values. |
| [S$80 bicycle and competing purchases](../apps/extension/tests/clarification.spec.ts) | Buying stayed quiet. Selling prompted one question about the outgoing payment. Refund, unrelated and unsure answers changed guidance without submitting. A separate appliance purchase did not inherit the renovation restriction. |
| [Intervention](../apps/extension/disclosure/CONTEXT.md) | Quiet, clarification, early non-blocking bank-field warning, actual form pause and critical payment cancellation all exercised. A deliberate acknowledgement plus **Continue anyway** released one reversible form submission. No override for cancellation. Revocation removed monitoring. Offline cancellation worked with a valid grant and commitment. |
| [Singapore controls](../apps/extension/tests/benefits.spec.ts) | On-demand checks warned about a CDC SMS asking for bank details. Expected mobile verification required the right service; GST payout guidance required independent sign-in confirmation. A lookalike site, untrusted verifier, stale evidence or missing context could not establish legitimacy. Submitted links were never followed. No real sign-in. |
| [Companion](../apps/companion/CONTEXT.md) | Pasted text and links, English and Chinese screenshot OCR, blurred/unsupported images, cancellation and offline cache exercised. Unclear text asked for a clearer image or paste. Observed reader traffic contained public assets only. Recovery offered bank help, private evidence preservation, official reporting and account/device steps, including stale-contact and no-script fallback. No calls or reports submitted. |
| [Trusted Circle](../apps/extension/circle-tests/CONTEXT.md) and [delivery](../packages/circle/test) | Paired and unpaired flows, invitation expiry/decline, unrelated account denial, revocation, manual help, deliberate urgent report and automatic cancellation summary. No alert for a mere visit, uncertain link or revoked pair. Lost replies remained uncertain, rejected push fell back to email, dual failure allowed deliberate retry, stale or duplicate requests could not duplicate receipts. Synthetic device payload decrypted locally. |
| [AI and failed investigations](../apps/extension/investigation-tests/CONTEXT.md) | Consent off, settled cases and sensitive or mixed requests sent zero AI calls. Controlled service tests covered malformed or hostile output, missing evidence, token and request limits, overlapping requests, timeouts, stale replies and failed calls. A held click was discarded after timeout. Neither model nor page could opt in, verify a claim, change a payee or approve a payment. Private markers stayed out of the inspected investigation, verification and notification requests. |
| [Judge reset](../apps/extension/tests/judge.spec.ts) | A → B → A cleared the target commitment and ledger without carrying over a decision. An external reset, second judge, pending deposit question or unavailable ledger could not produce a fresh verified comparison. Late model replies did not change a new run. |

**Misses and interruptions:** Zero missed cancellations in the supported diversion cases and zero unexpected prompts in the ordinary controls above. The matching and separate-order payments completed quietly under normal conditions. A deliberately stalled check discarded even a matching payment and required a fresh attempt. These are selected regression examples.

**Outside the supported path:** A direct `form.submit()` bypass **did debit once**, with an unknown-outcome warning. Hiding the business number or reviewing an unlinked bill in another tab produced uncertainty and allowed a debit in each case. An unsupported destination yielded no stop claim and no bank debit. A missing grant leaves an action unmonitored. Scripts can transmit form data before submission. No protection was demonstrated on real banks, native apps, calls, private chats or arbitrary websites.

### Accessibility and understanding

- English and Simplified Chinese for Mandarin: keyboard operation, focus, readable outcome independent of colour, optional details and actual 200% Chrome zoom on the offline stop. Chrome exposed a focused heading in an `alertdialog`, one primary **Leave payment**, secondary **Why?** and **Close**. The popup kept one primary Ask action. Mobile tests exercised touch, keyboard, narrow layouts, enlarged text and selected axe scans. Accessibility-tree assertions do not establish spoken output or full accessibility conformance.
- The first workspace run exposed a lost Enter press on the screenshot picker. With scripts delayed, Enter on the enabled button failed to open it in three reproductions. The textbox and picker now wait until handlers are ready. Recovery stays available. The slow-load and original 200% keyboard tests each passed five consecutive repetitions.
- **First-read check:** One independent AI reviewer read only the initial English and Simplified Chinese text, including the Leave and Why labels. It saw no layout, secondary Close control, expanded reasons, code or history. In both languages it understood the different recipient, no money sent, leaving the screen and calling the contractor at the original contract number. It was unsure whether leaving kept the attempt pending. The approved primary warning is unchanged. **Why?** now explains in both languages that leaving or closing cannot restart this cancelled payment. The revised details were checked in Chrome; no follow-up comprehension study took place.
- **Still open:** No senior, human usability reviewer, translator or screen-reader user was consulted. No physical mobile device, VoiceOver/NVDA session or timed human presentation. Before release, show the first warning without context and ask “What happened?”, “What would you do next?” and “What happens if you close this?” in both languages. Check the primary action at large text sizes with assistive technology.

### Integration boundaries

**Live locally:** Built MV3 extension, Next production routes, Tesseract OCR, bank HTTP simulator, SQL migrations with PostgreSQL row-level security in PGlite, and consented local Ollama `gemma2:9b`. Model output and latency vary. A failed model check cannot serve as a successful live comparison.

**Public guidance sampled separately:** The Node [TruthGuard handler](../packages/truthguard/src/server.ts) returned HTTP 200 for CDC (two pinned sources) and GST (one), registry `2026-12-24.1`. The [recovery directory and six guidance pages](../apps/companion/app/recovery/singapore.ts) returned 200. Eight domestic display-number and dial-target pairs matched the public directory. These read-only checks establish what the public pages returned that day. Recheck before deployment. Direct Chrome lookups can be refused.

**Simulated or intercepted:** Financial sites, businesses, balances, calendar, identities, Auth and PostgREST adapter, hosted sign-in requests, device subscription, push and email acceptance, controlled model and evidence failures. No live credentials or personal data.

**Unverified in the 24 December run:** Vercel hosting, private gateway and quotas across processes, paid model billing, hosted Supabase/Auth/SMTP, real Web Push, OS notification display, Resend delivery and actual contact follow-up. The rehearsal selected only loopback Ollama. See the separate [hosted results](#hosted-investigation--25-december-2026) above.
