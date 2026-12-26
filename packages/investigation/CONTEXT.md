# Consented investigation

Read [data boundary](../../docs/adr/0001-local-memory.md), [decision authority](../../docs/adr/0002-decision-authority.md) and [model routing](../../docs/product/architecture.md) first. The model chooses one read-only check or abstains. Local policy owns the evidence and the outcome.

Payment responses may include `proposal: "order" | "instalment"` alongside the corresponding comparison. The provider’s `propose-order` or `propose-instalment` selection requests that single read and proposes keeping the purchase tentative for this review. Both the service and client reject any mismatch or extra fields. Only a locally matched read can supply this short-lived suggestion. No model response can write a commitment, upgrade provenance or change consent. The original confirmation window remains necessary to remember the intended contractor.

## Run with synthetic facts

With an existing local Ollama service at `127.0.0.1:11434` and `gemma2:9b` already installed, from the workspace root:

```sh
pnpm --filter @lion/companion build
WXT_AI_ORIGIN=http://127.0.0.1:43114 pnpm --filter @lion/extension build
```

Load `apps/extension/.output/chrome-mv3` unpacked in a disposable profile. Copy its ID from `chrome://extensions`. Set `LION_AI_EXTENSION_ID` to that ID when starting the **server**:

```sh
LION_AI_PROVIDER=ollama LION_AI_EXTENSION_ID='replace-with-id' pnpm --filter @lion/companion start --hostname 127.0.0.1 --port 43114
```

In the extension, enable **Settings → Allow AI checks**. On an ordinary page choose **Ask L.I.O.N. → Check an SMS**. Try “CDC Vouchers: register your mobile number.” Check the unverified guidance and open **Why?** for the official source, or answer the one question if the model abstains. With AI off the original insufficient-evidence answer remains available. Compare with “To claim CDC Vouchers, enter your bank details.” The local SMS warning needs no AI. Turn AI off in Settings and remove the disposable profile after testing.

## Server and deployment

