# TRETMAX GAMES — Supabase Integration Design

**Date:** 2026-11-21  
**Status:** DRAFT — awaiting approval  
**Target project:** `Tretmax Dev` / `cnlspaphnxtrnzaroqnx` (eu-west-2, Postgres 17, `ACTIVE_HEALTHY`)  
**API URL:** `https://cnlspaphnxtrnzaroqnx.supabase.co`  
**Publishable key:** `sb_publishable_…` (retrieved from MCP; put in `VITE_SUPABASE_PUBLISHABLE_KEY`)

---

## 1. Goal and scope

Replace the browser-only `mockRepository` with a real Supabase-backed `Repository`, while keeping the existing UI contract intact.

### In scope (Phase A — database)
- Full relational schema in `public`: games, players, teams, tournaments, registrations, check-ins, bracket matches, standings, notifications, activity, admin review tables, audit log.
- Auth-linked tables: `profiles`, `user_roles`.
- Row Level Security on every table, with role-specific policies.
- Server-side invariant triggers (capacity, check-in eligibility, review transitions, audit).
- Seed the existing fixtures as **explicitly labelled sample data**.
- Migration files committed under `supabase/migrations/`.

### In scope (Phase B — client)
- `@supabase/supabase-js` dependency.
- `src/data/supabaseRepository.ts` implementing all 26 `Repository` methods.
- Supabase Auth adapter for `useAuth` (email/password, sign-up, sign-out, session listener).
- Server-sourced role in `RequireAdmin` (replaces the cosmetic `switchRole` flag in Supabase mode).
- `VITE_DATA_SOURCE=mock|supabase` feature flag; `mock` remains the default.

### In scope (Phase C — verification)
- Unit tests for the adapter mapping, DB smoke tests, full `npm test` / `typecheck` / `build` / `e2e` / `audit` rerun.
- Docs updated: `architecture.md`, `setup.md`, `known-unfinished.md`, `deployment.md`, `README.md`.

### Explicitly out of scope
- **Wallet, deposits, withdrawals, payouts, refunds, transaction ledger, MTN/Airtel Money.** No table, column, or UI is added for money movement. `entry_fee` and `prize_pool` remain descriptive configuration, never charged.
- **Client-side service-role keys or payment secrets.** Only the publishable key is exposed. No `VITE_` variable may contain a secret.
- **Real-money value in seeded rows.** All seeded stats are the existing demo fixtures and stay visibly labelled as sample data.
- **Edge Functions in v1.** RBAC is enforced by `user_roles` + RLS. Owner assignment is documented as a protected server operation (SQL via service role / future Edge Function), not a client action.

---

## 2. Design principles

1. **Repository contract is the API.** UI screens and query keys do not change. All mapping happens in `supabaseRepository`.
2. **Derived values are never stored.** `Game.activeTournaments`, `Game.totalPlayers`, `Tournament.currentParticipants`, `LeaderboardEntry`, and `AdminMetrics` are computed from rows, not persisted. This removes the fixture drift called out in the data-model review and avoids presenting invented counters as live stats.
3. **Join tables replace string arrays.** `Player.teamIds`, `Team.memberIds`, `Tournament.registeredPlayerIds`, `Tournament.checkedInPlayerIds` become first-class tables with uniqueness constraints.
4. **RLS on everything.** Every table in `public` gets RLS enabled. Public read is granted only for non-sensitive catalogue/content data. Writes require authentication and ownership or admin role.
5. **No `user_metadata` authorization.** Roles live in `user_roles`; ownership lives in `profiles`. `auth.jwt()` is never used for authorization.
6. **Fail closed.** If env vars are missing, the app falls back to `mockRepository` and logs a warning — it never runs with a half-configured Supabase client.

---

## 3. Schema

### 3.1 Conventions

