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
3. Use **Refresh** on the other device to see the latest state. The senior can cancel a pending invitation. Either participant can **Stop sharing**. Signing out only ends the local session. To replay, stop sharing or decline, then invite again. For a clean reset restart the demo service and use fresh profiles (or sign out of the old sessions).

**Simulation:** `demo/main.ts` only starts with `CIRCLE_DEMO=1`. It binds to IPv4 loopback and accepts the configured companion origin, Chrome extensions and local API clients. Override `CIRCLE_PORT` and `CIRCLE_COMPANION_PORT` together with the app URLs to change ports. Use disposable profiles and fictional accounts only. Anyone on this computer with access to these ports can use the synthetic identities. Auth and the HTTP adapter simulate a narrow subset of Supabase. Random in-memory sessions expire in an hour. PGlite runs the [same SQL migrations](../../supabase/CONTEXT.md) and executes requests under `authenticated` with real PostgreSQL RLS. No Docker, email or hosted key is needed. The demo has no external delivery providers.

## Hosted configuration

Follow [database and Auth setup](../../supabase/CONTEXT.md). Use these build-time variables, **without** either demo URL:

| Extension | Companion | Value |
| --- | --- | --- |
| `WXT_SUPABASE_URL` | `NEXT_PUBLIC_SUPABASE_URL` | `https://<project-ref>.supabase.co` |
| `WXT_SUPABASE_PUBLISHABLE_KEY` | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | The same project's `sb_publishable_…` key |
| `WXT_COMPANION_URL` | | Trusted HTTPS companion origin, no trailing slash |

Build and reload the extension; rebuild the companion. Never expose a secret or service-role key. Sign in with email codes on each device. The invitation goes into the recipient's signed-in `/circle` inbox. Tell them the companion address directly. There is no emailed invitation or transferable invitation link. The two emails identify participants, and are visible to them. Invitations expire 24 hours after creation. Use **Refresh** after a remote change. Missing or mixed configuration disables pairing. The client never switches to test accounts on failure.

## Reuse for requests and alerts (T12, T16)

- `getCircle()` in [extension/circle.ts](../../apps/extension/circle.ts) or [companion/lib/circle.ts](../../apps/companion/lib/circle.ts) returns `Circle | null`. Call only in extension-owned pages, the worker or the companion browser. The extension stores the Supabase session in its own Dexie database, accessible to the worker; the companion uses Supabase's origin-scoped session storage. Keep these sessions separate from security memory and inaccessible to page scripts. Never persist codes or log tokens.
- `import { loadCircle } from '@lion/circle'`. Given a configured `circle`, `await loadCircle(circle)` returns `null` for signed out, throws on failure and otherwise returns `{ user, outgoing, incoming }`. Only an `outgoing` row with `contact_id` and `accepted_at` is paired. `incoming` includes pending invitations. Revalidate on the server at every read, acknowledgement, delivery and retry using the [pair ID and participant checks](../../supabase/CONTEXT.md). Signing in or accepting pairing alone never sends a summary.
- `circle.client` is the signed-in Supabase JS client. Use `.rpc(...)` for narrowly scoped operations. Only contact a trusted deployment endpoint with a session for its project. `circle.simulation` identifies the loopback service. Keep synthetic sessions and test providers confined to it. `@lion/circle/panel` exports the common bilingual `CirclePanel`; the companion `/circle` page is a place to add contact actions.
- New SQL files in `supabase/migrations` run in filename order. Add narrowly scoped demo equivalents to `demo/database.ts`'s parameterised route switch; keep the session-derived role and user. The demo adapter implements only explicitly mapped requests, without arbitrary query filtering. `demo/server.ts` exposes `startDemo({ port: 0, companionPort })` for isolated tests; use the returned `url` and `close()`. See `test/pairing.test.ts` for sign-in through the SDK.
- [Browser helpers](../../apps/extension/circle-tests/flows.ts): use `pair(installed.pages()[0]!, page)` with the extension's `installed` fixture and a fresh mobile `page` using the companion `baseURL`. This signs in and pairs both accounts through the UI, returns the senior settings tab and leaves the contact on `/circle`. Revoke before the next case. `openCircle(browser)` opens settings without modifying consent. The [test configuration](../../apps/extension/circle-tests/playwright.config.ts) starts both services and builds a demo extension.

## Verification

```sh
pnpm --filter @lion/extension exec playwright install chromium --no-shell
pnpm --filter @lion/circle typecheck
pnpm --filter @lion/circle test
pnpm --filter @lion/extension test:circle
CIRCLE_TEST_OTP=1 pnpm --filter @lion/extension test:circle
```

The service suite exercises synthetic identities and SQL through Supabase JS, including expiry using a controlled clock. The installed-browser suite covers bilingual mutual consent, unrelated accounts, decline, revocation, sign-out, keyboard, large text, isolation from a hostile frame, privacy and recovery during a pairing outage. `CIRCLE_TEST_OTP=1` tests the hosted sign-in UI with intercepted SDK traffic routed to the local fixture. Hosted Auth, SMTP and hosted PostgREST remain unverified. Browser suites use `44107`/`44207` by default; run them sequentially because both rebuild the apps. Rebuild normally after testing before distributing either app.
