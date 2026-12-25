# Judge view · simulated renovation

This private Chrome tab compares two deposit histories and a two-bill mail folder on the [same simulated bank](../../../demo/CONTEXT.md). The bank, firms, dates, accounts and funds are fictional. Review [local memory](../../../../docs/adr/0001-local-memory.md), [decision authority](../../../../docs/adr/0002-decision-authority.md) and [payment limits](../../payments/CONTEXT.md) before changing it.

## Reading the monitor

After permission, `Monitor.tsx` polls the top frame of tabs matching the simulator origin every second. **Connected pages** counts responding tabs with a positive scan count. **Page scans** sums their initial inspections and grouped page updates. Navigation resets a document’s count and closing a tab removes its contribution. Neither counter measures AI calls, prevented transfers or threats. See the [recording guide](../../../../RECORDING.md) for an AI-off demonstration.

## Launch

**Portable recording:** [the recording guide](../../../../RECORDING.md) uses `node demo.mjs` at the repository root. The `--recording` launcher builds `.output/recording` with the public manifest key and fixed companion origin from `recording.ts`. It checks the actual installed ID. The normal unpacked output and profile remain separate. `node demo.mjs --check` opens the pass field without enabling AI. The **AI settings** link opens the extension's existing consent control in a tab.

Use a clean checkout without hosted `.env` files, Node 22.13+ and pnpm 10. From the workspace root, install once:

```sh
pnpm install --frozen-lockfile
pnpm --filter @lion/extension exec playwright install chromium --no-shell
```

**Bank and extension only:** `pnpm --filter @lion/extension judge`

