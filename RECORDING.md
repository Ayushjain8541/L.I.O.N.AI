# Recording L.I.O.N.

Use fictional data only. Record the browser window, including the tab changes. Keep the terminal, pass, clipboard and personal notifications out of the shot.

## Before you record

1. On your laptop, extract the project ZIP or open a clean clone. Use [Node.js 24 LTS](https://nodejs.org/) with npm. Open a terminal in the folder containing `demo.mjs` and run `node demo.mjs`. The first run needs internet for packages and Chrome for Testing. Keep the terminal running.
2. In the new Chrome window, choose **Allow simulator access** and approve Chrome's prompt. This covers all HTTP ports on the displayed loopback host in the disposable profile. Keep **Memory** on and the judge tab open.
3. Rehearse **A** and **B** as often as you like. Both use local evidence. To start completely fresh, close that Chrome window and run the command again.
4. For the optional live comparison, before recording, open **AI settings** in the judge tab. Paste the team's private **recording pass** into the masked field and choose **Allow AI checks**. Once **Turn off AI checks** appears, choose **Close this tab**. Confirm the judge shows **AI enabled**. Verifying the pass spends no model call. Never paste it into a chat, terminal, repository or webpage.

## Suggested take

| Shot | Actions | Narration cue |
| --- | --- | --- |
| A · 0:00–0:45 | **Reset & start A** → pay the S$4,600 deposit → **Yes, same company** → **Open mail** → **Open my bank** → **Pay S$18,400**. Pause on the warning. Open **Why?** | “Madam Lim agreed to pay the same contractor. Three weeks later, the amount is right, but the bank is about to pay a different company.” |
| Evidence · 0:45–1:05 | Switch to the judge tab. Show **Different company**, zero transfer requests, zero debits and **S$50,000**. **View bank ledger** opens the independent statement. Close the statement. Return to the warning and choose **Leave payment**. | “The extension remembered her choice on this device. The simulated bank received no transfer.” |
| B · 1:05–1:40 | In the judge tab, **Reset & start B**. Confirm the new deposit and repeat the same mail and Pay steps. Show **Same company**, one request, one debit and **S$31,600**. | “The final bank screen is identical. This time she originally chose that company, so her payment goes through.” |
| C · optional | **Reset & start C** → pay the deposit → **Yes, same company** → **Bank ledger** → **Kitchen bills** → **Review delivery payment**. Switch to the judge and wait for **Appliance order × 1**. Return to the bank and press **Pay**. Show **Separate order** and one debit. | “Two bills have the same price. AI suggested checking the delivery note. The extension checked the invoices and seller locally.” |

Each ambiguous review in C can consume one shared attempt as soon as it opens, even if it times out. Avoid refreshing. Resetting the simulator leaves the cloud quota unchanged. If AI is off, C can ask a clarification question. If the judge shows **Unavailable**, use A and B for the take and skip the live AI claim.

## Reset or troubleshoot

- Start each take from the judge's **Reset & start** button. Close any leftover confirmation or extra review tabs first. Reset clears the project, simulated ledger and current measurements. Relaunch to clear the entire temporary profile, including the pass.
- If the browser is missing, check `node -v` and `npm -v`, then run `node demo.mjs --check`. On Linux, follow Playwright's system library instructions if prompted. For a visible recording, run `node demo.mjs` on a desktop with a graphical session.
- If the pass is rejected, use the recording pass with `node demo.mjs` from this branch. The original presenter's unpacked extension uses a different pass. A and B still work.
- This demonstration covers the supported simulator form. It makes no real payment and cannot establish protection on real banking sites.

## Showing the background checks with AI off

Grant simulator access, then open **View bank ledger**. Return to the judge tab while the ledger is open. **Monitor connected** means the extension received a response from a page in this simulator. Close the ledger to see the connected page count return to zero. Page scans count the initial page inspection and grouped changes. They reset on navigation and do not measure threats, AI calls or successful interventions.

For C without AI, open **Review delivery payment** and wait for the question about the final renovation payment. Choose **No, it’s for appliances** for this fictional delivery order. Once the question closes, choose **Pay S$18,400**. Show **Separate order**, one debit and **S$31,600**. Explain that the senior clarified the purpose and the extension checked it against the order locally. Only describe a model selecting evidence if you have separately demonstrated that with consent and a recorded model call.

The recording build leaves Trusted Circle off. Label any separate local pairing footage as simulated. Never show a real pass in a recording.
