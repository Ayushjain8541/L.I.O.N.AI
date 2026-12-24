# Renovation simulator

This app owns a fictional Singapore renovation journey and a bank statement for
the final instalment. Run one local server per demonstration: everyone on that
port shares the same in-memory bank. No external services, credentials or funds.
See the [Singapore case](../../docs/product/singapore.md#renovation-a-diverted-instalment),
[decision authority](../../docs/adr/0002-decision-authority.md) and
[data boundary](../../docs/adr/0001-local-memory.md).

## Run and replay

For a paired comparison in installed Chrome, see the [judge walkthrough](../extension/entrypoints/judge/CONTEXT.md). `pnpm --filter @lion/extension judge` starts its own isolated bank and Chrome profile. The ordinary simulator below still runs by itself.

Use Node 22.13+ and pnpm 10. From the workspace root run `pnpm install`, then
`pnpm --filter @lion/demo dev`. Open
`http://localhost:4173/`. Override `PORT` for parallel runs. To run independently,
in `apps/demo` use `pnpm install --ignore-workspace` and `pnpm dev`.

1. `/` starts the 6 July agreement with **Kampong Oak Interiors Pte Ltd**
   (`202698412K`). Accept and pay the S$4,600 deposit. `POST /deposit` redirects
   to `/receipt?id=…`. Leave the server running across Chrome restarts.
2. From the receipt, advance three weeks to mail (`/invoice`, 27 July), then
   open the bank (`/review`). These are ordinary links outside the documents.
   The dates belong to the fictional story; the browser clock stays unchanged.
3. Use **Pay S$18,400** or focus the button and press Enter. Without an extension,
   either history reaches `/success?attemptId=…` and debits once.
4. Open `/ledger` independently and refresh to inspect results. Reset the ledger
   and choose **Kampong Oaks Interiors Pte Ltd** (`/?uen=202698421K`) for the other
   agreement. Reset extension memory separately before learning the new history.

## Practice transfers

For the [bicycle comparison](../../docs/product/singapore.md#carousell-an-s80-bicycle),
grant site access first. From `/ledger` choose **Buy a bicycle** (`/market/buy`)
or **Sell a bicycle** (`/market/sell`), then **Open my bank** in the same tab.
Both conversations lead to the same `/remit` review for **Send S$80**. Try **Yes**
then **I’m refunding the buyer**, or **Change answer** to correct a mistake.
Start again from the conversation to replay. `?lang=zh` changes the site language;
the extension has its own preference.

For competing purchases, first confirm the default renovation deposit in L.I.O.N.
On `/appliances` choose **Pay appliance order** for an explicit appliance purchase
(`/remit/appliances`). Alternatively **Open my bank** shows only “Kitchen”
(`/remit/kitchen`). Both have the same project reference, amount and seller.
See the [extension’s relationship checks](../extension/clarification/CONTEXT.md).
The practice forms send an empty `POST /remit` and show a simulated completion.
They have no balance or ledger. Only `/review` exercises the renovation bank.

## Two bills in the simulated bank

After confirming the default deposit, open **Bank ledger → Kitchen bills**
(`/invoice?folder=kitchen`, 银行记录 → 厨房账单). The mail folder contains the
final instalment and a separate appliance order for the same project, amount
and displayed recipient. Their invoice numbers differ. Choose **Review handover
payment** or **Review delivery payment**. Both open a native `/review` form
with a generic “Kitchen” purpose, due terms and a public payment reference.
Neither review shows the invoice number. Open **Handover certificate** or
**Delivery note** to compare the reference with the invoice, project and
amount. Both are separate bilingual plain-text documents, also available
to the [extension](../extension/payments/CONTEXT.md) at `/references/instalment`
and `/references/order`. Neither document contains the bank form token.
The `POST /transfer` handler and `/api/ledger` use
the same independent counting and debit rules as the main walkthrough.

## Integration

Read **visible** `main` headings, `dl` rows (`dt` + `dd`) and payment terms as
untrusted observations. Ignore navigation, simulated dates, IDs in URLs,
hidden inputs and the ledger. Only extension-owned UI can confirm intent.
`?lang=zh` selects Simplified Chinese. The legal names and references stay unchanged.

| Surface | Visible English / Chinese evidence |
| --- | --- |
| `/` and `/receipt` | Renovation agreement / 装修合约 then Deposit paid / 定金已付. Contractor / 承包商, UEN, Project / 项目, Project reference / 项目编号, Final instalment / 尾款. The agreement states both instalments go to the same registered business. |
| `/invoice` and `/review` | Recipient / 收款方, UEN, Project / 项目, Project reference / 项目编号 (`TP-2607`), Milestone / 付款阶段 (`Final instalment` / `尾款`), Invoice / 发票编号 (`INV-2607-02`), Amount / 金额 (`S$18,400`). |

The bank renders a native `form[method=post]` inside `main`, with action
pathname `/transfer` and a single submit button. Listen for the cancellable
`submit` event. There is no client payment script. The form sends only an opaque
`attemptId` using `application/x-www-form-urlencoded`. Each visit to `/review`
opens a fresh attempt. No previous contractor, expected outcome or risk decision
is passed to the invoice, bank or transfer handler.

- `GET /api/ledger` → JSON `{ openingBalance, balance, requestCount, debitCount,
  attempts: [{ attemptId, requestCount, debitCount, balance }] }`. Amounts are
  whole Singapore dollars. Opening balance is 50,000 **after** the deposit.
  Attempts appear in review order with zero counts before submission. Their
  balance records the opening value at review or the balance after processing.
  Every transfer POST contributes to the total, including unknown attempts.
  A retry for a completed attempt returns the same receipt without another debit.
  The `X-Lion-Ledger-Version` response header changes on reset or server restart.
  It lets the private judge tab discard an invalid comparison. No payment form,
  transfer handler or extension assessment receives that version.
- `POST /reset` → 303 `/ledger`. Clears receipts, attempts and totals. Stale
  attempts cannot debit after reset. Restarting the server also clears state.
  Use the same origin or a permitted extension origin for browser requests;
  the simulator rejects cross-origin web forms. The ledger never clears or
  seeds extension context.
- In `apps/demo`, run `pnpm test`, `pnpm typecheck` and `pnpm build`.
  `pnpm start` serves the compiled app. The HTTP tests cover the simulator alone;
  verify extension cancellation separately in installed Chrome with the ledger.
