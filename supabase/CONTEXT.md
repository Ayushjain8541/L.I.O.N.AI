# Trusted Circle database

Use the [Circle guide](../packages/circle/CONTEXT.md) for local runs, hosted client configuration and service tests. Keep [personal security memory](../docs/adr/0001-local-memory.md) off the service. A [trusted contact](../GLOSSARY.md#evidence-and-assistance) has no transaction authority.

## Hosted setup

1. In an isolated Supabase project, enable email sign-in, email confirmation and signups. Configure SMTP for the intended addresses. Set the Magic Link and Confirm Signup email templates to show the sign-in code (`{{ .Token }}`). Clients verify codes directly and ignore URL sessions. Enable only trusted identity providers with verified email ownership.
2. Apply [the pairing migration](migrations/20261224000700_circle.sql) once with the Supabase SQL editor or your migration runner as the migration owner, then later migrations in order. The runtime expects `auth.uid()`, `auth.users`, `anon` and `authenticated`. Keep `circle_private` out of exposed schemas; enable the Data API for `public`.
3. Set the public build variables in the [Circle guide](../packages/circle/CONTEXT.md#hosted-configuration). Verify with controlled, distinct test inboxes before deployment. Check unverified, unrelated and signed-out access, issuance, decline, single use, expiry and removal. Run `pnpm --filter @lion/circle test` locally for the RLS and RPC regression suite. The synthetic session adapter is separate from hosted deployment.

## Contract

- `public.circle_pairs` has one row per inviting senior. An invitation binds the senior's account and a normalised recipient email, expires after 24 hours and can be replaced after expiry. RLS hides expired invitations; an expired row is removed when the senior next invites or deletes the account. The signed-in invitee must own the confirmed address in `auth.users`. Acceptance binds the contact's UUID. Account deletion cascades.
- The authenticated role has `select` subject to RLS. Direct client writes are revoked. `circle_invite(recipient text)` returns a fresh UUID. `circle_accept(invitation uuid)` and `circle_decline(invitation uuid)` consume only an unexpired, unanswered invitation for the current account. `circle_revoke(pairing uuid)` deletes a pending invitation for its sender or an active pairing for either participant. All mutations check authority in SQL against `auth.uid()`.
- For summaries and delivery, reference the particular `circle_pairs.id` with `on delete cascade`. Require `accepted_at is not null`, matching `senior_id` for creation or `contact_id` for contact access, plus current authorisation on every retry. A new invitation can never authorise old work. Resolve delivery destinations against the accepted user ID and verified address at delivery time. The email snapshots identify the invitation; they cannot authorise delivery.
- Do not grant broad table writes or expose service credentials. Restrict future functions by role, schema-qualify references and keep an empty `search_path` on security-definer functions. Never include page data, local commitments, credentials or diagnostic payloads in pairing.

## Request receipts

Apply [20261224001200_circle_requests.sql](migrations/20261224001200_circle_requests.sql) after pairing. `public.circle_requests` links each `(pair_id, id)` to one accepted pairing. RLS lets both participants read. The authenticated role can only write through these RPCs, each returning a one-row result set:

- `circle_request_help(pairing uuid, previous uuid, request_id uuid)` locks the accepted pair for the senior. `previous` is `null` on first use. Repeating the current request ID returns its original timestamps. Only a new ID naming the current receipt can replace it. A partial unique index keeps one manual receipt per pair. `kind = 'manual'` represents the entire fixed summary; the client supplies no message or timestamp.
- `circle_acknowledge(pairing uuid, request_id uuid)` checks the accepted contact and stamps the first acknowledgement. The only effect is on this receipt. Both RPCs lock the pairing before changing the request, serialising with removal. Deleting the pair cascades to its receipts. No old pairing ID works on a new invitation.

## Critical alerts

Apply [20261224001600_circle_alerts.sql](migrations/20261224001600_circle_alerts.sql) after requests. It requires Supabase's `service_role` and preserves the manual-only index, participant RLS and acknowledgement RPC. `cancelled` and `urgent` each use a fresh incident UUID with one row per pair and incident. Revocation cascades to receipts, delivery state and the opted-in device.

- `circle_subscribe` stores one active contact's Web Push endpoint and browser keys per pair. Only HTTPS FCM, Mozilla and Apple push paths are accepted. The authenticated client cannot read subscription material. `circle_deliveries()` exposes the status only to the current senior.
- Only `service_role` can call `circle_dispatch`. The [companion route](../packages/circle/src/server.ts) verifies the bearer with Supabase Auth before supplying `sender`. Under the pair lock, the RPC checks acceptance, senior ID, both current verified addresses and the accepted account. A new claim reserves the incident before network I/O. `fallback` resolves the email afresh after a rejected push. `retry` can claim only a failed, unacknowledged receipt. Only the claimant's random attempt ID can complete it. No role key or destination is returned to the app.
- The lock is released before provider I/O. Removal blocks further claims and fallback but cannot withdraw an already dispatched notification. If a provider outcome is uncertain, keep `unknown` and direct the senior to call. See [walkthrough and checks](../packages/circle/CONTEXT.md#critical-alerts-and-combined-walkthrough).
