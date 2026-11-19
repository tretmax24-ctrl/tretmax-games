# Implementation handoff for the existing app

This pack is research and a visual prototype. It does not silently replace the running desktop app or its Supabase integration. Target repository: Desktop/Tretmax-games-.

## Order of work

### 1. Preserve and baseline

Keep existing routes, Supabase Auth, owner/admin authorization, tournament creation, registrations, teams, check-in and database protections. Record screenshots of home/discovery/detail/profile/admin before changes. Run the existing tests, lint, build and packaged desktop smoke check. Do not migrate production data for a visual redesign.

### 2. Establish tokens

Review tokens.css and tokens.json. Adopt into the existing stylesheet incrementally. Audit contrast on actual text, icons, inputs, focus rings and states. Use solid backgrounds before adding optional translucent navigation. Do not change roles or backend behavior in a styling commit.

### 3. Improve critical player paths

Start with tournament discovery and details, then registration confirmation, profile and teams. Keep search, game/status filters and meaningful errors working. Design empty and offline cases alongside populated cases. Preserve scroll and keyboard focus when opening details.

### 4. Introduce purposeful motion

Integrate button/card feedback first, then dialogs, then route transitions if useful. Reuse one motion-preference source. Test with OS reduced motion and an in-app setting. Do not introduce a heavy animation package solely for decorative effects. Never show a registered/winner/paid state before the server confirms it.

### 5. Add approved photography

The included photos are research references. For production, confirm rights and create appropriate crops. Prefer authentic, consented local mobile-gaming imagery. Keep asset failure fallbacks. Do not add protected game characters or publisher logos without checking permitted usage.

### 6. Desktop polish

Confirm native menus, resizing, fullscreen, focus, selection and external-link handling remain correct. Check 390px minimum window width and wide desktop layout. Native browser-email callback and shareable invitation URL limitations remain separate integration work. The research gallery cannot resolve them.

### 7. Validate against tasks, not visual preference alone

Ask representative players to find an eligible tournament, understand its deadline, register, find their game ID, accept a team invitation and check in. Ask staff to create a tournament and resolve a submitted result using test accounts. Record completion, errors, time, comprehension and accessibility issues. Do not use Google's study outcomes as our own metrics.

## Acceptance checklist

- Authentication and role enforcement unchanged and verified against staging.
- Tournament creation still saves through existing reviewed backend paths.
- No fake leaderboard claims, balances, payouts or live activity.
- Keyboard can reach all controls and Escape closes dialogs safely.
- Reduced motion removes non-essential spatial movement.
- Error/empty/offline states are readable and actionable.
- Phone layouts have no horizontally clipped forms or hidden action buttons.
- Windows packaged route reload works.
- No new secrets in client assets or commits.
- Existing tests plus new interaction tests pass.
- Photo provenance and exact asset permissions remain documented.
- Real payments remain disabled until separately authorized and reviewed.

## Suggested work packages

1. Theme and accessible primitives.
2. Tournament discovery/detail redesign.
3. Profile/team polish.
4. Admin readability and workflow feedback.
5. Motion preferences and transitions.
6. Approved imagery and asset optimization.
7. Staging multi-account and native desktop acceptance.

Each package should be a reviewable commit with screenshots and behavioral checks. Do not do a wholesale rewrite just to resemble Apple, Pixel or Galaxy.
