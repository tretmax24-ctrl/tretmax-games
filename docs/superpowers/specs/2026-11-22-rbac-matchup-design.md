# Tretmax Games RBAC and Matchup Model Design

**Date:** 2026-11-22
**Status:** Binding for the free-entry release slice

## Goal

Add role-based access control and a matchup engine to the existing Crystal Broadcast app without enabling money movement.

## Roles

Seven role categories are recognized. They are not all global database roles.

| Role | Scope | Responsibility |
| --- | --- | --- |
| Owner / Super Admin | Global | Full platform control, staff management, tournaments, settings, moderation, finance configuration |
| Tournament Manager / Organizer | Staff assignment, optionally tournament-scoped | Fixtures, registrations, schedules, tournament operations |
| Match Referee | Staff assignment, optionally match-scoped | Result verification, evidence review, assigned disputes |
| Finance Officer | Staff assignment | Authorized financial records and reporting; no money movement in this release |
| Team Captain | Team membership | Team management, invitations, team registration, check-in coordination |
| Player / Registered Member | Global | Profile, competitions, schedules, authorized result submission |
| Visitor / Guest | Unauthenticated | Public tournaments, games, standings, published matchups |

Global account roles: `visitor`, `player`, `staff`, `owner`.
Staff types: `tournament_manager`, `match_referee`, `finance_officer`.
Team membership roles: `captain`, `member`.

## Dashboard modules

The admin dashboard has eight planned sections: Overview, Tournaments, Players, Matches, Finance, Content, Staff, Settings. This slice implements the sections needed for role and matchup operations; the remaining sections stay explicitly deferred rather than becoming dead buttons.

## Matchup model

A match links a tournament, round, two participants, schedule, lifecycle state, scores, winner, referee, evidence and verification timestamp.

Fields: `match_id`, `tournament_id`, `round_number`, `participant_a_id`, `participant_b_id`, `match_type`, `scheduled_at`, `status`, `score_a`, `score_b`, `winner_id`, `referee_id`, `result_evidence`, `verified_at`.

Lifecycle: `scheduled` → `check-in` → `in-progress` → `result-submitted` → `under-review` → `completed`. Exceptional states: `cancelled`, `disputed`, `forfeited`.

First supported format: single elimination with byes, team-vs-team support, automatic winner progression and referee-controlled verification. Later formats: double elimination, round robin, Swiss.

## Permissions

- Owner: all operations, including staff and role assignment.
- Tournament Manager: create fixtures, assign referees, manage schedules and registrations for assigned tournaments.
- Match Referee: verify results and resolve assigned disputes.
- Team Captain: manage own team and submit permitted results.
- Player: view own matches, check in, submit authorized evidence.
- Visitor: read published matchups and verified results only.
- Finance Officer: read-only finance records/configuration; no payment operation exists.

## Constraints

- Mock mode remains the default.
- No new runtime dependencies.
- No payments, wallets, ledgers, transaction tables, payment secrets.
- Preserve existing routes, repository interface shape and Crystal Broadcast design.
- All role/result mutations append audit entries.
- Money integration remains paused and documented.

## Non-goals

- Double elimination, round robin and Swiss generation.
- Content/Settings modules and live announcements.
- Financial transactions or payouts.
- Supabase Storage upload for evidence; evidence remains text/link notes in this slice.