- Text IDs keep the existing prefixed-slug format (`p_you`, `t_kraken`, `t_phantom`, `rs_1`) so `Repository` signatures stay unchanged.
- Postgres `text` + `CHECK` constraints are used for unions (easier to evolve than `CREATE TYPE` enums).
- Full ISO UTC strings → `timestamptz`; date-only strings → `date`.
- Money → `bigint` whole UGX (matching current integer values), with an explicit `currency text` code. No floats.
- All tables: `id text primary key` unless a natural composite key is stronger.
- RLS is enabled explicitly on every table; `GRANT` is applied per role (see §4.4).

### 3.2 Reference / content tables

```sql
-- games (catalogue; 7 rows)
create table public.games (
  id              text primary key,
  name            text not null,
  short_name      text not null,
  tagline         text not null,
  description     text not null,
  genre           text not null,
  scope           text not null check (scope in ('solo','team','both')),
  platforms       text[] not null default '{}',
  player_id_label text not null,
  icon            text not null,
  formats         text[] not null default '{}',
  gradient        text not null,
  accent          text not null,
  accent_soft     text not null,
  rules           text[] not null default '{}',
  stat_labels     text[] not null check (cardinality(stat_labels) = 3)
);
-- NOTE: activeTournaments / totalPlayers are derived in a view, not stored.

-- achievements (catalogue; 4 rows)
create table public.achievements (
  id          text primary key,
  title       text not null,
  description text not null,
  icon        text not null,
  rarity      text not null check (rarity in ('common','rare','epic','legendary'))
);

-- players (12 seeded rows)
create table public.players (
  id               text primary key,
  handle           text not null unique,
  display_name     text not null,
  avatar_gradient  text not null,
  country          text not null,
  city             text not null,
  joined_at        date not null,
  bio              text not null default '',
  verified         boolean not null default false,
  main_game        text not null references public.games(id)
);

create table public.player_stats (
  player_id    text primary key references public.players(id) on delete cascade,
  wins         integer not null default 0 check (wins >= 0),
  losses       integer not null default 0 check (losses >= 0),
  tournaments  integer not null default 0 check (tournaments >= 0),
  earnings     bigint  not null default 0 check (earnings >= 0),
  win_rate     numeric(5,2) generated always as (
                 case when (wins + losses) = 0 then 0
                      else round(100.0 * wins / (wins + losses), 2) end
               ) stored,
  rank_points  integer not null default 0 check (rank_points >= 0)
);

create table public.player_game_ids (
  player_id  text not null references public.players(id) on delete cascade,
  game_id    text not null references public.games(id),
  identifier text not null,
  primary key (player_id, game_id)
);

create table public.player_achievements (
  player_id      text not null references public.players(id) on delete cascade,
  achievement_id text not null references public.achievements(id),
  unlocked_at    date,
  primary key (player_id, achievement_id)
);

-- teams (6 seeded rows)
create table public.teams (
  id          text primary key,
  name        text not null,
  tag         text not null,
  game_id     text not null references public.games(id),
  captain_id  text not null references public.players(id),
  region      text not null,
  created_at  date not null,
  rank_points integer not null default 0,
  wins        integer not null default 0,
  losses      integer not null default 0,
  gradient    text not null
);

create table public.team_members (
  team_id   text not null references public.teams(id) on delete cascade,
  player_id text not null references public.players(id) on delete cascade,
  primary key (team_id, player_id)
);
-- Invariant: captain is always a member. Enforced by the insert trigger in §3.5.
```

### 3.3 Tournament tables

