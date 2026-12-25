<p align="center">
  <img src="apps/extension/assets/icon.svg" width="88" height="88" alt="">
</p>

<h1 align="center">L.I.O.N.</h1>

<p align="center"><strong>Catch a change of payee before the money leaves.</strong></p>

<p align="center">
  L.I.O.N. (Local Intelligent Online Navigator) helps Singaporeans aged 60 and above stay independent online.
  It remembers <em>who you meant to pay</em> and checks <em>who will actually receive the money</em>.
</p>

<p align="center">
  <strong>
    <a href="#try-the-demo">Try the demo</a> ·
    <a href="#quickstart">Run locally</a> ·
    <a href="#read-the-ledger">Read the ledger</a> ·
    <a href="https://l-i-o-n-ai.vercel.app">Open the companion</a> ·
    <a href="RECORDING.md">Record a walkthrough</a>
  </strong>
</p>

<p align="center">
  <a href="#quickstart"><img alt="Node.js 24 LTS" src="https://img.shields.io/badge/Node.js-24_LTS-417E38?style=flat-square&amp;logo=nodedotjs&amp;logoColor=white"></a>
  <a href="#run-the-chrome-extension"><img alt="Chrome Manifest V3" src="https://img.shields.io/badge/Chrome-Manifest_V3-4285F4?style=flat-square&amp;logo=googlechrome&amp;logoColor=white"></a>
  <a href="#try-the-demo"><img alt="Status: Demo" src="https://img.shields.io/badge/Status-Demo-147D64?style=flat-square"></a>
</p>

---

## Try the demo

Three weeks ago, Madam Lim paid a deposit to **Kampong Oak Interiors**. Today her bank shows **Kampong Oaks Interiors** for the final **S$18,400** payment. One extra letter. A different registered company.

L.I.O.N. stops the transfer. Now change only the company on the original deposit receipt and try again. The **same bank screen** leads to a different outcome.

