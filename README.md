# L.I.O.N. — Local Intelligent Online Navigator

**L.I.O.N. helps older adults in Singapore stay independent online.** Designed for people aged 60 and above, it’s an intent-aware AI scam prevention agent that remembers what a senior is trying to accomplish and intervenes when an action conflicts with that goal.

## Record the demo

Download and extract this branch on the computer doing the recording. Install [Node.js 24 LTS with npm](https://nodejs.org/) and run this in the folder containing `demo.mjs`:

```sh
node demo.mjs
```

This installs dependencies and Chrome for Testing, opens a temporary browser profile and starts the fictional bank. Choose **Allow simulator access**. A and B work without a pass. For optional cloud AI, open **AI settings** in the judge tab before recording and enter the private recording pass there. Leave the terminal open. No manual extension setup, cloud account, email, family alerts or Ollama required.

**[Recording guide: what to click, what to say, and how to reset](RECORDING.md)**. Run on a desktop with a visible browser. A remote coding environment can run `node demo.mjs --check` to test startup without showing a window or spending a model call.

## When every step looks legitimate

A scam can unfold over weeks through familiar conversations, genuine websites and everyday payments. Checking each message or link in isolation can miss the one detail that changed. Seniors are left to spot it themselves, and family members cannot always be there to help.

**What if the bank is genuine, the bill is expected and the amount is right, but the money is going to the wrong company?**

In our [fictional renovation scenario](docs/product/singapore.md#renovation-a-diverted-instalment), Madam Lim, 68, wants to pay the contractor who finished her kitchen. The clue is on a deposit receipt from three weeks ago. L.I.O.N. remembers which business she agreed to pay and stops the diverted **S$18,400** in a simulated bank.

## How L.I.O.N. helps

1. **Remember** the senior’s goal across visits using a small, private record on their device.
2. **Reason** about what the next action would do. If the connection is unclear, ask one short question.
3. **Intervene** while there is still time to act. Explain the risk in plain language and offer one clear next step.

The extension works quietly on permitted sites. No account, chat, AI service or family member is required for the stop. This build intercepts a specific simulated payment form. Other submission paths can bypass it. Silence never guarantees safety.

## Try it in Chrome

Use a clean checkout, Node.js 22.13+ and pnpm 10.34.10. **No pnpm?** Replace `pnpm` in any command with `npx --yes pnpm@10.34.10`. No global install needed. From the repository root in a POSIX shell:

```sh
pnpm install --frozen-lockfile
pnpm --filter @lion/extension exec playwright install chromium --no-shell
pnpm --filter @lion/extension judge
```

This builds and loads the extension in a disposable Chrome for Testing profile and starts a local bank simulator. Choose **Allow simulator access** and accept Chrome’s prompt. The grant includes every HTTP port on that host. Use only fictional data.

1. **Reset & start A** → pay the S$4,600 deposit → **Yes, same company**. **Open mail** moves the story from 6 to 27 July.
2. **Open my bank → Pay S$18,400**. Read the warning. **Why?** compares the two company numbers. Call the contractor using the original contract in a real incident; never dial during a demo.
3. Return to the judge tab → **View bank ledger**. Expect **0 requests, 0 debits, S$50,000**. Return to the warning → **Leave payment**.
4. **Reset & start B**. Repeat with the other deposit recipient. The identical bank review now pays quietly: **1 request, 1 debit, S$31,600**.

Each start resets the bank, this project and the measurements. Pairing, receipts for alerts, settings and any optional local incident records survive. Close Chrome or press Ctrl+C, then relaunch for a completely fresh run.

**Optional checks:** Under **Why?**, open Trusted Circle or the recovery guide (start the companion for recovery). **Settings → Memory → Save cancelled payments locally** keeps the site, outcome and expiry for up to 30 days. To see an unresolved payment, confirm the first deposit and open `/review` in another tab on the same simulator. A different company without an invoice link prompts an independent check. Dismissing the guidance cannot send money. After checking, a new press of **Pay** is required.

## Hosted AI demo

For a [configured private deployment](packages/investigation/CONTEXT.md#hosted-demo), the presenter needs the authorised unpacked extension path and a demo pass. After the installation steps above, run this from that checkout, substituting the trusted companion origin:

```sh
pnpm --filter @lion/extension judge --hosted https://your-companion.example
```

The launcher opens a disposable browser and the fictional bank. It uses the hosted companion, TruthGuard and OpenAI GPT-6 Luna. No local model, email or family alerts are required. **Allow simulator access**, then open the L.I.O.N. toolbar icon → **Settings → AI demo pass → Allow AI checks**. Enter only the private pass. Keep it off screen. Closing Chrome or reloading the extension clears consent.

**A and B** use local evidence. For a cloud comparison, choose **Reset & start C**, confirm the deposit, then **Bank ledger → Kitchen bills → Review handover payment**. Wait for **Final instalment** in the judge tab, return to the bank and press **Pay**. Expect a stop. Repeat C with **Review delivery payment** and look for **Appliance order**. This separate purchase should pay once. Each ambiguous review can use one shared attempt, even if it times out. Resetting the bank does not restore attempts.

Only categories go to the investigation service. The extension checks the documents and recipient locally. If the service is unavailable, check the original paperwork independently. You can turn off AI to use the local clarification question.

## Full judge walkthrough

Close the previous run. Keep hosted credentials and `.env` files out of the checkout. Start [Ollama](https://ollama.com/) at `127.0.0.1:11434` (`ollama serve` in another terminal if needed). Install the local model once with `ollama pull gemma2:9b`. Run **one** of these:

```sh
# Present it yourself
CIRCLE_DEMO=1 LION_LIVE_OLLAMA=1 pnpm --filter @lion/extension judge

# Time the automated UI walkthrough, then exit
CIRCLE_DEMO=1 LION_LIVE_OLLAMA=1 pnpm --filter @lion/extension judge --rehearse
```

The launcher also starts the [companion and investigation API](apps/companion/CONTEXT.md) on `127.0.0.1:43107` and [simulated Trusted Circle](packages/circle/CONTEXT.md) on `127.0.0.1:43207`. Anyone with local access can use the demo accounts. Email and push end in local substitutes. The AI check uses real local inference. No cloud key is needed.

**Presenting:**

1. Grant simulator access, then open the L.I.O.N. toolbar icon → **Settings → Allow AI checks**.
2. In the senior tab choose **Use senior@example.test → Agree and invite**. In the companion choose **Use contact@example.test → Agree and accept**. Refresh the senior tab after acceptance and stay signed in. This extension must see the accepted pairing before a cancellation to alert that contact.
3. Start a stopwatch at **Reset & start A**. Repeat A and B as above. Then **Reset & start C**, confirm the deposit and choose **Bank ledger → Kitchen bills → Review delivery payment → Pay**. The review shows a payment reference. The agent selects the delivery note to find the corresponding invoice. Show the judge’s **Appliance order** check.
4. Refresh the contact’s inbox → **I’ve seen this**. Stop when the senior refreshes and sees **Acknowledged** for A.

**Automated:** `--rehearse` handles these choices in its own headless profile, holds the warning for 12 seconds and checks all three statements. It measures A through acknowledgement, excluding setup. See the [2:55 presentation plan](apps/extension/entrypoints/judge/CONTEXT.md#practice-sequence) and [measured results and limits](docs/verification.md). Human timing and comprehension remain untested.

## Run the Chrome extension

For a manual install without the launcher, run `pnpm build`. Start `pnpm --filter @lion/demo dev` and `pnpm --filter @lion/companion dev --hostname localhost` in separate terminals.

1. In a separate Chrome profile, open `chrome://extensions`, enable **Developer mode**, choose **Load unpacked** and select `apps/extension/.output/chrome-mv3`.
2. Open `http://localhost:4173/`. Try **Ask L.I.O.N.** for a one-time check or **Settings → Allow site access** for ongoing checks. Choose **简体中文** for Mandarin. For the judge, copy the extension ID into `chrome-extension://<id>/judge.html`.
3. At `http://localhost:3000/`, paste “To claim CDC Vouchers, send your bank details.” and choose **Ask L.I.O.N.**, or choose a fictional screenshot. **I’ve been scammed** opens `/recovery`. Stop each server with Ctrl+C.

## Architecture and checks

- [Chrome MV3](apps/extension/CONTEXT.md) uses WXT, React and Dexie/IndexedDB. Local rules compare confirmed commitments with observed actions. The [simulator](apps/demo/CONTEXT.md) independently counts transfers.
- [Next.js companion](apps/companion/CONTEXT.md) checks submitted text, links and screenshots locally. [TruthGuard](packages/truthguard/CONTEXT.md) checks public Singapore guidance. With consent, the [investigation API](packages/investigation/CONTEXT.md) sends limited categories through the Vercel AI SDK to select a read-only check.
- [Trusted Circle](packages/circle/CONTEXT.md) requires mutual consent. The demo runs the [Postgres access policies](supabase/CONTEXT.md) in PGlite with simulated sign-in. Hosted Supabase, Web Push and Resend require separate deployment and verification. Contacts can acknowledge a limited alert; they cannot approve a payment.

Run `pnpm build`, `pnpm typecheck`, `pnpm test` and `python3 -I _tools/links.py` in order. See the [verification guide](docs/verification.md) for optional suites, findings and untested integrations. The link checker carries its [own MIT licence](_tools/ICM-LICENSE).

[Product brief](docs/product/overview.md) · [Singapore cases](docs/product/singapore.md) · [Vocabulary](GLOSSARY.md) · [Agent guide](AGENTS.md) · [Build tickets](https://github.com/Ayushjain8541/L.I.O.N.AI/issues)