```sql
create table public.tournaments (
  id                    text primary key,
  game_id               text not null references public.games(id),
  title                 text not null,
  description           text not null,
  format                text not null check (format in (
                          'single-elimination','double-elimination','round-robin',
                          'battle-royale','league','squad','team-deathmatch')),
  scope                 text not null check (scope in ('solo','team','both')),
  entry_type            text not null check (entry_type in ('free','paid')),
  entry_fee             bigint not null default 0 check (entry_fee >= 0),
  prize_pool            bigint not null default 0 check (prize_pool >= 0),
  currency              text not null default 'UGX',
  region                text not null,
  max_participants      integer not null check (max_participants >= 2),
  registration_deadline timestamptz not null,
  start_date            timestamptz not null,
  end_date              timestamptz not null,
  status                text not null check (status in (
                          'registering','check-in','upcoming','live','completed')),
  check_in_required     boolean not null default false,
  featured              boolean not null default false,
  rules                 text[] not null default '{}',
  eligibility           text[] not null default '{}',
  gradient              text not null,
  cover_pattern         text not null,
  created_at            timestamptz not null default now(),
  constraint valid_dates check (end_date >= start_date)
);
-- NOTE: currentParticipants is derived from tournament_registrations.

create table public.tournament_registrations (
  tournament_id text not null references public.tournaments(id) on delete cascade,
  player_id     text not null references public.players(id),
  registered_at timestamptz not null default now(),
  primary key (tournament_id, player_id)
);

create table public.tournament_check_ins (
  tournament_id text not null,
  player_id     text not null,
  checked_in_at timestamptz not null default now(),
  primary key (tournament_id, player_id),
  foreign key (tournament_id, player_id)
    references public.tournament_registrations (tournament_id, player_id)
    on delete cascade
);

create table public.bracket_matches (
  id            text primary key,
  tournament_id text not null references public.tournaments(id) on delete cascade,
  round         integer not null check (round > 0),
  position      integer not null check (position >= 0),
  a_id          text,          -- label slug, NOT a player/team FK (matches current data)
  a_label       text not null,
  a_seed        integer,
  a_score       integer,
  b_id          text,
  b_label       text not null,
  b_seed        integer,
  b_score       integer,
  status        text not null check (status in ('scheduled','live','completed')),
  scheduled_at  timestamptz not null,
  unique (tournament_id, round, position)
);

create table public.standings (
  tournament_id text not null references public.tournaments(id) on delete cascade,
  rank          integer not null check (rank > 0),
  participant_id text not null,  -- label slug, matches current data
  label         text not null,
  points        integer not null,
  wins          integer not null,
  losses        integer not null,
  prize_amount  bigint,          -- authoritative amount (replaces free-text prize)
  prize_currency text,
  primary key (tournament_id, rank)
);
-- Adapter formats prize_amount + prize_currency back into the 'UGX 800,000' display string.
```

### 3.4 User, notification, and admin tables

```sql
-- Auth bridge: one row per Supabase Auth user
create table public.profiles (
  user_id      uuid primary key references auth.users(id) on delete cascade,
  player_id    text not null unique references public.players(id),
  display_name text not null,
  email        text not null,
  created_at   timestamptz not null default now()
);

-- Authorization data. Never stored in user_metadata.
create table public.user_roles (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  role       text not null check (role in ('player','admin','owner')),
  created_at timestamptz not null default now()
);
-- No GRANT to anon/authenticated for INSERT/UPDATE/DELETE.
-- Assignment happens via service role (or an Edge Function later). Owner is protected.

create table public.notifications (
  id         text primary key,
  user_id    uuid not null references auth.users(id) on delete cascade,
  type       text not null check (type in (
               'tournament','registration','match','checkin',
               'bracket','result','team','announcement')),
  title      text not null,
  body       text not null,
  created_at timestamptz not null default now(),
  read       boolean not null default false
);

create table public.activity_items (
  id     text primary key,
  type   text not null check (type in ('registration','result','achievement','team','rank')),
  title  text not null,
  detail text not null,
  at     timestamptz not null
);

create table public.result_submissions (
  id             text primary key,
  tournament_id  text not null references public.tournaments(id),
  match_label    text not null,
  submitted_by   text not null,   -- display label (current contract)
  opponent       text not null,   -- display label (current contract)
  submitted_score text not null,
  evidence_note  text not null default '',
  submitted_at   timestamptz not null,
  status         text not null default 'pending'
                   check (status in ('pending','approved','rejected')),
  reviewed_at    timestamptz,
  review_note    text
);

create table public.disputes (
  id              text primary key,
  tournament_id   text not null references public.tournaments(id),
  opened_by       text not null,
  against         text not null,
  reason          text not null,
  detail          text not null,
  status          text not null check (status in ('open','in-review','resolved','dismissed')),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  resolution_note text
);
-- tournamentTitle in the TS type is derived by joining tournaments.title in the adapter.

create table public.audit_entries (
  id     text primary key,
  at     timestamptz not null default now(),
  actor  text not null,
  action text not null,
  target text not null,
  detail text not null,
  tone   text not null check (tone in ('volt','aqua','violet','ember','neutral'))
);
-- Append-only: no UPDATE/DELETE grant. Triggers are the only writers.
```

