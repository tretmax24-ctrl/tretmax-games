# RBAC + Matchup Engine Implementation Plan

Date: 2026-11-22
Spec: `docs/superpowers/specs/2026-11-22-rbac-matchup-design.md`

## Execution rules

- TDD: each task starts with a failing test, then minimal implementation.
- Frequent commits: one commit per task.
- No new runtime dependencies, no payments, no money tables.
- Mock mode stays default. Existing routes remain valid (legacy routes become aliases).
- Continuous motion only via `transform`/`opacity`; no `transition-all`.

---

## Task 1 — RBAC core (pure logic)

**Files**
- Add `src/lib/rbac.ts`
- Add `src/test/rbac.test.ts`

**Symbols in `src/lib/rbac.ts`**
```ts
export type AccountRole = 'visitor' | 'player' | 'staff' | 'owner'
export type StaffRole = 'tournament_manager' | 'match_referee' | 'finance_officer'
export type TeamRole = 'captain' | 'member'
export type RoleCategory =
  | 'owner' | 'tournament_manager' | 'match_referee' | 'finance_officer'
  | 'team_captain' | 'player' | 'visitor'
export type Permission =
  | 'admin.view' | 'admin.tournaments.manage' | 'admin.players.manage'
  | 'admin.matches.manage' | 'admin.matches.referee' | 'admin.matches.checkin'
  | 'admin.finance.view' | 'admin.content.manage' | 'admin.staff.manage'
  | 'admin.settings.manage' | 'team.manage' | 'match.checkin'
  | 'match.submitResult' | 'public.view'
export type AdminModule =
  | 'overview' | 'tournaments' | 'players' | 'matches'
  | 'finance' | 'content' | 'staff' | 'settings'
export interface StaffAssignment { userId: string; role: StaffRole; tournamentId?: string; createdAt: string }
export interface TeamMembership { teamId: string; playerId: string; role: TeamRole }
export interface AccessContext {
  accountRole: AccountRole
  playerId: string | null
  staffAssignments: StaffAssignment[]
  teamMemberships: TeamMembership[]
}
export const roleMeta: Record<RoleCategory, {
  label: string; shortLabel: string; description: string; accessLevel: string; tone: string
}>
export function roleCategories(context: AccessContext): RoleCategory[]
export function primaryRole(context: AccessContext): RoleCategory
export function hasPermission(context: AccessContext, permission: Permission, scope?: { tournamentId?: string }): boolean
export function adminModulesFor(context: AccessContext): AdminModule[]
export function permissionsFor(role: RoleCategory): Permission[]
```

**Behavior**
- Legacy `admin` and `owner` auth roles both map to the `owner` role category ("Owner / Super Admin").
- `visitor` when there is no signed-in player.
- Staff assignments add their category; tournament-scoped assignments only grant scoped permissions.
- `team_captain` when any membership has role `captain`; signed-in users are also `player`.
- `adminModulesFor`: owner gets all 8; tournament manager gets overview/tournaments/players/matches; referee gets overview/matches; finance officer gets overview/finance; others get none.
- `hasPermission` honors tournament scope for staff and denies `admin.staff.manage` to non-owners.

**Tests** cover every category, scoped vs unscoped staff, denied escalations, module lists.

---

## Task 2 — Matchup + access types

**Files**
- Edit `src/types/index.ts`
- Edit `src/data/repository.ts` (add method signatures only)
- Edit `src/lib/query.ts` (add query keys: `matches`, `match`, `staffAssignments`)

