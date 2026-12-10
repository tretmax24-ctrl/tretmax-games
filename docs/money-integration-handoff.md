# Money integration handoff

**Status: PAUSED — intentionally not implemented.** The free-entry baseline is complete; the
current post-MVP phase still has deferred scope listed in [known-unfinished.md](known-unfinished.md).
Real-money collection and payouts are the next separately approved phase and must not be enabled in
this build.

This document is the handoff seam. It records exactly what exists today, where a future money
adapter plugs in, and the gates that must be cleared before any money code is written.

## Why it is paused

- `SPEC-001` §2 classifies live MTN/Airtel/card collection, wallet top-ups, paid entry confirmation,
  refunds and payouts as **R25 — won't have in the initial free-entry release**.
- `SPEC-001` §1 requires financial architecture to be prepared but real money processing disabled
  until providers, verification, reconciliation, compliance and operational controls are completed.
- The owner instruction for this repository is explicit: **no live payments, real money tables,
  provider connections or payment secrets**. The only wallet/ledger code is a browser-local demo
  shell with `PAYMENTS_ENABLED = false`; nothing in this build violates that boundary.

## What exists today

| Concern | Current state | Location |
|---|---|---|
| Entry fees / prize pools | Descriptive configuration only; never charged by a provider | `src/data/fixtures/tournaments.ts`, `src/types/index.ts` |
| Currency formatting | Read-only `formatCurrency` helper, default `UGX` (the wallet renders zero as `UGX 0` itself) | `src/lib/utils.ts`, `src/pages/WalletPage.tsx` |
| Paid-event disclosure | “Pay entry fee (demo) uses your demo wallet. Demo deposits are simulated locally. No real charge is made and no payment provider is connected.” Paid events have one registration action, `Pay entry fee (demo)`, which debits the signed-in player's demo balance before registering; insufficient balance blocks registration. A low-balance entry panel offers demo-only `MTN Mobile Money` and `Airtel Money` buttons that credit exactly the shortfall in the local ledger and leave registration pending. A registration failure after a successful debit keeps the local debit (no rollback). The panel links to `/wallet` | `src/pages/TournamentsPage.tsx`, `src/lib/demoPayments.ts` |
| Admin disclosure | “Fees and prize pools are descriptive only.” | `src/pages/admin/TournamentsScreen.tsx`, `src/pages/admin/OverviewScreen.tsx` |
| Demo wallet route | Signed-in `/wallet` for the signed-in player's browser-local wallet (`tretmax:payments-demo:v1:<playerId>`; legacy `tretmax:payments-demo:v1` migrates once to `p_you`) with deposit/withdrawal simulation — withdrawal is a local debit with no payout — display-only `MTN Mobile Money — coming soon` / `Airtel Money — coming soon` text, a hard-coded `PAYMENTS_ENABLED = false` note and a prize-credit status derived from local ledger history. Banner: “Demo only — no money moves. No payment provider is connected.” The tournament entry deposit prompt is separate new UI with working local demo buttons; it does not turn these placeholders into provider connections. | `src/pages/WalletPage.tsx`, `src/lib/demoPayments.ts`, `src/test/walletPage.test.tsx`, `src/test/walletRoute.test.tsx` |
| Demo finance ledger | Read-only `Demo ledger` on `/admin/finance`: combined balance across all local demo wallets and the six newest mock transactions, all shown with signed amounts; no provider, payout or real balance. Rows stored with legacy settlement values are read as `prepaid`, and displayed balances do not include any historical amount that was never debited | `src/pages/admin/FinanceScreen.tsx`, `src/test/adminOperationsScreens.test.tsx` |
| Read-only disclosure | “Read-only in this release” on content; the shell names the active data source without a sample-data banner | `src/pages/admin/ContentScreen.tsx`, `src/components/layout/AppShell.tsx` |
| Environment contract | Only the Supabase publishable key is read; no payment credential is accepted and no env flag can enable payments | `README.md`, `src/lib/supabase.ts`, `src/test/env-contract.test.ts` |
| Data contract | `Repository` has no money/provider method. The demo ledger is per-player `localStorage` state, not a Supabase table. No payment tables, money columns or provider SDK exist in local or Supabase mode | `src/data/repository.ts`, `src/lib/demoPayments.ts`, `supabase/` |

The wallet, wallet-only demo entry-fee settlement, prize-credit status and finance demo ledger are a
**demo shell only**. There is no payment intent, real ledger, payout, refund, provider connection or
transaction table in this repository. The demo deposit buttons credit only the local browser ledger;
no webhook, secret, SDK or network call is involved. The type-only `payout-config` approval action is
a placeholder with no UI. Do not add real money machinery until the release gate below is signed off.

## Integration seam (when approved)

1. **Schema first, in a reviewed migration.** Add `payment_intents`, `ledger_transactions`,
   `ledger_lines`, and `payout_requests` with integer UGX amounts, idempotency keys, append-only
   postings, and server-enforced balance checks. Never store floating-point money.
2. **Server authority.** All collection, confirmation, refund and payout mutations run in validated
   `SECURITY DEFINER` RPCs (or reviewed Edge Functions) with explicit grants, empty search path,
   caller validation and append-only audit events. The client never grants authority.
3. **Provider adapters (future only).** MTN Mobile Money, Airtel Money and card adapters would live
   behind one server-side interface with idempotency, retry deduplication, webhook signature
   verification, and reconciliation against ledger postings. The shipped tournament deposit buttons
   and `/wallet` placeholders are local demo UI only; no provider adapter exists. Provider secrets
   stay server-side, never in `VITE_*`.
4. **Client seam.** Extend `Repository` with a small, read-mostly finance surface (intent status,
   prize award status). Keep the existing UI untouched except for the disclosure strings listed
   above; the local workspace must continue to run with zero network and zero money movement.
5. **Operations.** Financial review, reconciliation queue, refund approval, payout approval and
   immutable audit export belong in a future protected admin area, separate from the current
   competition-control operations console.
6. **Release gate.** Do not enable until all of the following are true:
   - providers contracted and credentials provisioned server-side;
   - KYC/AML, tax and consumer-protection review completed for Uganda;
   - ledger reconciliation and dispute/refund runbooks tested;
   - server-side idempotency and replay tests passing;
   - RLS/RBAC and least-privilege grants reviewed;
   - backup/restore and immutable audit verification passing;
   - explicit owner sign-off recorded.

## Non-goals for this phase

- Do not introduce a runtime dependency for a payment SDK.
- Do not add money columns to `tournaments` or any existing table (existing whole-`bigint` UGX fee/pool fields are descriptive config).
- Do not change the local-workspace default or make any screen require a payment provider.
- Do not present **live** donation, tip, top-up, withdrawal or payout UI. The existing wallet simulation and tournament entry deposit prompt are explicitly labelled demo, persist only in per-player browser storage, and perform no provider charge or payout.
- Do not replace the descriptive entry-fee/prize-pool copy with live balances. The `Demo ledger`, `Prize credited (demo)` status and all demo wallet rows are mock reflections of that local ledger, not real balances, receivables or transfers. Rows stored with older settlement values are read as `prepaid`; no displayed balance includes a historical amount that was never debited.
- Do not add a provider connection, webhook, secret, payout/refund flow or privileged Auth/Finance action to the demo shell.

## Sign-off

This repository is handed off with the post-MVP competition surfaces implemented and the money
integration gate still **PAUSED**. Deferred product work (scheduler, Storage upload, privacy/terms
pages, automated anti-cheat, evidence upload, chat/push/email, alternate brackets and manual WCAG
audit) is listed in [known-unfinished.md](known-unfinished.md); none of it implies live money.
