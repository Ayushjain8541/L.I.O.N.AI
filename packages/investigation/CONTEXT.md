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
- Default **disabled**. The server selects exactly one provider. `LION_AI_PROVIDER=ollama` uses the local OpenAI-compatible API with `gemma2:9b`; `LION_OLLAMA_PORT` can change the loopback port for a service substitute. `LION_AI_PROVIDER=openai` requires a server-only `LION_OPENAI_API_KEY` and pins `gpt-4.1-nano`. No provider fallback, model download or client API key. Keep secrets out of `WXT_*`, `NEXT_PUBLIC_*`, logs, diagnostics and source control.
- Without a gateway only a direct IPv4 loopback connection to `127.0.0.1:port` is accepted. Bind only there; never forward this development listener publicly. An extension Origin alone is forgeable. Vercel and deployments setting `LION_AI_GATEWAY_SECRET` require a private authenticated gateway. It must restrict access (e.g. private network), enforce a shared quota, strip incoming `x-lion-gateway`, then inject the same random server-only secret of at least 32 characters for OPTIONS and POST. Set the extension's `WXT_AI_ORIGIN` to that trusted HTTPS origin. Disable request/response tracing and body logging at every hop. Without this infrastructure leave the endpoint disabled.
- Per request: one call, zero retries, fixed short instructions and enum facts, at most 48 generated tokens, 16 KiB provider response. Abort the provider after 1.7 seconds for a competing payment or 12 seconds for a benefit check. Reject incomplete output, over 512 reported input tokens, over 48 output tokens or incompatible checks. Per process: one in flight, 20 attempts per minute. The cloud estimate uses US$0.10/US$0.40 per million input/output tokens, rounded up to whole microdollars, at most 71 for an accepted choice. Recheck prices and set provider spending limits before rollout. Local usage has zero API fee. Invalid or interrupted requests may incur charges with no usable token report.

## Verification

```sh
pnpm --filter @lion/investigation typecheck
pnpm --filter @lion/investigation test
pnpm --filter @lion/extension test:ai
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