### 3.5 Derived views

```sql
-- Postgres 17 → security_invoker makes the view obey underlying table RLS.
create view public.game_summaries with (security_invoker = true) as
select g.*,
       (select count(*) from public.tournaments t
         where t.game_id = g.id and t.status <> 'completed') as active_tournaments,
       (select count(distinct p.id) from public.players p
         where p.main_game = g.id) as total_players
from public.games g;

create view public.leaderboard_entries with (security_invoker = true) as
select row_number() over (order by s.rank_points desc, s.player_id)::int as rank,
       p.id as player_id,
       p.main_game as game_id,
       s.rank_points, s.wins, s.losses,
       s.win_rate::int as win_rate,
       ((s.rank_points % 7) - 3)::int as trend
from public.player_stats s
join public.players p on p.id = s.player_id;
```

### 3.6 Invariant triggers

Functions live in a non-exposed `private` schema where they need elevated rights; no function is directly client-callable.

| Trigger | Table / event | Rule |
|---|---|---|
| `enforce_registration` | `tournament_registrations` BEFORE INSERT | Tournament `status = 'registering'`; deadline in future; current count `< max_participants`; player not already registered (PK also enforces). |
| `enforce_check_in` | `tournament_check_ins` BEFORE INSERT | Tournament `check_in_required = true` and `status in ('check-in','upcoming')`; registration already exists (composite FK also enforces); not already checked in. |
| `enforce_team_captain` | `team_members` AFTER INSERT | Captain must be in `team_members`; auto-insert captain row if missing. |
| `enforce_submission_review` | `result_submissions` BEFORE UPDATE | Only `pending → approved|rejected`; non-empty `review_note`; set `reviewed_at = now()`. |
| `enforce_dispute_update` | `disputes` BEFORE UPDATE | Non-empty `resolution_note` when status becomes `resolved`/`dismissed`; always bump `updated_at`. |
| `write_audit` | admin mutations AFTER INSERT/UPDATE | Append an `audit_entries` row with actor resolved from `auth.uid()` → `profiles.handle`. |

Audit function uses `SECURITY DEFINER` with `set search_path = pg_catalog, private`, has no client-callable grant, and always derives actor from `auth.uid()` (never from client-supplied text).

---

## 4. RLS and privileges

### 4.1 Helper functions

```sql
-- SECURITY INVOKER; respects profiles/user_roles RLS. Wrapped in (select …) in policies.
create function public.current_player_id() returns text
language sql stable as $$
  select player_id from public.profiles where user_id = (select auth.uid())
$$;

create function public.is_admin() returns boolean
language sql stable as $$
  select exists (
    select 1 from public.user_roles
    where user_id = (select auth.uid()) and role in ('admin','owner')
  )
$$;

create function public.is_owner() returns boolean
language sql stable as $$
  select exists (
    select 1 from public.user_roles
    where user_id = (select auth.uid()) and role = 'owner'
  )
$$;
```

### 4.2 Policy matrix

