<div align="center">

<img src="apps/extension/assets/icon.svg" width="88" height="88" alt="">

# L.I.O.N.

**Local Intelligent Online Navigator**

An AI scam prevention agent for Singaporeans aged 60 and above.<br>
It remembers what you set out to do and warns you when the next step could undermine that goal.

**[Run the demo](#record-the-demo)** · **[Recording guide](RECORDING.md)** · **[Open the companion](https://l-i-o-n-ai.vercel.app)** · **[Test results](docs/verification.md)**

English · 简体中文 · Chrome extension · Mobile web companion

</div>

---

## Who gets the S$18,400?

<img align="right" src="apps/demo/public/kitchen.svg" width="28%" alt="Madam Lim’s renovated kitchen overlooking her HDB estate">

Madam Lim, 68, paid a deposit to **Kampong Oak Interiors** three weeks ago. Today, her final invoice arrives in the usual email thread. The amount is right. She opens her usual bank.

The payment screen says **Kampong Oaks Interiors**. One extra letter. A different registered business.

When Madam Lim presses **Pay**, L.I.O.N. checks the invoice against the company she confirmed at the deposit. It stops the simulated transfer and tells her to call the number on her original contract.

<br clear="right">

**Change only the deposit receipt.** The final bank screen in A and B is identical. Here’s what the [simulated bank](apps/demo/CONTEXT.md) recorded:

| Run | What Madam Lim agreed to pay for | What happened | Requests | Debits | Balance |
| :-- | :-- | :-- | --: | --: | --: |
| **A** | Renovation by **Kampong Oak** | Different company · **stopped** | 0 | 0 | S$50,000 |
| **B** | Renovation by **Kampong Oaks** | Same company · **paid once** | 1 | 1 | S$31,600 |
| **C** | A separate appliance order for the same kitchen | Delivery note matched · **paid once** | 1 | 1 | S$31,600 |

> [!IMPORTANT]
> This is a fictional banking simulator. L.I.O.N. can intercept the supported payment form with site access and a confirmed commitment. Other submission paths can bypass it. **Silence never guarantees safety.**

## Record the demo

On the computer doing the recording, install [Node.js 24 LTS with npm](https://nodejs.org/). Extract the [recording ZIP](https://github.com/Ayushjain8541/L.I.O.N.AI/archive/fb9c91071a50fc6eb8c3239764a93fff11ae5b6b.zip) or use a clean checkout. Open a terminal in the folder containing `demo.mjs`:

```sh
node demo.mjs
```

The launcher installs dependencies and Chrome for Testing, loads the extension in a temporary profile and starts the bank. Keep the terminal and judge tab open.

1. **Grant access.** Choose **Allow simulator access** and accept Chrome’s prompt. This covers all HTTP ports on the displayed loopback host. Use fictional data only.
2. **Show the stop.** Choose **Reset & start A** → pay the S$4,600 deposit → **Yes, same company** → **Open mail** → **Open my bank** → **Pay S$18,400**. Pause on the warning. Open **Why?** to compare company numbers.
3. **Show the evidence.** Switch to the judge tab → **View bank ledger**. Show zero requests and zero debits. Close the ledger, return to the warning and choose **Leave payment**.
4. **Show the comparison.** Choose **Reset & start B** and repeat the same steps. The matching payment goes through once.

> [!TIP]
> **A and B use zero model calls.** Rehearse them as often as you like. For the optional live AI shot, follow [Run C](#hosted-ai-demo). The [recording guide](RECORDING.md) includes narration, timing, resets and troubleshooting.

<details>
<summary><strong>Running in a remote coding environment or starting another take?</strong></summary>

Run `node demo.mjs --check` to verify startup, the portable extension ID and the pass field without opening a visible window or spending an AI attempt. For the recording itself, run `node demo.mjs` on a desktop with a graphical session.

Each **Reset & start** clears the simulated ledger, this project and the measurement totals. Close any extra receipt, confirmation or review tabs first. The judge keeps earlier rows until you refresh it. Close Chrome or press <kbd>Ctrl</kbd> + <kbd>C</kbd> and relaunch to discard the entire temporary profile.

</details>

## Hosted AI demo

**Run C asks a different question:** two bills for the same kitchen are both S$18,400. Which one is Madam Lim paying?

Before recording, open **AI settings** in the judge tab. Enter the private **recording pass** and choose **Allow AI checks**. Close the settings tab and confirm **AI enabled**. The pass stays in extension session storage until you turn AI off, reload the extension or quit Chrome.

Choose **Reset & start C**, confirm the deposit, then open **Bank ledger → Kitchen bills**. Pick a review and wait for the named check in the judge tab before pressing **Pay**.

| Review | AI-selected check | Evidence checked on the device | Expected result |
| :-- | :-- | :-- | :-- |
| **Review delivery payment** | Appliance order | Delivery note, invoice and seller | Separate order · paid once |
| **Review handover payment** | Final instalment | Handover certificate, invoice and contractor | Different company · stopped |

> [!CAUTION]
> Keep the pass off camera and out of chat, source files and terminal commands. Verifying it is free. Opening an ambiguous review can spend one shared attempt, even if it times out. Resetting the bank leaves the quota unchanged. If the judge shows **Unavailable**, skip the live AI claim.

## How L.I.O.N. decides

```mermaid
flowchart TD
    A["What did the senior confirm?"] --> B["Compare the current action with on-device memory"]
    B --> C{"Enough evidence?"}
    C -->|Yes| D["Apply local rules"]
    C -->|No| E["Ask one question or, with consent, let AI select a check"]
    E --> F["Verify the evidence on the device"]
    F --> D
    D --> G["Match: stay quiet"]
    D --> H["Unclear: explain what to verify"]
    D --> I["Confirmed diversion: cancel the supported submission"]
```

- **Memory stays on the device.** You can inspect, correct or forget a commitment in **Settings → Memory**. Saving cancelled payments is optional and keeps the site, outcome and expiry for up to 30 days. [Data boundary](docs/adr/0001-local-memory.md)
- **AI can suggest what to check.** With consent, the service receives categories such as `handover` or `delivery`. Names, amounts, account details, messages and screenshots stay local. The model cannot approve payments, change a saved recipient or trigger an alert. [Decision authority](docs/adr/0002-decision-authority.md)
- **Help is optional.** A mutually agreed Trusted Circle contact can acknowledge a limited alert. The recording launcher keeps family alerts and email off. [Trusted Circle](packages/circle/CONTEXT.md)

### Two more situations to try

| Situation | What changes the advice? |
| :-- | :-- |
| [S$80 bicycle](docs/product/singapore.md#carousell-an-s80-bicycle) | A buyer expects to send money. A seller expects to receive it. If the seller reaches **Send S$80**, L.I.O.N. asks whether the payment belongs to that sale. |
| [CDC Vouchers](docs/product/singapore.md#government-benefits-distinguish-the-process) | In the [companion](https://l-i-o-n-ai.vercel.app), paste “To claim CDC Vouchers, send your bank details.” Choose **Ask L.I.O.N.** and inspect the official guidance under **Why?** |

## Developer setup

The one-command launcher above is enough for recording. For development, use a clean checkout, Node.js 22.13+ and pnpm 10.34.10 in a POSIX shell. Substitute `npx --yes pnpm@10.34.10` for `pnpm` if needed. Keep hosted credentials and `.env` files outside the checkout.

### Try it in Chrome

Install once from the repository root. The final command launches the simulator and extension with AI off.

```sh
pnpm install --frozen-lockfile
pnpm --filter @lion/extension exec playwright install chromium --no-shell
pnpm --filter @lion/extension judge
```

<details>
<summary><strong>Use your own hosted deployment</strong></summary>

Follow the [private deployment guide](packages/investigation/CONTEXT.md#hosted-demo). Use the authorised unpacked extension path, its matching pass and your trusted HTTPS origin:

```sh
pnpm --filter @lion/extension judge --hosted https://your-companion.example
```

This uses the hosted companion, TruthGuard and OpenAI GPT-6 Luna. The portable recording build has a separate ID and pass. Both installations share a quota when configured on the same deployment.

</details>

### Full judge walkthrough

<details>
<summary><strong>Run local Ollama with simulated Trusted Circle, manually or timed</strong></summary>

Close the previous run. Start [Ollama](https://ollama.com/) at `127.0.0.1:11434` using `ollama serve` if needed. Install the model once with `ollama pull gemma2:9b`. Choose one command:

```sh
# Present it yourself
CIRCLE_DEMO=1 LION_LIVE_OLLAMA=1 pnpm --filter @lion/extension judge

# Run the timed, headless rehearsal and exit
CIRCLE_DEMO=1 LION_LIVE_OLLAMA=1 pnpm --filter @lion/extension judge --rehearse
```

The companion and investigation API run on `127.0.0.1:43107`, simulated Circle on `127.0.0.1:43207`. Anyone with local access can use the fictional accounts. Email and push go to local substitutes.

1. Grant simulator access. Open the extension → **Settings → Allow AI checks**.
2. In the senior tab, choose **Use senior@example.test → Agree and invite**. In the companion, choose **Use contact@example.test → Agree and accept**. Refresh the senior tab so the extension sees the accepted pairing before the cancellation.
3. Run A, B and the delivery review in C. Refresh the contact’s inbox → **I’ve seen this**. Refresh the senior tab to see **Acknowledged** for A.

The automated rehearsal includes a 12-second warning pause and checks all three bank statements. It times A through acknowledgement, excluding setup. See the [presentation plan](apps/extension/entrypoints/judge/CONTEXT.md#practice-sequence) and [measured results](docs/verification.md).

</details>

### Run the Chrome extension

<details>
<summary><strong>Load the extension manually and start the companion</strong></summary>

Run `pnpm build`, then start these services in separate terminals:

```sh
pnpm --filter @lion/demo dev
```

```sh
pnpm --filter @lion/companion dev --hostname localhost
```

1. In a separate Chrome profile, open `chrome://extensions`, enable **Developer mode**, choose **Load unpacked** and select `apps/extension/.output/chrome-mv3`.
2. Visit `http://localhost:4173/`. Choose **Ask L.I.O.N.** for a one-time check or **Settings → Allow site access** for ongoing checks. Select **简体中文** for Mandarin. To open the judge, put the extension ID in `chrome-extension://<id>/judge.html`.
3. At `http://localhost:3000/`, try a fictional message or screenshot. **I’ve been scammed** opens `/recovery`. Stop each server with <kbd>Ctrl</kbd> + <kbd>C</kbd>.

To test insufficient evidence, confirm the first deposit and open `/review` in another tab on the same simulator. Without the invoice link, the extension asks you to verify the company independently. Dismissing the guidance cannot send money. A new **Pay** is required.

</details>

## Architecture and checks

| Component | Responsibility | Built with |
| :-- | :-- | :-- |
| [Chrome extension](apps/extension/CONTEXT.md) | Remember commitments, compare evidence and intervene on permitted sites | Manifest V3, WXT, React, Dexie |
| [Mobile companion](apps/companion/CONTEXT.md) | Check shared text, links and screenshots locally; guide recovery | Next.js, Tesseract OCR |
| [TruthGuard](packages/truthguard/CONTEXT.md) | Check claims against official Singapore guidance | TypeScript, versioned sources |
| [Investigation service](packages/investigation/CONTEXT.md) | Authenticate access, reserve quota and select one read-only check | Vercel AI SDK, GPT-6 Luna or Ollama |
| [Trusted Circle](packages/circle/CONTEXT.md) | Pair consenting contacts and acknowledge limited alerts | [Postgres policies](supabase/CONTEXT.md), PGlite for rehearsal |
| [Bank simulator](apps/demo/CONTEXT.md) | Count transfer requests and debits independently | Node.js, TypeScript |

Run the checks in order. Builds replace generated outputs.

```sh
pnpm build
pnpm typecheck
pnpm test
python3 -I _tools/links.py
```

See [verification results and limits](docs/verification.md) for the controlled and live suites, known bypasses and outstanding human testing. The [link checker licence](_tools/ICM-LICENSE) applies to that tool.

---

[Product brief](docs/product/overview.md) · [Singapore cases](docs/product/singapore.md) · [Glossary](GLOSSARY.md) · [Agent guide](AGENTS.md) · [Build tickets](https://github.com/Ayushjain8541/L.I.O.N.AI/issues)
