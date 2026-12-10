# Session, Demo Wallet and Admin Access Clarity Design

**Date:** 2026-11-24

## Intent

A player reported that signing out and back in seemed to fail, that the wallet was hard to find and unclear, that a deposit appeared to be required before entry, and that the admin dashboard disappeared. The fixes must make the local demo coherent without turning the demo into a real payments product or weakening authorization.

## What is already known

- Local sign-in always creates a `player` session; signing out clears any `admin`/`owner` role. This is intentional fail-closed behavior, but the recovery path is undocumented in the product.
- Supabase sign-in can succeed while `profiles.player_id` is missing. The app then immediately shows the sign-in screen again with no error.
- The demo wallet is one browser-global `localStorage` object with no player identity. Every signed-in player sees the same balance.
- Paid registration currently debits the demo wallet first and blocks a zero-balance player, with no alternative settlement state.
- The live Vite server is already rooted in the updated worktree; the separate `Default Project` checkout is 21 commits behind but is not the running app.

## Goals

- Make sign-in failures visible and actionable, and prevent stale session checks from overwriting a newer sign-in.
- Scope the demo wallet to the signed-in player while keeping all money state browser-local and mock-only.
- Let a zero-balance player register for a paid event through a clearly labelled pay-at-venue demo path, while preserving the existing pay-now path.
- Make authorized admins able to find the admin dashboard, and explain why local roles reset after sign-out without adding a product role-escalation control.
- Keep accessibility, responsive layout, self-hosted assets, and existing route/hook contracts intact.

## Non-goals

- No real deposits, withdrawals, payouts, refunds, provider SDK, secret, webhook, network money call, or database money table.
- No change to `PAYMENTS_ENABLED`; it stays hard-coded `false`.
- No client-side admin escalation button, seeded credential in product UI, service-role key, or relaxed RLS.
- No server-side payment state or registration schema change.
- No visual-baseline regeneration unless a required layout change makes it unavoidable.
- No push, PR, merge, deploy, tag, or release.

## Approaches considered

1. **Keep one global wallet, add only a pay-at-venue button.** Cheapest, but players would still share balances and the wallet would remain unaccountable. Rejected.
2. **Namespace the demo wallet by player and add an on-spot settlement flag to the demo ledger.** Fixes identity, explains counting, and supports both prepaid and pay-at-venue registration without touching the repository or database. Chosen.
3. **Add a real payment provider and server-side settlement.** Out of scope and explicitly forbidden for this release. Rejected.

## Chosen design

### Auth

- `loadAuthProfile` throws an actionable error when a Supabase user has no `profiles` row or no `player_id`.
- A monotonic auth epoch invalidates older `initialize()` and listener results after a newer sign-in, sign-up, or sign-out.
- Sign-out clears the React Query cache so a different account cannot briefly see cached account-scoped data.
- Local sign-out followed by sign-in still resets the role to `player`; this is documented in help and setup copy.

### Demo wallet

- Storage is keyed per player: `tretmax:payments-demo:v1:<playerId>`, with the legacy `tretmax:payments-demo:v1` migrated once to `p_you`.
- `DemoWallet` carries `playerId`. `DemoTransaction` carries `playerId` and `settlement: 'prepaid' | 'on_spot'`.
- Deposits and prizes credit. Withdrawals and prepaid entry fees debit. An `entry_fee` with `settlement: 'on_spot'` records a due row without changing the balance.
- `getAllDemoWallets()` lets the admin finance screen aggregate all local demo wallets and transactions.
- Wallet and finance screens render on-spot rows neutrally as “Due at venue”, with no plus/minus sign and no false prize status.

### Registration

- Paid events keep the existing `Pay entry fee (demo)` control for prepaid registration.
- A second control, `Register and pay at venue (demo)`, registers first and then records an on-spot due row. A failed registration leaves no due row.
- The entry panel links to the demo wallet and explains that the two options are demo settlements only.

### Admin access

- Header and account-menu links use the same derived admin permission and the same “Admin dashboard” label.
- The player dashboard shows an authorized admin link in its operations panel.
- Help and the denied-admin screen explain that Supabase roles come from the server and that a local session role must be reset in browser storage after sign-out; no product control performs the reset.

## Constraints

- TypeScript, React 18, Vite, Zustand, TanStack Query, Vitest, Playwright.
- No new runtime dependency.
- No emoji; keep existing self-hosted fonts and assets.
- Preserve keyboard navigation, ARIA live regions, reduced-motion behavior, and responsive layouts.
- Keep `data-*` hooks currently used by tests unless a test is deliberately updated in the same task.
- Every behavior change gets a failing test first.

## Success criteria

- A Supabase account without a profile row sees an explicit error instead of being bounced back to sign-in.
- A stale session check cannot clear a fresh sign-in.
- Two players in one browser have separate demo balances and ledgers.
- A zero-balance player can register for a paid event via pay-at-venue, with an unchanged balance and a neutral due row.
- An authorized admin can reach `/admin/overview` from the header, account menu, and player dashboard.
- `npm test`, typecheck, build, both diff checks, audit, and full Playwright all pass.