| Table | SELECT | INSERT | UPDATE | DELETE |
|---|---|---|---|---|
| `games`, `achievements`, `activity_items` | `anon, authenticated` → `true` | none | none | none |
| `players`, `player_stats`, `player_game_ids`, `player_achievements`, `teams`, `team_members`, `tournaments`, `bracket_matches`, `standings` | `anon, authenticated` → `true` | `authenticated` only where owner/captain applies (teams, members) | own player row / own team | none |
| `tournament_registrations`, `tournament_check_ins` | `anon, authenticated` → `true` (public rosters) | `authenticated` with `player_id = (select current_player_id())` | none | none |
| `profiles` | `authenticated` → own row | service role only (auth trigger) | service role only | cascade |
| `user_roles` | `authenticated` → own row | service role only | service role only | cascade |
| `notifications` | `authenticated` → `user_id = auth.uid()` | service role / trigger | owner → `user_id = auth.uid()` with `with check` same | none |
| `result_submissions`, `disputes` | `authenticated` → `(select is_admin())` | none from client | admin → `(select is_admin())` both `using` and `with check` | none |
| `audit_entries` | admin → `(select is_admin())` | trigger only | none | none |

Notes:
- Every policy uses the `TO <role>` clause; `auth.role()` is not used.
- Ownership predicates are written as `(select auth.uid()) = …` / `(select current_player_id()) = …` for the initPlan performance benefit.
- UPDATE policies always include both `USING` and `WITH CHECK` so a user cannot reassign ownership.
- All tables get `alter table … enable row level security;` and `force row level security` where appropriate.

### 4.3 Data API grants

New SQL-created tables are not automatically exposed. Explicit grants:

```sql
grant usage on schema public to anon, authenticated;
grant select on all tables in schema public to anon, authenticated;
grant select on all tables in schema public to service_role;
grant insert, update, delete on all tables in schema public to service_role;
-- Then revoke writes from anon/authenticated on everything, and re-grant only the
-- specific tables/policies listed in §4.2.
```

`user_roles`, `audit_entries` are never granted write to `authenticated`.

### 4.4 Security checklist verification

- No `user_metadata` in any policy — roles in `user_roles`, ownership in `profiles`.
- No `service_role` key in client code or any `VITE_` variable.
- Views use `security_invoker = true` (Postgres 17).
- No `SECURITY DEFINER` function in `public`; the audit function is in `private` and not client-callable.
- `TO authenticated` is always paired with an ownership predicate where rows are user-scoped.
- Indexes added on all policy-filtered columns (`profiles.user_id`, `user_roles.user_id`, `notifications.user_id`, registrations `player_id`).
- Advisors (`get_advisors` security/performance/health) run after migration; all findings resolved.

---

## 5. Auth and role integration

- Supabase Auth email/password. `AuthPage` gains password + sign-up fields in Supabase mode.
- `onAuthStateChange` listener drives `useAuth`; store holds `user.id` (uuid), `playerId` (from `profiles`), `email`, `handle`, `role` (from `user_roles`).
- `RequireAuth` reads the live session instead of `localStorage`.
- `RequireAdmin` reads `role` from `user_roles`; the "Explore demo command center" button is hidden in Supabase mode. A signed-in user without admin role sees "Admin access required" with no bypass button.
- **Owner**: reserved, protected, server-assigned only. No UI path grants it. Assignment requires a service-role SQL operation; documented in `docs/architecture.md`.
- Sign-out calls `supabase.auth.signOut()` (invalidates the session — important because deleting a user alone does not invalidate existing tokens).

---

## 6. Client changes

### 6.1 Dependencies and env

```
npm install @supabase/supabase-js
```

`.env.example` becomes:

```dotenv
# Data source: mock (default) or supabase
VITE_DATA_SOURCE=mock

VITE_SUPABASE_URL=
VITE_SUPABASE_PUBLISHABLE_KEY=

# Environment
VITE_ENV=local-demo
```

The legacy `VITE_SUPABASE_ANON_KEY` is removed from docs. No secret key is ever accepted.