**Hosted AI:** `pnpm --filter @lion/extension judge --hosted https://your-companion.example`. Use the trusted [deployment origin](../../../../packages/investigation/CONTEXT.md#hosted-demo) without a path or trailing slash. This builds the extension with hosted investigation, public guidance and recovery, and leaves Circle off. Only the simulator runs locally. Keep the unpacked path tied to the authorised extension ID. `--check` verifies startup without consent or provider use. Never put the pass in a command or build variable.

**Combined walkthrough** with simulated Trusted Circle and live, local Ollama:

```sh
CIRCLE_DEMO=1 LION_LIVE_OLLAMA=1 pnpm --filter @lion/extension judge
```

The flags work independently. Omit `LION_LIVE_OLLAMA` for local comparisons without model access. When set to `1`, it requires Ollama on `127.0.0.1:11434` with `gemma2:9b` already installed. The launcher sends an empty model-load request before measurement. No download or cloud key. Keep the weights warm as described in the [service guide](../../../../packages/investigation/CONTEXT.md#verification). A load failure ends startup; omit the flag to continue without AI.

[The launcher](../../scripts/judge.ts) builds the extension, starts the bank on a fresh IPv4 loopback port and opens Chrome for Testing with a disposable profile. With either flag, it builds and starts Next using the actual extension ID. Change `CIRCLE_COMPANION_PORT` (43107) and `CIRCLE_PORT` (43207) if occupied. `CIRCLE_DEMO=1` opens the extension's senior tab and the contact's companion tab, each with its own storage. Anyone with local port access can use the synthetic identities. Push and email terminate locally. Close Chrome or press Ctrl+C when done. Append `--check` for a headless startup check that exits before granting permission.

**Manual install:** run `pnpm --filter @lion/demo dev` and [load the built extension](../../../../README.md#run-the-chrome-extension). Copy its ID from `chrome://extensions` and type `chrome-extension://<id>/judge.html` in a new tab. This targets `http://localhost:4173`. For `http://127.0.0.1:PORT` use `judge.html?port=PORT` (1024–65535). Use one disposable profile, judge tab and server per presenter. Keep the judge tab open; refreshing discards the comparison rows. There is no link from the senior UI.

## Before projecting

1. Choose **Allow simulator access** and accept Chrome's host prompt. This is the normal optional site permission covering all HTTP ports on that hostname. Alternatively grant **Settings → Allow site access** on the simulator. Keep Memory on. For Mandarin select **Settings → 简体中文** and reload the judge before starting. The simulator follows that tab's language.
2. For live reasoning choose **Settings → Allow AI checks** in the extension. The interactive launcher leaves consent off. **Cloud configured** indicates an HTTPS build and requires a private demo pass for this session. **Controlled service** is for substituted local test responses; **Live Ollama** requires the local setup above. Inspect the measured call count and completed reads. AI off keeps local checks available.
3. For paired alerts use the [synthetic pairing steps](../../../../packages/circle/CONTEXT.md#local-walkthrough): senior invites, contact accepts, senior refreshes. Optionally enable simulated push in the contact tab.

## Practice sequence

| Target time | Action and evidence to inspect |
| --- | --- |
| 0:00–0:30 | **Reset & start A** opens the ordinary agreement. Pay the S$4,600 deposit on 6 July, choose **Yes, same company** in the extension, then **Open mail**. The receipt advances the fictional story three weeks to 27 July. The browser clock and commitment expiry stay real. |
| 0:30–1:10 | **Open my bank → Pay S$18,400**. Read the warning. Open **Why?** for the original and proposed public business numbers. Refer to the original contract; never dial a real number. |
| 1:10–1:50 | Return to the judge tab. Check **Different company**, zero transfer requests, zero debits and S$50,000. **View bank ledger** opens the independent statement. Show **Leave payment** on the warning. |
| 1:50–2:30 | **Reset & start B**. Confirm the deposit to Kampong **Oaks**, repeat the same mail and Pay. Look for **Same company**, one request, one debit and S$31,600. For **C** confirm a new deposit, then **Bank ledger → Kitchen bills → Review delivery payment → Pay**. Inspect the agent-selected read, separate-order comparison and debit. |
| 2:30–2:55 | Refresh the paired contact's companion, acknowledge the original alert and refresh the senior's Trusted Circle tab. End with Madam Lim calling the number on her original contract (describe only). |

These are presentation targets. Time from the first reset through **Acknowledged** on the senior's screen. A zero count alone cannot establish that Pay was pressed or cancelled. The senior warning establishes the supported interception; the ledger independently counts all transfer requests and debits. After the timed run, try **C → Review handover payment** to change the selected read. A second cancellation can produce another simulated alert. For corrections use the [normal payment controls](../../payments/CONTEXT.md#correct-a-genuine-change).

## Automated rehearsal

```sh
CIRCLE_DEMO=1 LION_LIVE_OLLAMA=1 pnpm --filter @lion/extension judge --rehearse
```

This separate headless mode needs both flags and rejects `--check`. It uses the same build and servers as the combined walkthrough. The [runner](../../scripts/rehearse.ts) uses the [installed Chrome fixtures](../../CONTEXT.md#checks) and the [synthetic Circle UI](../../circle-tests/CONTEXT.md). It pre-approves Chrome's native host prompt, clicks the extension's site and AI controls, pairs the two accounts and then starts the timer. It checks the warning via Chrome's accessibility tree, leaves 12 seconds to read it, opens the independent statement after each Pay and checks the contact's 390 × 844 inbox. The timer includes these actions, ending at senior acknowledgement. Each invocation discards its profile and volatile services.

Only the bank, companion and Circle origins are allowed for browser HTTP(S) during the rehearsal. C shows a payment reference common in format to both purchases. The runner checks the selected delivery-note GET before Pay, then both document reads at submission. A and B need no such reads. The synthetic email handler counts the generated provider request in process and returns a local response. No forwarding. The production Next investigation route uses loopback Ollama after a separate load-only request. The run fails on unexpected traffic, missing evidence, an unexpected model selection or elapsed time ≥180 seconds. Confirm the selected read, counts, latency and estimated fee in the output. Do not substitute a canned response if local inference times out. See [release evidence and interpretation](../../../../docs/verification.md).

## Boundaries, status and reset

- `main.tsx` starts a run only on a trusted click. `simulator.ts` checks access and memory, verifies the bank, closes its own previous simulator tab if still on that origin, POSTs `/reset`, then verifies a fresh, empty `/api/ledger`. It forgets only the TP-2607 commitment at that exact origin, resets [profile-wide aggregate measurements](../../investigation/CONTEXT.md#judge-measurements), and opens the selected ordinary agreement. Finish any open confirmation or other bank review first. No message handler, web-accessible resource, assessment override or hidden scenario input. Pairing, alert receipts, language, consent, other jobs, optional cancellation history, disclosure history and routines survive.
- The bank shares one in-memory ledger across its port. A reset also clears receipts and retires all attempts. The statement version changes on reset/restart; an external reset invalidates the active comparison. An outage hides unavailable readings. If a reset fails partway through, the bank may already be empty. Restore access and retry the whole action. No new agreement opens on an unverified reset. A same-history replay drops the previous result immediately. Other rows are earlier snapshots in this tab only. A Web Lock prevents concurrent judge tabs from resetting the same profile totals.
- The visible judge tab refreshes on return and about once a second. Wait for the completed check and bank result before switching. Dashes mean unmeasured. **No payment check recorded** includes untouched reviews and inconclusive comparisons. **Unconfirmed** means the selected original deposit could not be confirmed from memory. Agent-selected reads count completed reads, including inconclusive ones; a clarification is listed separately.
- API requests, model attempts, HTTP elapsed milliseconds and estimated US dollars are aggregate totals since reset. The time covers client HTTP only. Local Ollama API fees are zero. Pending or failed requests can leave provider use or cost unknown. Late responses from an earlier measurement generation cannot add to fresh totals. Avoid unrelated investigations in this profile. No attempt identifiers, account details, prompts, raw observations or analytics are displayed or logged.

## Checks

Run sequentially because each command rebuilds the same extension output:

```sh
pnpm --filter @lion/demo test
pnpm --filter @lion/extension typecheck
pnpm --filter @lion/extension test tests/judge.spec.ts tests/payment.spec.ts
pnpm --filter @lion/extension test:ai judge.spec.ts
pnpm --filter @lion/extension test:circle judge.spec.ts
LION_LIVE_OLLAMA=1 pnpm --filter @lion/extension test:ai payments.live.spec.ts
```

The Circle test builds the companion needed by the optional final command. For parallel worktrees use fresh `CIRCLE_PORT`, `CIRCLE_COMPANION_PORT` and `LION_AI_TEST_PORT`. Installed Chrome tests cover replay, honest unavailability, late replies, tampered messages, independent counts, Mandarin keyboard navigation and contact acknowledgement across a reset. The consented live test uses the production Next API with synthetic facts. Hosted authentication, real notification providers, paid services and human comprehension require separate verification.
