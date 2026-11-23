# Money integration handoff

**Status: PAUSED — intentionally not implemented.** The application is feature-complete for the
free-entry release. Real-money collection and payouts are the next separately approved phase and
must not be enabled in this build.

This document is the handoff seam. It records exactly what exists today, where a future money
adapter plugs in, and the gates that must be cleared before any money code is written.

## Why it is paused

- `SPEC-001` §2 classifies live MTN/Airtel/card collection, wallet top-ups, paid entry confirmation,
  refunds and payouts as **R25 — won't have in the initial free-entry release**.
- `SPEC-001` §1 requires financial architecture to be prepared but real money processing disabled
  until providers, verification, reconciliation, compliance and operational controls are completed.
- The owner instruction for this repository is explicit: **no payments, wallets, ledgers, transaction
  tables, or payment secrets**. Nothing in this build violates that boundary.

## What exists today

| Concern | Current state | Location |
|---|---|---|
| Entry fees / prize pools | Descriptive configuration only; never charged | `src/data/fixtures/tournaments.ts`, `src/types/index.ts` |
| Currency formatting | Read-only `formatCurrency` helper, default `UGX` | `src/lib/utils.ts` |
| Paid-event disclosure | “Entry fees are recorded against the event. No charges are made in this workspace.” | `src/pages/TournamentsPage.tsx` |
| Admin disclosure | “Fees and prize pools are descriptive only.” | `src/pages/admin/TournamentsScreen.tsx`, `src/pages/admin/OverviewScreen.tsx` |
| Read-only disclosure | “Read-only in this release” on finance and content; the shell names the active data source without a sample-data banner | `src/pages/admin/FinanceScreen.tsx`, `src/pages/admin/ContentScreen.tsx`, `src/components/layout/AppShell.tsx` |
| Environment contract | Only the Supabase publishable key is read; no payment credential is accepted | `README.md`, `src/lib/supabase.ts`, `src/test/env-contract.test.ts` |
| Data contract | `Repository` has no finance method; no money table exists in local or Supabase mode | `src/data/repository.ts`, `supabase/` |

There is **no** wallet UI, payment intent, ledger, payout, refund, or transaction table in this
repository. Do not add one until the release gate below is signed off.

## Integration seam (when approved)

1. **Schema first, in a reviewed migration.** Add `payment_intents`, `ledger_transactions`,
   `ledger_lines`, and `payout_requests` with integer UGX amounts, idempotency keys, append-only
   postings, and server-enforced balance checks. Never store floating-point money.
2. **Server authority.** All collection, confirmation, refund and payout mutations run in validated
   `SECURITY DEFINER` RPCs (or reviewed Edge Functions) with explicit grants, empty search path,
   caller validation and append-only audit events. The client never grants authority.
3. **Provider adapters.** MTN Mobile Money, Airtel Money and card adapters live behind one
   server-side interface with idempotency, retry deduplication, webhook signature verification, and
   reconciliation against ledger postings. Provider secrets stay server-side, never in `VITE_*`.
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
- Do not add money columns to `tournaments` or any existing table.
- Do not change the local-workspace default or make any screen require a payment provider.
- Do not present donation, tip, top-up, withdrawal or payout UI.
- Do not replace the descriptive entry-fee/prize-pool copy with live balances.

## Sign-off

This repository is handed off **feature-complete for the free-entry release and waiting for money
integration**. No further product work is pending in this phase.