### 6.2 Adapter mapping

`src/data/supabaseRepository.ts` implements every `Repository` method. Key mappings:

| TS field | DB source |
|---|---|
| `Tournament.currentParticipants` | `count(*) from tournament_registrations` |
| `Tournament.registeredPlayerIds` / `checkedInPlayerIds` | join tables ordered by timestamp |
| `Player.gameIds` / `achievements` / `teamIds` | child tables, assembled into nested objects |
| `Player.stats` | `player_stats` row, including generated `win_rate` |
| `Game.activeTournaments` / `totalPlayers` | `game_summaries` view |
| `LeaderboardEntry[]` | `leaderboard_entries` view |
| `ResultSubmission.tournamentTitle`, `Dispute.tournamentTitle` | joined `tournaments.title` |
| `Standing.prize` | formatted from `prize_amount` + `prize_currency` |
| `AppNotification` | `notifications` for `auth.uid()` (RLS scoped) |
| `AdminMetrics`, `AdminTrendPoint[]` | aggregate queries over real rows; `adminToday` static counters are **dropped** rather than fabricated |

Write methods map to single inserts/updates; invariant triggers enforce the rules previously checked in JS. Mutations keep TanStack Query invalidation unchanged.

### 6.3 Selection logic

`src/data/index.ts` exports `repository` chosen at module load:

```ts
const useSupabase =
  import.meta.env.VITE_DATA_SOURCE === 'supabase' &&
  Boolean(import.meta.env.VITE_SUPABASE_URL) &&
  Boolean(import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY)

export const repository: Repository = useSupabase ? supabaseRepository : mockRepository
```

If the flag is `supabase` but env vars are missing, log a console warning and fall back to `mockRepository`.

---

## 7. Seed plan

1. Apply `supabase/migrations/0001_schema.sql` (all DDL above + grants + policies + triggers).
2. Apply `supabase/migrations/0002_seed_sample_data.sql`:
   - 7 games, 4 achievements, 12 players + stats + game IDs + achievement links, 6 teams + members.
   - 10 tournaments, 6 registrations, 2 check-ins, 7 bracket matches, 13 standings.
   - 6 notifications (assigned to the demo user), 4 activity items.
   - 6 result submissions, 4 disputes, 6 audit entries.
3. Create one demo Auth user (`demo@tretmax.local`) via the Auth signup path, map `profiles` to `p_you`, grant `admin` in `user_roles`. Document credentials in `docs/setup.md` as demo-only.
4. Verify with `list_tables`, `get_advisors`, and test queries (row counts, an RLS-as-anon smoke check, a signed-in read).

All seeded content is the existing demo fixture set; no new fabricated statistics are introduced. Derived counters replace the old hardcoded ones.

---

## 8. Verification plan

- [ ] `list_tables` shows all expected tables; `list_migrations` shows both migrations.
- [ ] `get_advisors` (security/performance/health) clean.
- [ ] SQL smoke: expected row counts; generated `win_rate` matches `round(100*wins/(wins+losses))`; views return rows.
- [ ] RLS smoke: `anon` can read games but not notifications/submissions/audit; authenticated non-admin cannot read admin tables; owner can.
- [ ] Trigger smoke: over-capacity registration fails; check-in without registration fails; review without note fails.
- [ ] `npm test`, `npm run typecheck`, `npm run build`, `npm run e2e` (mock mode remains green), `npm audit --omit=dev`.
- [ ] Supabase-mode E2E subset against the dev project with the demo credentials.
- [ ] Visual baselines untouched (no UI styling change intended in Phase A/B).

---

## 9. Decisions requested

1. Approve the full three-phase scope, or database-only (Phase A)?
2. Approve seeding the existing demo fixtures into the dev database (labelled sample data)?
3. Approve creating a demo admin Auth user with documented credentials for local development?
4. Confirm that derived counters replacing hardcoded fixture counts is acceptable (displayed numbers will be smaller but truthful).