**Add types**
```ts
export type MatchStatus =
  | 'scheduled' | 'check-in' | 'in-progress' | 'result-submitted'
  | 'under-review' | 'completed' | 'cancelled' | 'disputed' | 'forfeited'
export interface MatchParticipant { id: string; label: string; seed: number; isTeam: boolean }
export interface Match {
  id: string; tournamentId: string; tournamentTitle: string; gameId: GameId
  round: number; position: number
  a: MatchParticipant | null; b: MatchParticipant | null
  matchType: 'solo' | 'team'; scheduledAt: string; status: MatchStatus
  scoreA?: number; scoreB?: number; winnerId?: string
  refereeId?: string; resultEvidence?: string; resultNote?: string; verifiedAt?: string
  checkedInA?: boolean; checkedInB?: boolean; submittedBy?: string
}
export interface SubmitMatchResultInput {
  scoreA: number; scoreB: number; evidence: string; submittedBy: string
}
```
Re-export `StaffAssignment`, `TeamMembership`, `RoleCategory` from RBAC in `src/types/index.ts` so repositories do not import from `lib/` directly.

**Repository additions** (signatures, implementations in Task 5):
`getMatches`, `getMatch`, `generateMatches`, `checkInMatch`, `startMatch`, `submitMatchResult`, `reviewMatchResult`, `assignReferee`, `setMatchStatus`, `getStaffAssignments`, `setStaffAssignment`, `getTeamMemberships`.

---

## Task 3 — Matchup engine (pure logic)

**Files**
- Add `src/lib/matchup.ts`
- Add `src/test/matchup.test.ts`

**Functions**
```ts
export function generateSingleElimination(input: {
  tournamentId: string; tournamentTitle: string; gameId: GameId
  participants: MatchParticipant[]; scheduledAt: string; matchType: 'solo' | 'team'
}): Match[]
export function advanceWinners(matches: Match[]): Match[]
export function toBracketMatch(match: Match): BracketMatch
export function canTransition(match: Match, action: MatchAction): boolean
export type MatchAction =
  | { type: 'check-in'; participantId: string }
  | { type: 'start' }
  | { type: 'submit-result' }
  | { type: 'review' }
  | { type: 'dispute' }
  | { type: 'forfeit'; participantId: string }
  | { type: 'cancel' }
```

**Behavior**
- Bracket size is next power of two (min 2); unpaired top seeds receive byes marked `completed` with the bye player as winner.
- All rounds are created up front with `null` slots for not-yet-known winners; `advanceWinners` fills them from completed matches and propagates byes.
- Lifecycle guards: check-in only from `scheduled`; start only when both participants present and checked in (or byes); submit only from `in-progress`; review only from `result-submitted`/`under-review`; dispute only after submission; cancel/forfeit from any active state.
- `toBracketMatch` maps the full `Match` onto the existing read model so current bracket UI stays compatible.

---

## Task 4 — Access context wiring

**Files**
- Edit `src/lib/authAdapter.ts`: `AuthRole` stays `'player' | 'admin' | 'owner'`; add `staffRole` to `AuthProfile` (default `null`).
- Edit `src/store/useAuth.ts`: add `demoRole: RoleCategory` (mock-only) with `setDemoRole`; `signInAsDemoAdmin` sets `demoRole: 'owner'`; persist and hydrate it; reject `setDemoRole` in Supabase mode.
- Add `src/lib/access.ts` with `useAccess(): AccessContext` combining auth state, staff assignments query and team memberships query; in mock mode `demoRole` overrides the synthesized context.
- Edit `src/app/RequireAdmin.tsx`: use `hasPermission(context, 'admin.view')` instead of the hardcoded role check; keep the existing loading/session/unauthenticated states and demo CTA.
- Edit `src/test/auth-store.test.ts` for the new field and simulator guard.
- Add `src/test/access.test.tsx` for hook-derived contexts.

---

## Task 5 — Repository implementations

