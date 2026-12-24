# Singapore benefit checks

Read the [Singapore cases](../../docs/product/singapore.md#government-benefits-distinguish-the-process) for sources, [decision authority](../../docs/adr/0002-decision-authority.md) before accepting new inputs, and [data boundary](../../docs/adr/0001-local-memory.md) before changing traffic or storage.

## Client interface

- `extractBenefit(text, channel?)` recognises English and Simplified Chinese requests locally. Set `channel` to `'sms'` when the senior explicitly checks an SMS. A request may list several fields before the bank details. Check negation in the request clause: a separate instruction to keep an SMS private cannot suppress a banking caution. A null result means no recognised scheme. Handle that with uncertainty. Never follow a submitted URL. Discard the text immediately.
- An `unknown` request may have a `detail` category for [consented Ask](../../apps/extension/investigation/CONTEXT.md) when the bounded scan found one scheme and one relevant request. The claim remains insufficient. A model or user clarification about purpose cannot supply service origin or independent sign-in.
- In the [extension](../../apps/extension/CONTEXT.md), `extractBenefit()` runs as an isolated Chrome injection. Keep it self-contained. It examines at most 1,000 text nodes and 8,000 characters in the main document. Only the browser version can observe an exact HTTPS service origin. Text in a pasted message, page or model output cannot establish the service or sign-in.
- `await assessBenefit(claim, 'en' | 'zh-Hans', options?)` returns `finding`, `advice`, one `action` and `evidence` (scope, official source, UTC check date). `supported` and `contradicted` apply to the specific process. `unverified` covers a missing origin, uncertain sign-in or stale guidance. `insufficient` means the requested step is unclear. Keep the source and scope together in “Why?”. No finding authenticates a person or permits a transaction.
- For a browser-observed GST account update, `needsSignInCheck(claim)` indicates when to ask whether the senior opened the service independently and signed in with Singpass. Set `signedInIndependently` only from that answer in L.I.O.N. Accept typed claims from trusted adapters; never deserialize a page or model object as `BenefitClaim` or options.

## Refresh and integration

`src/sources.ts` pins the public advisory, claim service and payout route to reviewed statements and links. Before bumping `registryVersion`, verify each entry and both language guides against the official sites. A refresh can only reconfirm a pinned statement. A changed link or wording requires human review. Dexie caches only public source keys, version and timestamps. Sources expire after seven days; failed attempts back off for 15 minutes. The extension checks daily and on demand. Stale findings retain the SMS caution and disclose uncertainty.

The extension works from bundled guidance without a server. Direct lookups can return HTTP 403 in Chrome. For the separately verified Node path, run these in two terminals from the repository root:

```sh
pnpm --filter @lion/truthguard dev
```

```sh
WXT_TRUTHGUARD_ORIGIN=http://127.0.0.1:43105 pnpm --filter @lion/extension build
```

Use the [Chrome setup](../../README.md#run-the-chrome-extension) to load this build. `TRUTHGUARD_PORT` changes the local server port. Use loopback only for development. In production configure an operator-controlled HTTPS origin. The browser and server clocks must agree within five minutes.

**Companion:** add `@lion/truthguard` as `workspace:*`. In `app/api/truthguard/route.ts` export `export { GET } from '@lion/truthguard/server';` to mount the Web API handler on the same origin (also suitable for Vercel). The handler accepts only `?scheme=cdc` or `?scheme=gst`. Its response is public, credential-free and limited to confirmed pinned URLs, version and time. Rate-limit the public endpoint at deployment. Keep assessments in the client:

```ts
import { assessBenefit, extractBenefit } from '@lion/truthguard';

const claim = extractBenefit(message, 'sms');
const result = claim && await assessBenefit(claim, language, { via: 'companion' });
```

Pass `via` from application configuration only. The companion calls its own route on expiry because the official sites omit browser CORS permission. A missing endpoint or outdated response leaves the result unverified. For AI investigations, apply the same local evidence policy and share only permitted structured facts after consent.

## Checks

Use `pnpm --filter @lion/truthguard typecheck` and `pnpm --filter @lion/truthguard test` for the public service boundary. With `WXT_TRUTHGUARD_ORIGIN` unset, `pnpm --filter @lion/extension test tests/benefits.spec.ts` installs Chrome and checks both languages, misleading sources, periodic and repeated checks, stale evidence and outgoing traffic against controlled pages. For a live public check through the local service use `curl 'http://127.0.0.1:43105/api/truthguard?scheme=cdc'` and repeat for `gst`. Expect two CDC source URLs and one GST source URL.
