# MVP Product + Motion UI Design

**Date:** 2026-11-23
**Scope:** Convert Tretmax Games from a demo-styled vertical slice into a credible, production-minded minimum viable product with a new visual language and purposeful motion graphics.

## Intent

The current build has working domain logic but still reads as a template demo: marketing copy, demo banners, role previews, seeded persona names, hardcoded season/year claims, fake catalogue stats, read-only modules framed as demos, and almost no product motion. This pass keeps the repository/auth/RBAC/data contracts intact while changing the product surface into an operational tournament platform: dense, factual, status-driven, and quietly animated where motion communicates state.

## Goals

- Remove demo-only chrome and language; every visible label, state and metric must be derived from real repository records or explicit local-workspace state.
- Establish an information architecture that matches a tournament operator/player MVP: competition overview, event workspace, bracket and results, rankings, team operations, and account/security.
- Replace the restrained-but-static UI with a distinctive esports control-room system: deep neutral surfaces, one signal accent, semantic status colors, scoreboard typography, precise rules, and no emoji.
- Add purposeful motion: route transitions, list and panel entrances, progress rails, bracket connector drawing, status changes, count-ups on real values, and a vector success confirmation. All motion must respect `prefers-reduced-motion`.
- Self-host typography and license-safe motion assets; delete assets with unclear commercial terms.
- Preserve all tested routes, accessible names, roles, hrefs, ARIA, `data-*` hooks, keyboard navigation, focus visibility, responsive layouts, and fixture-derived copy contracts unless the plan deliberately updates the corresponding test.

## Non-goals

- No payments, payouts, push notifications, or new backend services.
- No Supabase schema, RLS, security-policy, or auth-flow changes.
- No remote deploy, PR, or merge.
- No new runtime dependencies; the final bundle should drop `lottie-web` rather than add animation libraries.

## MVP definition

The shipped app has two explicit operating modes:

1. **Supabase mode** — selected only when `VITE_DATA_SOURCE=supabase` and all Supabase values are present. If the mode is requested but configuration is incomplete, startup fails with a clear configuration error instead of silently falling back.
2. **Local workspace** — the offline mode used when Supabase is not configured. It persists profile, registrations, check-ins, teams, notifications and admin test state in `localStorage`. It is never labelled “demo”; copy describes it as an offline/local workspace. It has no role-preview or one-click admin bypass in the product UI.

Admin screens remain real in Supabase mode. In local workspace they remain available only to an explicitly provisioned local operator session; end-to-end tests provision that session directly rather than through a visible bypass control.

Finance and content-authoring screens stay read-only and say so plainly; payments remain out of scope.

## Design direction

**Concept: Competition Control.** The interface borrows from broadcast graphics and operations consoles, not marketing sites: hairline rules, dense metadata, scoreboard numerals, explicit status chips, and large typographic hierarchy only where it carries meaning.

- Surfaces: `#070A0F` canvas, `#0D131C` panel, `#131B26` raised, `#202A38` hairline border. No glass, blur, gradients, or glow.
- Accent: `#D8C3A0` champagne for primary actions and focus; semantic `#5FD1A1` success, `#E5B567` warning, `#F0777B` danger/live, `#7BAFD4` info. Status is always labelled in text, never colour-only.
- Typography: self-hosted **Inter Variable** for UI, tabular numerals; self-hosted **Oxanium Variable** for display, scores, bracket rounds and section eyebrows. No CDN font loading.
- Radii: 4 px chips, 6 px controls/cards, 8 px panels, 12 px dialogs; full radius only for avatars and dots.
- Layout: compact tournament cards; two-column detail pages with primary tabs on the left and facts/rewards/related on the right; sticky round headers on brackets; dense data tables with aligned numeric columns.
- Icons: Lucide SVG only. No emoji, Unicode symbols, invented live claims, fabricated platform statistics, or decorative loops.

## Motion system

Motion is a state language, not decoration. Every animation is one-shot or interaction-triggered, 120–320 ms, transform/opacity/path-length only, and disabled under `prefers-reduced-motion`.

- `PageTransition` keeps the existing `data-motion="on|off"` hook; route changes use a short directional fade/slide.
- `Reveal`/`Stagger` animate list entrances once; reduced motion renders the final frame immediately.
- `AnimatedNumber` counts real values from records; reduced motion shows the final number.
- `ProgressTrack` animates registration/check-in and bracket progression fills.
- `BracketFlow` draws connector paths with `pathLength` when the bracket tab is focused; static under reduced motion.
- `SuccessSignal` is a one-shot vector check draw on registration, check-in and result submission. No autoplaying Lottie.
- `StatusChip` uses a short opacity/color transition only when a status actually changes; no infinite pulse.
- A persisted “Pause motion and live updates” control in the shell provides the global pause required by WCAG 2.2.2.

## Asset provenance

- Inter Variable WOFF2 and Oxanium Variable TTF: SIL OFL 1.1, self-hosted, licenses and copyright notices committed under `public/fonts/`.
- Animated confirmation: CC0 1.0 Motive Originals check-draw SVG from freeicon.dev, or an equivalent locally authored SVG if the direct download is unavailable. Reduced-motion CSS is included.
- Remove `animate.min.css`, `trophy.json`, `confetti.json` and the `lottie-web` dependency; their current LottieFiles Free License wording is not acceptable for a production MVP.

## Verification

- `npm test`, `npm run typecheck`, `npm run build`, `npm audit --omit=dev`, `git diff --check`.
- Full mock/local-workspace Playwright suite including accessibility, responsive, design contract and regenerated visual baselines.
- New guards for demo-copy removal, mode configuration, asset provenance, reduced-motion behavior, and derived stats.

## Review focus

- No production surface can silently fall back from Supabase to local workspace.
- No one-click admin bypass or seeded credentials remain in the product UI.
- No hardcoded season, year, version, live claim or catalogue stat is presented as real data.
- Reduced-motion users receive the same information with no animated/path-based motion.
- All existing a11y names, roles, hrefs, tab ARIA, rail labels/counts and chart labels remain intact.
