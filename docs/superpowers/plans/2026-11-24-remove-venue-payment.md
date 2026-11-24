# Remove Pay-at-Venue and Add Demo Mobile Money Deposit Prompt

> For agentic workers: use subagent-driven-development. Every behavior change is RED → GREEN.

**Goal:** Make paid registration wallet-only with a demo MTN/Airtel deposit prompt for insufficient balance, and fully remove pay-at-venue/on-spot behavior.

**Spec:** `docs/superpowers/specs/2026-11-24-remove-venue-payment-design.md`

## Global Constraints

- `PAYMENTS_ENABLED=false`; no provider SDK, secret, webhook, network money call, payout, refund, KYC, money table, migration, repository money method, or new runtime dependency.
- No auth/RBAC/route gate change; no role escalation; no emoji; no remote asset.
- Preserve ARIA live regions, keyboard navigation, data hooks, responsive layout, and existing self-hosted assets.
- No push, PR, merge, deploy, tag, or release. `C:\Users\USER\Documents\Default Project` is untouched.

## Task 1 — Remove on-spot settlement from ledger and wallet UI

**Files:** `src/lib/demoPayments.ts`, `src/pages/WalletPage.tsx`, `src/pages/admin/FinanceScreen.tsx`, `src/test/demoPayments.test.ts`, `src/test/walletPage.test.tsx`, `src/test/adminOperationsScreens.test.tsx`.

- [ ] Write failing tests proving on-spot is rejected/uncreatable, legacy on-spot rows normalise to `prepaid`, all `entry_fee` rows debit, and wallet/finance render signed amounts with no `Due at venue` copy.
- [ ] Implement: `DemoTransactionSettlement` collapses to `'prepaid'`; remove `on_spot` validation/business branch; `isDebit` includes all `entry_fee`; normalize stored `on_spot` to `'prepaid'`; remove neutral due-row UI.
- [ ] Run targeted RED → GREEN, then `npm test`, `npm run typecheck`, `npm run build`, `git diff --check`. Commit `refactor: remove on-spot settlement from demo ledger`.

## Task 2 — Replace pay-at-venue with demo MTN/Airtel deposit prompt

**Files:** `src/pages/TournamentsPage.tsx`, `src/test/tournamentEntryFeeUi.test.tsx`, `e2e/design.spec.ts`.

- [ ] Write failing tests: no venue button; insufficient balance shows MTN + Airtel demo deposit buttons; each credits exact shortfall with provider label and does not register; after deposit the player can pay and register; registration failure leaves no debit; existing prepaid/zero-balance/visitor/free assertions updated.
- [ ] Implement: single `payEntryFee` mutation with prepaid-only debit-before-register; add deposit mutation that credits `entryFee - wallet.balance` via `simulateTransaction({ type: 'deposit', ... })` with provider-scoped label; show prompt with both provider buttons and clear demo status copy; keep `data-entry-fee-status`, `role=status|alert`, `aria-live=polite`, `View demo wallet` link.
- [ ] Update `e2e/design.spec.ts`: delete venue scenario; add insufficient-balance → Airtel demo deposit → pay → registered case; keep scoped wallet seeding.
- [ ] Run targeted RED → GREEN, then `npm test`, `npm run typecheck`, `npm run build`, `git diff --check`. Commit `feat: prompt demo mobile money deposit when wallet is short`.

## Task 3 — Docs sync and final verification

**Files:** `README.md`, `docs/setup.md`, `docs/architecture.md`, `docs/deployment.md`, `docs/money-integration-handoff.md`, `docs/known-unfinished.md`, SDD ledger only.

- [ ] Remove pay-at-venue/due-row claims; document wallet-only prepaid registration and the demo MTN/Airtel deposit prompt; preserve `PAYMENTS_ENABLED=false` and deferred scope.
- [ ] Controller runs full gate: `npm test`, typecheck, build, both diff checks, `npm audit --omit=dev`, full local Playwright. Final whole-range review before completion.
- [ ] Commit docs `docs: sync wallet-only entry fee flow`.