Run this from a [downloaded and extracted copy](https://github.com/Ayushjain8541/L.I.O.N.AI/archive/refs/heads/main.zip) with [Node.js 24 LTS](https://nodejs.org/) and npm. The first run downloads dependencies and Chrome for Testing. Both comparisons work without an account, API key or local model.

```sh
node demo.mjs
```

Choose **Allow simulator access** in the judge tab and accept Chrome’s prompt. Keep the terminal open.

1. **Stop the diversion.** Choose **Reset & start A** → pay the S$4,600 deposit → **Yes, same company** → **Open mail** → **Open my bank** → **Pay S$18,400**. Open **Why?** to compare the two company numbers.
2. **Check the bank.** Return to the judge tab and choose **View bank ledger**. Verify zero transfer requests and zero debits. Close the ledger, return to the warning and choose **Leave payment**.
3. **Change the history.** Choose **Reset & start B** and repeat the payment steps. This time the recipient matches the company Madam Lim confirmed. The bank receives one transfer.

<details>
<summary>Record the demo or check setup without a visible browser</summary>

Follow the [recording guide](RECORDING.md) for narration, timing and resets. Run `node demo.mjs --check` to verify startup, the portable extension ID and the AI settings screen without making a model call. For a recording, run `node demo.mjs` on a desktop with a graphical session.

Each **Reset & start** clears the simulated ledger, this project and the current measurements. Close extra receipt, confirmation or review tabs first. Keep the judge tab open to preserve earlier rows. Close Chrome or press <kbd>Ctrl</kbd> + <kbd>C</kbd> and relaunch for a fresh temporary profile.

</details>

## How it works

1. **Remember the agreement.** When Madam Lim confirms the deposit, the [Chrome extension](apps/extension/CONTEXT.md) saves the contractor’s registered business number and the expected final payment on her device.
2. **Link the payment to the right bill.** The extension compares the project, amount and invoice. If two purchases fit, it can ask a short question or, with consent, let AI select a document to check.
3. **Check the recipient.** Local rules compare the bank’s payee with the confirmed contractor. If the linked instalment goes to a different business, L.I.O.N. cancels the supported submission and directs Madam Lim to the phone number on her original contract.

The same idea applies to [selling an S$80 bicycle](docs/product/singapore.md#carousell-an-s80-bicycle). A seller expects to receive money. When the next screen says **Send S$80**, L.I.O.N. asks whether the transfer belongs to that sale. It could be a refund or an unrelated payment.

## Quickstart

**Requirements:** Node.js 24 LTS with npm and a desktop environment. The launcher uses pnpm 10.34.10 to install dependencies and sets up Chrome for Testing. If you already downloaded the ZIP, skip the Git commands.

```sh
git clone https://github.com/Ayushjain8541/L.I.O.N.AI.git
cd L.I.O.N.AI
node demo.mjs
```

The launcher opens a temporary Chrome profile with the extension installed and starts the [fictional bank](apps/demo/CONTEXT.md) on loopback. For Mandarin, choose **Settings → 简体中文** in the extension and reload the judge tab before starting.

### Hosted AI demo

In **Run C**, a renovation instalment and an appliance order cost exactly the same amount. The question is which document links the bank reference to the purchase.

1. **Enable AI before recording.** Open **AI settings** in the judge tab, enter the private recording pass and choose **Allow AI checks**. Close the settings tab and check that the judge shows **AI enabled**.
2. **Open the two bills.** Choose **Reset & start C**, pay and confirm the deposit, then choose **Bank ledger → Kitchen bills → Review delivery payment**.
3. **Inspect the check.** Wait for **Appliance order × 1** in the judge tab. Return to the bank and press **Pay**. The delivery note links the payment to a separate seller. Repeat C with **Review handover payment** to see the final instalment comparison instead.

> [!IMPORTANT]
> Keep the pass off camera and out of chat, terminal commands and source files. Verifying it is free. Opening an ambiguous review can use one shared attempt, even on timeout. Resetting the bank leaves the quota unchanged. If AI is unavailable, use A and B for the recording.

<details>
<summary>Use your own hosted companion</summary>

Follow the [deployment guide](packages/investigation/CONTEXT.md#hosted-demo) to configure the authorised extension ID, private pass and shared quota. From a checkout with dependencies installed, substitute your trusted HTTPS origin:

```sh
pnpm --filter @lion/extension judge --hosted https://your-companion.example
```

This launches the simulator with hosted TruthGuard and OpenAI GPT-6 Luna. The portable recording build uses a separate extension ID and pass. Both installations share the quota on the same deployment.

</details>

### Try it in Chrome

For local development, use pnpm 10.34.10 in a POSIX shell. You can substitute `npx --yes pnpm@10.34.10` for `pnpm`. Keep hosted credentials and `.env` files outside the checkout.

```sh
pnpm install --frozen-lockfile
pnpm --filter @lion/extension exec playwright install chromium --no-shell
pnpm --filter @lion/extension judge
```

This starts the bank and extension with AI off. Choose one of the following setups if you need the companion, a local model or simulated family alerts.

#### Run the Chrome extension

<details>
<summary>Load an unpacked build and run the companion locally</summary>

Run `pnpm build`, then start `pnpm --filter @lion/demo dev` and `pnpm --filter @lion/companion dev --hostname localhost` in separate terminals.

1. In a separate Chrome profile, open `chrome://extensions`, enable **Developer mode**, choose **Load unpacked** and select `apps/extension/.output/chrome-mv3`.
2. Visit `http://localhost:4173/`. Choose **Ask L.I.O.N.** for a one-time check or **Settings → Allow site access** for ongoing checks. To open the judge, put the extension ID in `chrome-extension://<id>/judge.html`.
3. Open `http://localhost:3000/` for the companion. Stop each server with <kbd>Ctrl</kbd> + <kbd>C</kbd>.

On a site with ongoing access, select **Leo** to see the domain and monitoring status. **Page summary** describes the type of information a visible field requests. **Ask L.I.O.N.** opens the Chrome popup. You can drag Leo, move him with the arrow keys when focused, or press Escape to close the menu. Turn off site access in Settings to stop monitoring.

To test missing evidence, confirm the deposit in A and open `/review` in another tab on the same simulator. Without the invoice link, the extension asks you to verify the company independently. Dismissing the guidance cannot send money. A fresh **Pay** is required.

</details>

#### Full judge walkthrough

<details>
<summary>Run local Ollama with simulated Trusted Circle</summary>

Close the previous run. Start [Ollama](https://ollama.com/) at `127.0.0.1:11434` and install the model once with `ollama pull gemma2:9b`. Choose one command:

```sh
# Present it yourself
CIRCLE_DEMO=1 LION_LIVE_OLLAMA=1 pnpm --filter @lion/extension judge

# Run the timed, headless rehearsal and exit
CIRCLE_DEMO=1 LION_LIVE_OLLAMA=1 pnpm --filter @lion/extension judge --rehearse
```

The companion and investigation API run on `127.0.0.1:43107`, simulated Circle on `127.0.0.1:43207`. Anyone with local access can use the fictional accounts. Email and push go to local substitutes.

1. Grant simulator access. Open the extension → **Settings → Allow AI checks**.
2. In the senior tab, choose **Use senior@example.test → Agree and invite**. In the companion, choose **Use contact@example.test → Agree and accept**. Refresh the senior tab so the extension sees the pairing before cancellation.
3. Run A, B and the delivery review in C. Refresh the contact’s inbox → **I’ve seen this**. Refresh the senior tab to see **Acknowledged** for A.

The automated rehearsal includes a 12-second warning pause and checks all three bank statements. It times A through acknowledgement, excluding setup. See the [presentation plan](apps/extension/entrypoints/judge/CONTEXT.md#practice-sequence).

</details>

## Read the ledger

The judge tab shows which checks ran. The bank ledger independently counts transfer requests and debits. Each run starts with **S$50,000** after the deposit.

| Run | What the evidence shows | Requests | Debits | Balance |
| --- | --- | ---: | ---: | ---: |
| **A · Diverted instalment** | The payee differs from the confirmed contractor. L.I.O.N. stopped the payment. | 0 | 0 | S$50,000 |
| **B · Matching instalment** | The recipient matches the deposit. | 1 | 1 | S$31,600 |
| **C · Appliance delivery** | The delivery note matches a separate order and seller. | 1 | 1 | S$31,600 |

For A, check both the **Payment stopped** warning and the ledger. A zero on its own could also mean nobody pressed **Pay**. For C, check the selected document before attributing the result to AI.

## Check a message

Open the [companion](https://l-i-o-n-ai.vercel.app) or your [local build](http://localhost:3000/). For a quick check, paste this fictional SMS into **Quick check** and choose **Check now**.

> To claim CDC Vouchers, send your bank details.

Open **Why this result?** to inspect the official guidance. For step-by-step help, use one of the three cards.

| Choose | What to do |
| --- | --- |
| **Check a message or SMS** | Copy a message from WhatsApp, Telegram or SMS. Choose **Paste message** or paste manually, then **Check this message**. |
| **Check a website link** | Copy the address without opening it. A link alone cannot establish that a website is safe. |
| **Check a screenshot or photo** | Choose, paste or drop a PNG, JPEG or WebP up to 12 MB. Review the preview, then choose **Check this image**. |

Use **Larger text** or switch between English and Simplified Chinese. On the result page, **Read advice aloud** uses browser speech support where available. **I think I’ve been scammed** opens the [recovery guide](https://l-i-o-n-ai.vercel.app/recovery) without asking for an account.

The [companion](apps/companion/CONTEXT.md) processes text and images locally and clears the original after a successful submission. [TruthGuard](packages/truthguard/CONTEXT.md) compares supported CDC and GST requests with official guidance. Only a public scheme identifier is used for a refresh. Leave out passwords, PINs, one-time codes and personal details.

## Data and limits

- **Local memory.** Inspect, correct or forget a commitment in **Settings → Memory**. Saving cancelled payments is optional. It keeps the site, outcome and expiry for up to 30 days. [Data boundary](docs/adr/0001-local-memory.md)
- **Optional AI.** With consent, the [investigation service](packages/investigation/CONTEXT.md) receives categories such as `handover` or `delivery`. Names, amounts, account details, messages and screenshots stay on the device. The model cannot approve payments, change a saved recipient or trigger an alert. [Decision authority](docs/adr/0002-decision-authority.md)
- **Trusted Circle.** After both people agree, a [trusted contact](packages/circle/CONTEXT.md) can acknowledge a limited alert. The recording launcher leaves family alerts and email off.
- **Coverage.** The extension needs site access and a confirmed commitment to stop the supported simulated transfer. Chrome’s simulator grant covers all HTTP ports on that loopback host. Other submission paths can bypass interception. Use fictional data only. These tests establish no protection on real banking sites.

<details>
<summary>Run the verification suites</summary>

Run these in order after installing dependencies. Builds replace generated outputs.

```sh
pnpm build
pnpm typecheck
pnpm test
python3 -I _tools/links.py
```

The [verification guide](docs/verification.md) covers controlled and live tests, known bypasses and outstanding human testing. The [link checker licence](_tools/ICM-LICENSE) applies to that tool.

</details>

---

[Product brief](docs/product/overview.md) · [Singapore cases](docs/product/singapore.md) · [Recording guide](RECORDING.md) · [Verification results](docs/verification.md)