- `@lion/investigation` exports the strict wire schemas and policy. Only the [Next API route](../../apps/companion/pages/api/investigate.ts) imports `@lion/investigation/server`. Keep raw body parsing and access to the socket in that adapter. The extension uses [its own consent and measurement interface](../../apps/extension/investigation/CONTEXT.md).
- `POST /api/investigate`, `application/json`, no query, up to 256 bytes. Require the exact configured Chrome extension origin. Only validated enum facts enter a fixed Vercel AI SDK structured-output request. Return `{ check, proposal?, usage: { inputTokens, outputTokens, estimatedMicroUsd } }` on success. `x-lion-model-calls: 1` indicates a provider attempt. An error carries no body or provider details. Treat missing usage as unknown. No generic chat, URL, prompt, tool arguments or generated prose crosses this interface.
- Default **disabled**. `LION_AI_PROVIDER=ollama` uses the local OpenAI-compatible API with `gemma2:9b`; `LION_OLLAMA_PORT` can change the loopback port for a service substitute. Bind a development listener only to `127.0.0.1`. Never forward it publicly. There is no provider fallback, model download or client API key.
- `LION_AI_PROVIDER=openai` requires a server-only `LION_OPENAI_API_KEY` and uses [GPT-6 Luna](https://developers.openai.com/api/docs/models/gpt-6-luna) with structured output, reasoning effort `none` and `store: false`. Only fixed instructions, a schema and the category fields reach OpenAI. Keep secrets out of `WXT_*`, `NEXT_PUBLIC_*`, logs, diagnostics and source control. Disable body and header capture.
- Per request: one model call, zero retries, at most 48 generated tokens and a 16 KiB provider response. Payment reviews allow 1.7 seconds locally or 5 seconds on the hosted server including the reservation. Benefit checks allow 12 seconds. Chrome separately bounds [Pay](../../apps/extension/payments/CONTEXT.md#competing-purchases). Reject incomplete output, over 512 reported input tokens, over 48 output tokens or incompatible checks. Per process: one in flight, 20 attempts per minute. Standard pricing estimate: US$0.10/US$0.50 per million input/output tokens, rounded up to whole microdollars, at most 76 for an accepted choice. Recheck prices before rollout. Local usage has zero API fee. Invalid or interrupted requests may incur charges with no usable token report.

## Hosted demo

1. Deploy the Next.js app with root `apps/companion`, including workspace files outside the root. Use Production-only settings. Link a dedicated **private** Vercel Blob store (`BLOB_READ_WRITE_TOKEN`). Initialise `lion-ai-attempts.txt` once with the ASCII digit `0` and no newline, or the number of attempts already spent on local tests. Never overwrite an active counter. No request content goes to the store.
2. Set `LION_AI_EXTENSION_ID` to the installed Chrome ID and `LION_AI_PROVIDER=openai`. Set the API key and a fresh random 32-byte, hex-encoded `LION_AI_GATEWAY_SECRET` as sensitive server variables. Leave Circle and email delivery settings unset for an AI-only deployment. Redeploy after changes.
3. The API authenticates demo access itself on Vercel. An exact extension origin is required but insufficient: a private demo pass is also required. Preflight sends no credentials. `HEAD` validates the pass without calling the model. `POST` validates the facts and reserves one attempt before any inference. Client-supplied `x-lion-gateway` headers are rejected. Missing or corrupt counters, failed writes and concurrent reservation conflicts all prevent a model call.
4. The operator issues a pass locally: prefix `lion_` to the base64url HMAC-SHA256 of `lion-demo-v1:<extension-id>` using the exact gateway secret string as the key. Give only the pass to a trusted presenter through a private channel. Treat it as a bearer credential. It authorises the whole demo quota. Rotate the secret and redeploy to issue a new pass. Retire previous deployment URLs when revoking access.
5. Build Chrome with `WXT_AI_ORIGIN` set to the trusted HTTPS origin. The popup asks for consent and the pass once per browser session. A different unpacked path can change the extension ID. See [installed checks](../../apps/extension/investigation-tests/CONTEXT.md).
6. For [team recordings](../../RECORDING.md), optionally set Production `LION_AI_RECORDING_ID` to `recordingId` from [the portable build](../../apps/extension/recording.ts), alongside the primary ID. Issue a separate pass using the recording ID in step 4. The manifest key is public and identifies the build across folders. Each pass works only with its own origin; both draw from the same counter. To withdraw recording access, remove the optional setting, redeploy and retire previous deployment URLs.

The shared limit is **20 attempts total** across the demo, including unsuccessful provider calls. Each conditional write requires the previous counter's ETag. A redeploy does not replenish the budget. Only authorise a fresh budget after reviewing usage. This is a private demonstration setup; a public rollout needs per-user access and quotas.

## Verification

```sh
pnpm --filter @lion/investigation typecheck
pnpm --filter @lion/investigation test
pnpm --filter @lion/extension test:ai
pnpm --filter @lion/extension test:ai:hosted
```

These run against controlled HTTP or browser responses. For separate **live local** checks, build the companion first, stop any test server on `43114` (or set `LION_AI_TEST_PORT`), then:

```sh
LION_LIVE_OLLAMA=1 pnpm --filter @lion/extension test:ai
pnpm --filter @lion/investigation test:live
```

The first installs the extension, opts in via the popup and starts the production Next API on loopback. To run only the [two-bill walkthrough](../../apps/extension/payments/CONTEXT.md#competing-purchases), append `payments.live.spec.ts`. It tests the local Ollama provider and the fictional simulator bank together. The second command sends three synthetic relationship summaries to the HTTP handler and checks how the selected read changes. It performs no payment or memory write. Both payment checks load the installed weights separately with an empty Ollama request before measurement. For a manual demonstration do the same immediately before opening the bank:

```sh
curl --max-time 20 --fail http://127.0.0.1:11434/api/generate -H 'content-type: application/json' -d '{"model":"gemma2:9b","stream":false}'
```

Model output and latency can vary; a failed comparison needs investigation. These checks do not verify a paid provider, a deployed gateway or protection accuracy.
