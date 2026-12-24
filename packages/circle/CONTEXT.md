# Trusted Circle

Read the [sharing rule](../../docs/product/experience.md#trusted-circle), [data boundary](../../docs/adr/0001-local-memory.md) and [decision authority](../../docs/adr/0002-decision-authority.md). Pairing is optional. Only the senior and the invited account together can enable sharing. Local checks and `/recovery` require no account or Circle connection.

## Local walkthrough

Use Node 22.13+ and `pnpm install --frozen-lockfile` at the root. Leave hosted Supabase variables unset. From the root, run the following in separate terminals. Use `127.0.0.1` exactly.

```sh
CIRCLE_DEMO=1 pnpm --filter @lion/circle demo
```

```sh
NEXT_PUBLIC_CIRCLE_DEMO_URL=http://127.0.0.1:43207 pnpm --filter @lion/companion dev --hostname 127.0.0.1 --port 43107
```

```sh
WXT_CIRCLE_DEMO_URL=http://127.0.0.1:43207 WXT_COMPANION_URL=http://127.0.0.1:43107 pnpm --filter @lion/extension build
```

1. [Load the extension](../../README.md#run-the-chrome-extension) in a fresh profile. Open **Settings → Trusted Circle**. Choose **Use senior@example.test** and **Agree and invite**. The invitation names `contact@example.test`. Until they agree there is no sharing.
2. Open `http://127.0.0.1:43107/circle` in a separate browser profile or a mobile viewport on this computer. Choose **Use contact@example.test**. Check the inviting address, read the terms and accept or decline. **Other demo accounts** includes `other@example.test` to check isolation and `senior@example.test` for a signed-in senior on the companion.
3. In the senior's tab choose **Refresh → Ask for a call**. A senior signed in on the companion can also ask from `/circle`. The fixed message asks for help with something online. It reveals no site, form data, claimed organisation or transaction details. **Sent** means the request reached the paired inbox. If delivery is uncertain, call directly or choose **Retry request**.
4. In the contact's `/circle` choose **Refresh**. Read the request and Singapore time. **I’ve seen this** confirms receipt only. In the senior's tab choose **Refresh** to see **Acknowledged**. For Mandarin, use **请对方来电 → 刷新 → 我已看到 → 刷新**. Each device can use its own language.
5. **Send a new request** replaces the previous manual request; **Retry request** keeps the original. The senior can cancel a pending invitation. Either participant can **Stop sharing**. Revocation removes the server receipt and blocks stale actions immediately. Already displayed information can remain visible until refresh. Signing out only ends the local session. To replay, stop sharing or decline, then invite again. For a clean reset restart the demo service and use fresh profiles (or sign out of the old sessions).

**Simulation:** `demo/main.ts` only starts with `CIRCLE_DEMO=1`. It binds to IPv4 loopback and accepts the configured companion origin, Chrome extensions and local API clients. Override `CIRCLE_PORT` and `CIRCLE_COMPANION_PORT` together with the app URLs to change ports. Use disposable profiles and fictional accounts only. Anyone on this computer with access to these ports can use the synthetic identities. Auth and the HTTP adapter simulate a narrow subset of Supabase. Random in-memory sessions expire in an hour. PGlite runs the [same SQL migrations](../../supabase/CONTEXT.md) with real PostgreSQL RLS for participants and a separate delivery role. Push and email requests terminate in local response handlers. No real subscription, email, Docker or hosted key is needed.

## Critical alerts and combined walkthrough

For one paired session with installed Chrome, the judge, the bank and live local Ollama, use the [combined launcher](../../README.md#full-judge-walkthrough). Its [automated rehearsal](../../apps/extension/entrypoints/judge/CONTEXT.md#automated-rehearsal) skips simulated push, counts the local email handoff and verifies the original alert after both bank resets. The steps below also work with independently started services.

1. Pair as above. In the contact's `/circle`, choose **Device notifications → Simulate push**. Skipping this step exercises email. For push rejection or both providers failing, restart the demo with `CIRCLE_DEMO_DELIVERY=push-failed` or `CIRCLE_DEMO_DELIVERY=unavailable` alongside `CIRCLE_DEMO=1`, then pair again in fresh profiles.
2. Run `pnpm --filter @lion/demo dev` separately. Grant the [simulated renovation site](../../apps/demo/CONTEXT.md) access and follow the [diverted instalment](../../apps/extension/payments/CONTEXT.md). Only a confirmed cancellation sends an automatic alert. **Why?** includes the initial result. Check `/ledger` separately for zero requests and debits. A matching history or unclear relationship sends no alert.
3. Refresh the contact's `/circle` to see the summary. Choose **I’ve seen this**. In the senior's **Settings → Trusted Circle**, refresh to see **Acknowledged**. Each incident has its own receipt. Resetting the bank or local memory leaves the remote pairing intact. **Stop sharing** clears the pair, device subscription and receipts. Re-pair for a clean inbox.
4. Separately, in a paired senior's Trusted Circle, choose **I need urgent help → Send urgent alert** (我急需帮助 → 发送紧急提醒). A senior on a phone can get there through **I’ve been scammed →** a broad category **→ Ask someone you trust → Open Trusted Circle**. Sign in as `senior@example.test` on that device. Opening guidance, choosing a category and opening the preview send no alert. The category stays private. **Ask for a call** is still a separate manual inbox request.

For a run with **local Ollama**, use the same Circle and bank servers. Replace the extension and companion commands above with the following, adding any judge-view build settings to the **same** extension build. See the [AI walkthrough](../investigation/CONTEXT.md) for prerequisites, consent and checks. Use the unpacked extension's actual ID. Keep server processes in separate terminals.

```sh
NEXT_PUBLIC_CIRCLE_DEMO_URL=http://127.0.0.1:43207 pnpm --filter @lion/companion build
WXT_CIRCLE_DEMO_URL=http://127.0.0.1:43207 WXT_COMPANION_URL=http://127.0.0.1:43107 WXT_AI_ORIGIN=http://127.0.0.1:43107 pnpm --filter @lion/extension build
LION_AI_PROVIDER=ollama LION_AI_EXTENSION_ID='replace-with-id' pnpm --filter @lion/companion start --hostname 127.0.0.1 --port 43107
```

Use the judge view for comparisons and measurements, and the contact's companion for the delivered summary. With AI allowed, follow [Kitchen bills](../../apps/extension/payments/CONTEXT.md#competing-purchases) for the two competing purchases. The model cannot issue an alert. A decisive local cancellation needs no model. Only the optional consented investigation talks to Ollama. The simulator, synthetic Auth and notification services remain local substitutes.

To check both features on one build, run these **in order** with local `gemma2:9b` installed. The first command builds both apps and tests paired alerts. The second reuses those outputs with a fresh, unpaired profile and opts into the live local model. This checks the same build in two journeys. Inspect the simulated ledger independently of the judge interface.

```sh
WXT_AI_ORIGIN=http://127.0.0.1:45116 CIRCLE_PORT=45216 CIRCLE_COMPANION_PORT=45116 pnpm --filter @lion/extension test:circle
LION_LIVE_OLLAMA=1 LION_AI_TEST_PORT=45116 pnpm --filter @lion/extension exec playwright test -c investigation-tests/playwright.config.ts payments.live.spec.ts
```

## Hosted configuration

Follow [database and Auth setup](../../supabase/CONTEXT.md). Use these build-time variables, **without** either demo URL:

| Extension | Companion | Value |
| --- | --- | --- |
| `WXT_SUPABASE_URL` | `NEXT_PUBLIC_SUPABASE_URL` | `https://<project-ref>.supabase.co` |
| `WXT_SUPABASE_PUBLISHABLE_KEY` | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | The same project's `sb_publishable_…` key |
| `WXT_COMPANION_URL` | | Trusted HTTPS companion origin, no trailing slash |

Build and reload the extension; rebuild the companion. Never expose a secret or service-role key. Sign in with email codes on each device. The invitation goes into the recipient's signed-in `/circle` inbox. Tell them the companion address directly. There is no emailed invitation or transferable invitation link. The two emails identify participants, and are visible to them. Invitations expire 24 hours after creation. Use **Refresh** after a remote change. Missing or mixed configuration disables pairing. The client never switches to test accounts on failure.

Both hosted clients require an exact HTTPS companion origin. The extension’s default local recovery link cannot enable hosted pairing. For hosted alerts the companion's Node route `/api/circle-alert` needs `CIRCLE_COMPANION_ORIGIN` (same HTTPS origin), `CIRCLE_EXTENSION_ID` and `CIRCLE_SUPABASE_SECRET_KEY` (the project's server-only `sb_secret_…` key). For Web Push use the same VAPID pair in `NEXT_PUBLIC_CIRCLE_VAPID_KEY` (public, build time) and `CIRCLE_VAPID_PRIVATE_KEY` (server only), plus `CIRCLE_VAPID_SUBJECT` (operator HTTPS or mailto URI). The contact opts in on a private device using **Device notifications**. Allow notifications only if lock-screen visibility is appropriate. One device per pair; signing out attempts to unsubscribe this browser. Use **Stop sharing** for revocation. Resend uses server-only `RESEND_API_KEY` and `CIRCLE_FROM` (verified sender). Missing push configuration or subscription uses email; no usable channel leaves the inbox receipt and a failed status. Never log bodies, authorization headers, device URLs or provider responses. Keep all hosted variables unset for the local walkthrough.

## Reuse for requests and alerts

**Sign in and refresh the senior's extension after acceptance.** Each device must see the accepted pairing before it can send automatic alerts. Signing out preserves the server pairing but stops automatic alerts from that extension. The extension keeps only the accepted pairing ID alongside authentication, pins it before discard and checks the same active ID again after discard. No match means no alert, including during a replacement invitation. A new pairing cannot receive old incidents.

- `getCircle()` in [extension/circle.ts](../../apps/extension/circle.ts) or [companion/lib/circle.ts](../../apps/companion/lib/circle.ts) returns `Circle | null`. Call only in extension-owned pages, the worker or the companion browser. The extension stores the Supabase session in its own Dexie database, accessible to the worker; the companion uses Supabase's origin-scoped session storage. Keep these sessions separate from security memory and inaccessible to page scripts. Never persist codes or log tokens.
- `import { loadCircle } from '@lion/circle'`. Given a configured `circle`, `await loadCircle(circle)` returns `null` for signed out, throws on failure and otherwise returns `{ user, outgoing, incoming }`. Only an `outgoing` row with `contact_id` and `accepted_at` is paired. `incoming` includes pending invitations. Revalidate on the server at every read, acknowledgement, delivery and retry using the [pair ID and participant checks](../../supabase/CONTEXT.md). Signing in or accepting pairing alone never sends a summary.
- `circle.client` is the signed-in Supabase JS client. Use `.rpc(...)` for narrowly scoped operations. Only contact a trusted deployment endpoint with a session for its project. `circle.simulation` identifies the loopback service. Keep synthetic sessions and test providers confined to it.
- [@lion/circle/requests](src/requests.ts) exports `loadRequests(circle)` and `acknowledge(circle, receipt)`. A `Receipt` contains `pair_id`, `id`, `kind`, `sent_at` and nullable `acknowledged_at`. Both functions throw on failure. Match by pairing ID and kind. The server controls both timestamps. Only the current contact can acknowledge. Never interpret that timestamp as approval or proof of safety.
- `requestHelp(circle, pairingId, requestId, previous)` is for an explicit manual request. Generate one `crypto.randomUUID()` per deliberate ask. Pass the latest manual receipt ID or `null` as `previous`. Reuse **all three** arguments on retry. A stale request fails if another tab has replaced the receipt; refresh before making another decision. The bilingual [Help control](src/Help.tsx) is mounted by [CirclePanel](src/Panel.tsx). Refresh reloads membership and receipts; there is no background polling.
- `sendAlert(circle, pairing, incident, kind, retry)` accepts `cancelled` after the guard discards a transfer or `urgent` after a deliberate senior report. The server stamps the time and constructs the [fixed summary](src/summary.ts). [Delivery](src/delivery.ts) only receives destinations from the [database](../../supabase/CONTEXT.md#critical-alerts). `push` and `email` mean provider acceptance. Only the contact can acknowledge. `failed` permits a deliberate retry with the original IDs. A lost response may hide acceptance: `unknown` means call directly, with no automatic duplicate. A stopped payment stays stopped. No background retry queue or historical sharing after pairing.
- New SQL files in `supabase/migrations` run in filename order. Add narrowly scoped demo equivalents to `demo/database.ts`'s parameterised route switch; keep the session-derived role and user. The demo adapter implements only explicitly mapped requests, without arbitrary query filtering. `demo/server.ts` exposes `startDemo({ port: 0, companionPort })` for isolated tests; use the returned `url` and `close()`. See `test/pairing.test.ts` for sign-in through the SDK.
- [Browser helpers](../../apps/extension/circle-tests/flows.ts): use `pair(installed.pages()[0]!, page)` with the extension's `installed` fixture and a fresh mobile `page` using the companion `baseURL`. This signs in and pairs both accounts through the UI, returns the senior settings tab and leaves the contact on `/circle`. Refresh the contact page after delivery. `acknowledgeInCompanion(page)` taps the English acknowledgement and waits for confirmation. Pass a scoped locator for multiple visible requests. Revoke before the next case. `openCircle(browser)` opens settings without modifying consent. The [test configuration](../../apps/extension/circle-tests/playwright.config.ts) starts both services and builds a demo extension. Include new suites in `testMatch`.

## Verification

```sh
pnpm --filter @lion/extension exec playwright install chromium --no-shell
pnpm --filter @lion/circle typecheck
pnpm --filter @lion/circle test
pnpm --filter @lion/extension test:circle
CIRCLE_PORT=45212 CIRCLE_COMPANION_PORT=45112 pnpm --filter @lion/extension test:circle help.spec.ts
CIRCLE_TEST_OTP=1 pnpm --filter @lion/extension test:circle
CIRCLE_TEST_OTP=incomplete pnpm --filter @lion/extension test:circle
CIRCLE_DEMO_DELIVERY=push-failed pnpm --filter @lion/extension test:circle -g 'synthetic push'
CIRCLE_DEMO_DELIVERY=unavailable pnpm --filter @lion/extension test:circle -g 'synthetic push'
```

The service suite exercises synthetic identities and SQL through Supabase JS, including expiry using a controlled clock, unauthorised reads and writes, duplicate submissions, stale receipts and re-pairing. The installed-browser suite covers bilingual mutual consent, unrelated accounts, decline, revocation, sign-out, keyboard, large text, isolation from a hostile frame, privacy and recovery during a pairing outage. [Help journeys](../../apps/extension/circle-tests/help.spec.ts) include a lost response after delivery, a malformed receipt and stale devices after removal. `CIRCLE_TEST_OTP=1` tests the hosted sign-in UI with intercepted SDK traffic routed to the local fixture. Hosted Auth, SMTP and hosted PostgREST remain unverified. Browser suites use `44107`/`44207` by default; run them sequentially because both rebuild the apps. Rebuild normally after testing before distributing either app.

[Alert tests](test/alerts.test.ts) decrypt a real Web Push payload with a synthetic device, inspect Resend requests and exercise concurrent retries, interrupted responses and removal before fallback. [Hosted route tests](test/hosted.test.ts) intercept all SDK and provider traffic. The hosted UI test registers the local service worker with a substituted PushManager subscription. This verifies request generation and the paired inbox; live push acceptance, OS notification display, real email delivery and deployed infrastructure are unverified.