**Files**
- Edit `src/data/mockRepository.ts`: add `matches`, `staffAssignments`, `teamMemberships`, `bracketPatches` to persisted state; implement all new methods; every mutation appends `AuditEntry` via `pushAudit`; `reviewMatchResult` approval sets winner/verifiedAt and calls `advanceWinners`; update `hydrateTournaments` to apply `bracketPatches`.
- Add matchup fixtures to `src/data/fixtures/admin.ts` (sample matches for an existing single-elimination tournament).
- Edit `src/data/supabaseRepository.ts`: implement new methods against `matches`, `staff_assignments`, `team_members` tables; map rows to/from domain types.
- Add `supabase/migrations/0007_rbac_matchups.sql`: `matches`, `staff_assignments` tables, scoped staff policies, `is_tournament_manager`/`is_match_referee`/`can_manage_staff` helpers, audit trigger, indexes with `if not exists`.
- Edit `src/test/migration-sql.test.ts` to assert the new migration and its RLS helpers.
- Add `src/test/matchup-repository.test.ts` (mock persistence, lifecycle guards, audit, bracket patch) and extend `src/test/supabase-repository.test.ts` with injected-client cases for `getMatches` and `setStaffAssignment`.

---

## Task 6 — Admin shell + role-aware modules

**Files**
- Edit `src/components/admin/AdminRail.tsx`: export `adminModules` with 8 module links; keep legacy links (`results`, `disputes`, `audit`) in a separated group; accept a `visibleModules` prop and hide unauthorized links.
- Edit `src/pages/admin/AdminPage.tsx`: pass role-visible modules to the rail; add routes for `matches`, `staff`, `finance`, `content`, `settings`; preserve all legacy routes; show the current role badge.
- Edit `src/test/admin-routing.test.tsx`, `src/test/adminCommandCenter.test.tsx`, `src/test/adminOperationsScreens.test.tsx` for the rail changes.
- Edit `e2e/design.spec.ts`: update rail assertions for the module layout; keep the Activity log assertion by pointing at the legacy group.
- Regenerate `admin-overview` visual baselines in mock mode.

---

## Task 7 — Matches module UI

**Files**
- Add `src/pages/admin/MatchesScreen.tsx`: tournament selector, generate bracket action, status filter, match cards showing participants/score/status/referee/evidence, check-in, referee assignment, result submission, review approve/reject, dispute/forfeit/cancel controls, audit note.
- Add `src/components/matches/MatchCard.tsx` shared by the admin screen and the public bracket view.
- Edit `src/pages/TournamentsPage.tsx`: `BracketView` prefers generated matches via `repository.getMatches(tournament.id)` and falls back to the existing fixture bracket; visitors get read-only status/results.
- Add query keys/invalidations through `src/pages/admin/useAdminInvalidate.ts`.
- Add `src/test/matchesScreen.test.tsx` and an E2E case for generate → check-in → submit → referee approve → bracket progression.

---

## Task 8 — Staff, Finance, Content, Settings modules

**Files**
- Add `src/pages/admin/StaffScreen.tsx`: role category catalogue from `roleMeta`, assignment table, add/remove assignment (mock; owner-only), current access summary, demo role simulator.
- Add `src/pages/admin/FinanceScreen.tsx`: read-only entry-fee/prize-pool configuration table with a clear "money movement disabled" banner; finance-officer access note.
- Add `src/pages/admin/ContentScreen.tsx`: read-only announcements derived from notifications; publishing explicitly deferred.
- Add `src/pages/admin/SettingsScreen.tsx`: data source, RBAC enforcement mode, permission reference, link to activity log.
- Add `src/test/adminModules.test.tsx` covering role-gated module visibility and read-only banners.

---

## Task 9 — Public role/permissions visibility

**Files**
- Edit `src/components/layout/AppShell.tsx`: account menu shows the current role category and a mock-mode "Preview role" selector for owners.
- Edit `src/pages/ProfilePage.tsx`: show role, access level and permissions for the signed-in user.
- Add tests in `src/test/roleVisibility.test.tsx`.

---

## Task 10 — Docs, full verification, commit

**Files**
- Update `docs/known-unfinished.md`, `docs/deployment.md`, `README.md` with RBAC/matchup status and the still-paused money seam.
- Run: `npm test`, `npm run typecheck`, `npm run build`, mock `npx playwright test`, `npm audit --omit=dev`, `git diff --check`.
- Regenerate visual baselines only if the rail/shell changes require it.
- Commit each task locally; fast-forward `C:\Users\USER\Documents\Default Project` at the end. No push, no PR.
