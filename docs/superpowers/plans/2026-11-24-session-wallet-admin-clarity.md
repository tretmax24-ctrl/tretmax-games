# Session, Demo Wallet and Admin Access Clarity Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make sign-in failures explicit, scope the demo wallet to the signed-in player, add demo pay-at-venue registration, and make legitimate admin access discoverable without weakening authorization.

**Architecture:** Auth store hardening stays in the adapter/store layer. Demo payments remain a browser-local module with per-player keys and an explicit settlement flag; the repository and database are untouched. UI changes reuse existing primitives, badges, and query hooks.

**Tech Stack:** TypeScript, React 18, Vite, Zustand, TanStack Query, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-11-24-session-wallet-admin-clarity-design.md`

## Global Constraints

- `PAYMENTS_ENABLED` stays hard-coded `false`; no environment switch.
- No provider SDK, secret, webhook, payout, refund, money table, network money call, privileged finance action, or migration.
- No new runtime dependency.
- No client-side admin escalation control, seeded credential in product UI, service-role key, or RLS relaxation.
- Preserve existing routes, auth/RBAC gates, keyboard navigation, ARIA live regions, ARIA labels, `data-*` hooks, responsive layouts, reduced-motion behavior, and no-emoji/self-hosted-asset rules.
- Do not push, create a PR, merge, rebase, reset, deploy, tag, or release.
- Do not move `C:\Users\USER\Documents\Default Project`; the live dev server already serves the worktree.
- Every behavior change follows RED → GREEN. Docs-only changes are exempt from TDD.

## Review Focus

- A Supabase user with a valid session but no `profiles.player_id` must see an error, not a silent bounce — Task 1 tests.
- A slow `getUser()` or auth listener must not clear a newer sign-in — Task 1 tests.
- Two players on one browser must not share demo balances — Task 2 and Task 3 tests.
- A zero-balance player must be able to register with pay-at-venue, without a debit or a stale due row — Task 4 tests.
- An authorized staff-assigned admin must see the same admin dashboard link as an owner, and an unauthorized user must still be denied — Task 5 tests.

---

### Task 1: Harden Supabase sign-in and session races

**Files:**
- Modify: `src/lib/authAdapter.ts`
- Modify: `src/store/useAuth.ts`
- Modify: `src/lib/query.ts` (only if a safe query-client accessor is needed; prefer importing the existing `queryClient`)
- Modify: `src/app/RequireAuth.tsx` (surface `authError` from session restoration)
- Test: `src/test/auth-adapter.test.ts`
- Test: `src/test/auth-store.test.ts`
- Test: `src/test/requireAuthError.test.tsx`

**Interfaces:**
- Consumes: existing `loadAuthProfile(client, user)`, `signInWithPassword(client, email, password)`, `useAuth` store shape.
- Produces:
  - `loadAuthProfile` rejects with `This account has no player profile. Ask an administrator to restore it before signing in.` when `profileResult.data?.player_id` is null.
  - `signOut()` clears `queryClient` in a `finally` block.
  - A module-scoped `actionEpoch` invalidates stale explicit session actions; a separate `listenerEpoch` coalesces listener callbacks without invalidating the action that caused them.
  - `authError: string | null` surfaces profile-restoration failures from `initialize()` and listener session restoration.

- [ ] **Step 1: Write failing adapter tests**

In `src/test/auth-adapter.test.ts`, add:
- `loadAuthProfile` with `profile: { user_id: 'user-1', player_id: null, ... }` rejects with the exact profile-restoration message.
- `signInWithPassword` with a valid Supabase user but no `profiles` row rejects with the same message.
- Existing sign-up confirmation behavior remains unchanged when no session is returned.

- [ ] **Step 2: Run the adapter tests and verify RED**

Run: `npx vitest run src/test/auth-adapter.test.ts`
Expected: new tests fail on the missing rejection.

- [ ] **Step 3: Implement the adapter guard**

In `loadAuthProfile`, after `throwIfError` calls, throw the exact message when `!profile?.player_id`. Keep `toRole`, email fallback, and `staffRole: null` unchanged. Do not change `signUpWithPassword`'s no-session confirmation branch.

- [ ] **Step 4: Run the adapter tests and verify GREEN**

Run: `npx vitest run src/test/auth-adapter.test.ts`
Expected: PASS.

- [ ] **Step 5: Write failing store tests**

In `src/test/auth-store.test.ts`, add:
- A Supabase-mode test where a slow `getUser()` resolves after a local/new sign-in and must not clear the new session. Use a deferred promise and the existing mocked adapter.
- A listener callback test where a null-session event arrives before a fresh sign-in and its late `set({...emptyAuth})` must not clear the fresh profile.
- A test where `onAuthStateChange()` invokes its callback with `INITIAL_SESSION` during `initialize()`, proving bootstrap still reaches `loading: false`.
- A test where `signInWithPassword()` invokes the registered listener with `SIGNED_IN` before resolving, proving the store has `playerId` when `signIn()` resolves.
- A test that `initialize()` records the exact profile-restoration message in `authError` when `loadAuthProfile` rejects.
- A local `signOut → signIn` round-trip test asserting `role: 'player'` and the rewritten `tretmax:auth:v1`.
- A test that `queryClient.clear()` is called by `signOut()`; spy on the imported client without changing production cache semantics.

In `src/test/requireAuthError.test.tsx`, render `RequireAuth` in Supabase mode with `authError` set and assert the exact message is visible.

- [ ] **Step 6: Run the store tests and verify RED**

Run: `npx vitest run src/test/auth-store.test.ts`
Expected: new tests fail because no epoch guard/cache clear exists.

- [ ] **Step 7: Implement the store hardening**

In `src/store/useAuth.ts`:
- Add module-scoped `actionEpoch` and `listenerEpoch` counters.
- Increment `actionEpoch` at the start of `initialize`, `signIn`, `signUp`, and `signOut` only.
- In each auth listener callback, capture `eventActionEpoch = actionEpoch` and `eventListenerSeq = ++listenerEpoch`; apply listener `set(...)` only when both values are still current.
- Compare only `actionEpoch` after awaits in explicit actions; listener events must never invalidate the action that caused them.
- Add `authError: string | null` to the store, clear it at action starts, and set it from caught profile/session errors in `initialize` and listener callbacks.
- In `signOut`'s `finally`, gate local clearing and `queryClient.clear()` on the captured action epoch, then rethrow remote errors as before.
- Do not change the default local role from `player`.

In `src/app/RequireAuth.tsx`, use `authError` as the session-failed description when present, keeping the Retry button and existing ARIA/role contracts.

- [ ] **Step 8: Run the store tests and verify GREEN**

Run: `npx vitest run src/test/auth-store.test.ts`
Expected: PASS.

- [ ] **Step 9: Run the full unit suite and commit**

Run: `npm test`
Expected: all tests pass.
Commit: `fix: make auth failures visible and session updates current`

---

### Task 2: Make the demo ledger player-scoped and add on-spot settlement

**Files:**
- Modify: `src/lib/demoPayments.ts`
- Test: `src/test/demoPayments.test.ts`

**Interfaces:**
- Consumes: existing `DemoTransaction` and `simulateTransaction` callers.
- Produces:
  - `DEMO_WALLET_STORAGE_KEY = 'tretmax:payments-demo:v1'` (legacy/base key)
  - `demoWalletKey(playerId: string): string`
  - `type DemoTransactionSettlement = 'prepaid' | 'on_spot'`
  - `DemoTransaction` adds `settlement: DemoTransactionSettlement` and `playerId: string`
  - `DemoWallet` adds `playerId: string`
  - `getDemoWallet(playerId: string = 'p_you'): DemoWallet`
  - `getAllDemoWallets(): DemoWallet[]`
  - `simulateTransaction(input, playerId: string = 'p_you'): Promise<DemoTransaction>` where `input.settlement?: DemoTransactionSettlement`
  - `resetDemoWallet(playerId: string = 'p_you'): void`

- [ ] **Step 1: Write failing ledger tests**

In `src/test/demoPayments.test.ts`, add tests proving:
- `getDemoWallet('p_a')` and `getDemoWallet('p_b')` have independent balances and transactions in the same browser.
- A deposit for `p_a` is invisible to `p_b`.
- `getAllDemoWallets()` returns both players' wallets.
- `simulateTransaction({ type: 'entry_fee', amount, label, settlement: 'on_spot' }, playerId)` leaves `balance` unchanged and records `settlement: 'on_spot'`.
- On-spot settlement rejects a non-`entry_fee` type with `On-spot settlement is only valid for entry fees.`
- Prepaid entry fees still debit and record `settlement: 'prepaid'`.
- A legacy `tretmax:payments-demo:v1` wallet is migrated once to `p_you` with normalized `settlement`/`playerId` fields.
- `resetDemoWallet()` clears the legacy key and the default scoped key.
- Existing zero start, debit, validation, malformed storage, and no-`fetch` tests remain.

- [ ] **Step 2: Run the ledger tests and verify RED**

Run: `npx vitest run src/test/demoPayments.test.ts`
Expected: new tests fail because APIs/fields do not exist.

- [ ] **Step 3: Implement the player-scoped ledger**

In `src/lib/demoPayments.ts`:
- Keep `PAYMENTS_ENABLED = false`.
- Add the exported key helpers and extended types above.
- Use `tretmax:payments-demo:v1:<playerId>` for scoped storage.
- Normalize legacy stored rows by defaulting missing `settlement` to `'prepaid'` and missing `playerId` to the requested player.
- Migrate the legacy base key only when the scoped key is absent; remove the legacy key after a successful migration.
- Make `isDebit` true for `withdrawal` and for `entry_fee` only when `settlement !== 'on_spot'`.
- Keep all amount/type validation and the `Insufficient demo balance.` error for debits.
- Make `getAllDemoWallets()` enumerate scoped keys, plus a legacy wallet if one still exists.
- Keep `memoryFallback` behavior, but make it player-aware if retained.
- Never call `fetch`.

- [ ] **Step 4: Run the ledger tests and verify GREEN**

Run: `npx vitest run src/test/demoPayments.test.ts`
Expected: PASS.

- [ ] **Step 5: Run the full unit suite and commit**

Run: `npm test`
Expected: all tests pass.
Commit: `feat: scope demo wallet by player and record pay-at-venue dues`

---

### Task 3: Show the right wallet and ledger state in the UI

**Files:**
- Modify: `src/pages/WalletPage.tsx`
- Modify: `src/pages/admin/FinanceScreen.tsx`
- Test: `src/test/walletPage.test.tsx`
- Test: `src/test/adminOperationsScreens.test.tsx`
- Test: `src/test/walletRoute.test.tsx` (only if route/nav assertions need a copy update)

**Interfaces:**
- Consumes: Task 2's `getDemoWallet(playerId)`, `getAllDemoWallets()`, and `settlement` field.
- Produces:
  - Wallet page reads the signed-in player's wallet.
  - Wallet page and finance ledger render on-spot rows as neutral `Due at venue` entries with no `+`/`−` prefix.
  - Finance ledger aggregates all local demo wallets.

- [ ] **Step 1: Write failing UI tests**

In `src/test/walletPage.test.tsx`:
- Seed wallets for two different players, set `useAuth` to the second player, render, and assert only that player's balance and transactions appear.
- Assert the page explains that the wallet belongs to the signed-in player and stays in this browser.
- Seed an on-spot `entry_fee` row and assert it renders `Due at venue`, the amount without a sign, and no prize-credit status.
- Keep all existing banner, zero-balance, deposit/withdrawal, validation, provider-placeholder, prize-status, and disabled-payments assertions, updating ledger calls to pass the player id.

In `src/test/adminOperationsScreens.test.tsx`:
- Seed two player wallets with different balances and an on-spot row.
- Assert the finance screen shows the combined balance and the on-spot row as a neutral due entry.
- Keep the existing demo banner and no-real-money assertions.

- [ ] **Step 2: Run the UI tests and verify RED**

Run: `npx vitest run src/test/walletPage.test.tsx src/test/adminOperationsScreens.test.tsx`
Expected: new tests fail.

- [ ] **Step 3: Implement the wallet page changes**

In `src/pages/WalletPage.tsx`:
- Read `playerId` and `handle` from `useAuth`; use `playerId ?? 'p_you'` for ledger calls.
- Reload the wallet when `playerId` changes.
- Add concise copy: the balance belongs to the signed-in player, is stored only in this browser, and withdrawal simulation requires a demo balance and performs no payout.
- Pass the player id to `simulateTransaction` and `getDemoWallet`.
- Render `settlement === 'on_spot'` rows with an info-toned `Due at venue` badge and no signed amount.
- Keep the existing `data-demo-prize-status`, live status, alert, and provider-placeholder contracts.

- [ ] **Step 4: Implement the finance screen changes**

In `src/pages/admin/FinanceScreen.tsx`:
- Replace `getDemoWallet()` with `getAllDemoWallets()`.
- Compute the combined balance and a flat transaction list sorted newest first.
- Update the balance label to `Combined demo balance`.
- Render on-spot rows with the same neutral due treatment; keep the demo banner and `data-demo-ledger`/`data-demo-ledger-entry` hooks.

- [ ] **Step 5: Run the UI tests and verify GREEN**

Run: `npx vitest run src/test/walletPage.test.tsx src/test/adminOperationsScreens.test.tsx`
Expected: PASS.

- [ ] **Step 6: Run typecheck and commit**

Run: `npm run typecheck`
Expected: clean.
Commit: `feat: make demo wallet scope and dues legible`

---

### Task 4: Add pay-at-venue registration for paid events

**Files:**
- Modify: `src/pages/TournamentsPage.tsx`
- Test: `src/test/tournamentEntryFeeUi.test.tsx`
- Modify: `e2e/design.spec.ts` (seed scoped wallets and add a zero-balance on-spot case)

**Interfaces:**
- Consumes: Task 2 ledger API and existing `repository.registerForTournament(tournamentId, playerId)`.
- Produces:
  - `Pay entry fee (demo)` continues to debit then register.
  - `Register and pay at venue (demo)` registers then records an on-spot due row.
  - The entry panel links to `/wallet`.

- [ ] **Step 1: Write failing component tests**

In `src/test/tournamentEntryFeeUi.test.tsx`, add:
- A zero-balance player can click `Register and pay at venue (demo)`, registration is called with the right player id, balance stays zero, and a single on-spot `entry_fee` row is recorded.
- A failed registration produces no ledger row.
- A `View demo wallet` link points to `/wallet`.
- The existing prepaid, insufficient-balance, already-registered, free-event, and visitor tests are updated to pass the signed-in player id to ledger calls.

- [ ] **Step 2: Run the entry-fee tests and verify RED**

Run: `npx vitest run src/test/tournamentEntryFeeUi.test.tsx`
Expected: new tests fail.

- [ ] **Step 3: Implement the registration mutation**

In `src/pages/TournamentsPage.tsx`:
- Extend `payEntryFee` to accept `{ settlement: 'prepaid' | 'on_spot' }`.
- For `prepaid`, keep the current order: simulate a prepaid debit, then register.
- For `on_spot`, register first, then simulate an on-spot `entry_fee` row with the tournament title in the label. Never debit.
- Use `playerId!` for both repository and ledger calls.
- In `onSuccess`, use the mutation variables to show either `Entry fee recorded (demo). Registration confirmed.` or `Registration confirmed. Entry fee is due at venue (demo).`
- Keep `data-entry-fee-status`, `role="status"`, and `aria-live="polite"`.

- [ ] **Step 4: Implement the paid-event controls**

In the paid-event branch:
- Keep `Pay entry fee (demo)` as the primary control.
- Add `Register and pay at venue (demo)` as a secondary control.
- Add a `View demo wallet` link to `/wallet`.
- Update the explanatory copy so players understand that pay-now uses the demo balance and pay-at-venue records a due row only; no real charge occurs.

- [ ] **Step 5: Run the entry-fee tests and verify GREEN**

Run: `npx vitest run src/test/tournamentEntryFeeUi.test.tsx`
Expected: PASS.

- [ ] **Step 6: Update the E2E scenario**

In `e2e/design.spec.ts`:
- Replace legacy demo-wallet seeding with the scoped key for the seeded player.
- Add or adapt a zero-balance case that clicks `Register and pay at venue (demo)` and asserts registration without a debit.
- Keep existing responsive, axe, and visual route coverage; do not regenerate baselines unless a committed baseline route necessarily changes.

- [ ] **Step 7: Run full unit tests and commit**

Run: `npm test`
Expected: all tests pass.
Commit: `feat: allow demo pay-at-venue registration`

---

### Task 5: Make admin access discoverable without widening it

**Files:**
- Modify: `src/components/layout/AppShell.tsx`
- Modify: `src/pages/DashboardPage.tsx`
- Modify: `src/pages/HelpPage.tsx`
- Modify: `src/app/RequireAdmin.tsx`
- Modify: `src/pages/AuthPage.tsx` (local workspace note only)
- Test: `src/test/roleVisibility.test.tsx`
- Test: `src/test/protectedFlows.test.tsx`
- Test: `src/test/adminModules.test.tsx` or a new focused test if needed
- Baseline: `e2e/visual.spec.ts-snapshots/{auth,help,admin-overview}-*-win32.png` (only if the deliberate copy/label changes make them fail; regenerate deliberately, never blanket-update)

**Interfaces:**
- Consumes: existing `useAccess()`, `hasPermission(access, 'admin.view')`, and `useAuth()`.
- Produces:
  - Header and account menu use the same permission gate and label `Admin dashboard`.
  - Authorized admins see a dashboard link on `/dashboard`.
  - Help and denied-access copy explain local role reset and Supabase server assignment.

- [ ] **Step 1: Write failing visibility tests**

Add tests proving:
- A staff-assigned admin sees `Admin dashboard` in both header and account menu.
- An owner sees the same label in both places.
- A plain player sees neither link.
- A signed-out state does not show the header admin link even if stale assignments remain in cache.
- `/dashboard` shows an admin link only when `admin.view` is granted.
- Update existing tests that assert the old `Command center`/`Operations console` label.

- [ ] **Step 2: Run the visibility tests and verify RED**

Run: `npx vitest run src/test/roleVisibility.test.tsx src/test/protectedFlows.test.tsx src/test/adminModules.test.tsx`
Expected: new tests fail.

- [ ] **Step 3: Implement consistent navigation**

In `src/components/layout/AppShell.tsx`:
- Gate the header link on `Boolean(playerId) && hasPermission(access, 'admin.view')`.
- Gate the account-menu link on the same expression instead of raw `role`.
- Label both links `Admin dashboard`.
- Keep `/admin/overview` as the destination.

In `src/pages/DashboardPage.tsx`:
- Import `useAccess`/`hasPermission`.
- Add `Open admin dashboard` link to `/admin/overview` inside the Operations queue panel only when `admin.view` is granted.

- [ ] **Step 4: Implement access guidance copy**

In `src/pages/HelpPage.tsx`:
- Update the operations-access answer: local sign-out resets the role to `player`; to restore an owner session for local testing, set `localStorage['tretmax:auth:v1']` to a JSON object with `role: 'owner'` and reload; Supabase roles are assigned on the server. Avoid the forbidden phrase `demo admin` and do not add a button.

In `src/app/RequireAdmin.tsx`:
- Update denied copy to say that local sessions reset to `player` after sign-out and Supabase roles are server-assigned, with no escalation path in the app.

In `src/pages/AuthPage.tsx`:
- Add one local-workspace sentence: signing out resets operations access to player access.

- [ ] **Step 5: Run the visibility tests and verify GREEN**

Run: `npx vitest run src/test/roleVisibility.test.tsx src/test/protectedFlows.test.tsx src/test/adminModules.test.tsx`
Expected: PASS.

- [ ] **Step 6: Run typecheck and commit**

Run: `npm run typecheck`
Expected: clean.
Commit: `fix: make admin dashboard access understandable`

---

### Task 6: Sync documentation and run final verification

**Files:**
- Modify: `README.md`
- Modify: `docs/setup.md`
- Modify: `docs/architecture.md`
- Modify: `docs/deployment.md`
- Modify: `docs/money-integration-handoff.md`
- Modify: `docs/known-unfinished.md`
- Modify: `.superpowers/sdd/tretmax-session-wallet-admin-clarity/progress.md` (ledger only)

**Interfaces:**
- Consumes: shipped behavior from Tasks 1–5.
- Produces: accurate docs and a recorded final verification result.

- [ ] **Step 1: Update docs**

Document:
- Per-player demo wallet key and legacy migration.
- Pay-now and pay-at-venue demo settlement semantics.
- Withdrawal remains a local debit with no payout.
- Supabase profile requirement and role reset after local sign-out.
- Admin dashboard discovery and local recovery note.
- Explicitly preserve the existing deferred scope and `PAYMENTS_ENABLED=false`.

- [ ] **Step 2: Run self-review checks**

- Grep for stale claims: global/shared demo wallet, deposit required for every paid event, real payments enabled, one-click admin bypass, and “feature complete”.
- Confirm no emoji, remote asset, new dependency, migration, or served-checkout change.

- [ ] **Step 3: Run the full verification gate**

Run in order:
- `npm test`
- `npm run typecheck`
- `npm run build`
- `git diff --check`
- `git diff --check e491cdc..HEAD`
- `npm audit --omit=dev`
- `cmd /c "set VITE_DATA_SOURCE=local && npx playwright test --config=playwright.debug.config.ts --reporter=line"`

Expected: all pass; existing jsdom/chunk-size advisories are advisory only.

- [ ] **Step 4: Commit and record evidence**

Commit: `docs: sync session, demo wallet and admin access behavior`
Record exact results, final SHA, and remaining deferred items in the ledger.

- [ ] **Step 5: Final scoped review**

Dispatch a fresh reviewer against this plan and the final diff range. Resolve any Critical/Important findings with the same fix/review loop before declaring completion.
