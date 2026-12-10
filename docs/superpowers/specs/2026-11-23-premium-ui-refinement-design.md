# Premium UI/UX Refinement Design

**Date:** 2026-11-23
**Scope:** Visual and interaction refinement of the existing Tretmax Games front end.

## Intent

Tretmax Games currently has working product logic but reads as a decorative template: layered glass surfaces, drifting gradient orbs, conic live rings, holo cursor glows, gradient text, excessive radii, emoji icons, and repeated card grids. The goal is a restrained, credible esports control room: dark, precise, typographically disciplined, and information-dense without noise. The product should look like commercial operations software for competitive gaming, not a marketing concept.

## Goals

- Remove decorative emoji and Unicode symbols from UI chrome; use Lucide SVG icons consistently.
- Replace the current multi-accent gradient system with one accent and semantic status colors.
- Centralize tokens for color, type, spacing, radius, borders, focus, and motion.
- Standardize buttons, inputs, badges, cards, tables, dialogs, empty states, and navigation.
- Refine every existing major section without changing business logic or access boundaries.
- Preserve keyboard accessibility, visible focus, reduced-motion behavior, and responsive layouts.
- Regenerate visual baselines so the repository's acceptance suite matches the new design.

## Non-goals

- No new pages, features, payments, payouts, or disabled functionality.
- No changes to Supabase auth, RLS, repository contracts, database schema, environment variables, or role permissions.
- No new runtime dependencies; Lucide React is already installed.
- No rewriting of tournament, team, match, leaderboard, or admin business logic.
- No removal of functional cards, badges, icons, or animation where they carry real information.

## Anti-goals

- Another near-black page with a bright acid accent and glow.
- Glassmorphism, blurred translucent cards, gradient text, conic rings, scan sweeps, cursor holo effects, or floating decorations.
- All-caps eyebrows, numbered decorative markers, middle-dot meta strings, and generic marketing filler.
- Identical rounded cards with weak hierarchy, fake activity indicators, or invented statistics.
- Hover lifts and shadows on every interactive surface.

## Constraints

- Existing tests and E2E flows rely on stable roles, labels, `data-testid`, and much of the current copy; preserve those unless a change is part of the redesign, then update the assertion deliberately.
- Existing axe audits enforce WCAG A/AA; muted text contrast floors in `src/index.css` must remain.
- Visual snapshots exist for home, games, tournaments, leaderboards, auth, and admin overview across three viewports.
- The app is React 18 + TypeScript + Vite + Tailwind 3; CSS tokens belong in `src/index.css` and `tailwind.config.js`.

## Approaches considered

1. **Token-first, page-by-page refinement (chosen).** Establish a new token system and standardized primitives first, then replace decorative markup screen by screen. This preserves business logic and gives a consistent result. It touches many files but each change is focused and testable.
2. **Rewrite the UI from scratch.** Would allow total freedom but risks breaking auth, RBAC, data flows, tests, and accessibility. Rejected as disproportionate and unsafe.
3. **CSS-only skin over existing markup.** Fast, but leaves emoji icons, generic copy, redundant decorations, and inconsistent component structure in place. Rejected because the brief explicitly asks for component and UX refinement.

## Design system

### Color

One intentional accent, neutral surfaces, and restrained semantic colors:

| Role | Token | Value |
| --- | --- | --- |
| Canvas | `canvas` | `#070A0F` |
| Surface | `surface` | `#0D131C` |
| Surface raised | `surface-raised` | `#121A25` |
| Border | `border` | `#202A38` |
| Text | `text` | `#EDF1F6` |
| Muted text | `muted` | `#9AA6B8` |
| Accent | `accent` | `#D8C3A0` |
| Accent strong | `accent-strong` | `#E9D8B8` |
| On accent | `accent-ink` | `#15120D` |
| Success | `success` | `#5FD1A1` |
| Warning | `warning` | `#E5B567` |
| Danger | `danger` | `#F0777B` |
| Info | `info` | `#7BAFD4` |

Game artwork may retain its own colors. Product chrome must not use violet, magenta, cyan glow, or rainbow gradients. Accent is used for active navigation, primary actions, focus rings, key metrics, and selected states only.

### Typography

- UI: Inter. Display and numeric: Space Grotesk. Both are already loaded.
- Scale: 12, 13, 14, 16, 20, 28, 36, 44 px.
- Weights: 400 body, 500 labels, 600 headings; 700 reserved for short display headings.
- Sentence case everywhere. No gradient text, no tracked-out all-caps eyebrows.
- Headings use balanced wrapping and tight leading; body copy stays under 80 characters per line.
- All score, rank, time, and stat values use tabular numerals.

### Layout and spacing

- Spacing scale: 4, 8, 12, 16, 24, 32, 48, 64 px.
- Content max width: 1280 px with 24 px gutters, 16 px on small screens.
- Prefer left alignment. Center only short confirmations and empty states.
- Use hairline borders and spacing for hierarchy instead of shadows and gradient fills.
- Collapse decorative multi-column hero arrangements into a clear heading, one paragraph, one primary action, and one operational panel.

### Radius, border, elevation

- Badges and small controls: 4 px.
- Buttons, inputs, cards: 6 px.
- Panels: 8 px. Dialogs: 12 px.
- Rounded-full only for avatars and status dots.
- Default shadow: none. Dialogs may use one restrained shadow.
- No backdrop filter, no blurred panels, no gradient borders, no inset highlights.

### Motion and states

- Transitions only on `transform` and `opacity`, 120–180 ms, with explicit properties.
- No ambient looping animation on cards or backgrounds; skeletons may use a single subtle pulse that respects reduced motion.
- Every interactive element has rest, hover, active, focus-visible, and disabled states.
- Focus is a 2 px accent outline with 2 px offset; never remove it without replacement.
- Loading, empty, error, success, and disabled states use plain language and a clear next action.

## Component standards

- **Button:** primary (accent fill), secondary (bordered), ghost (text), danger; sizes `sm`/`md`; loading label ends with an ellipsis.
- **Badge:** neutral, accent, success, warning, danger, info; square-ish corners; no random color pills.
- **Card:** flat surface with 1 px border; header/body/footer hierarchy; no hover lift unless the whole card is a real link.
- **Input/Select/Textarea:** visible label, helper text, inline error, consistent 36/40 px height, explicit native select colors.
- **Table:** dense rows, sticky header where useful, numeric alignment, deliberate empty state.
- **Dialog/Drawer:** opaque surface, focus trap behavior retained, `overscroll-behavior: contain`, clear destructive confirmation.
- **EmptyState:** one Lucide icon, one-sentence explanation, one action when available.
- **Toast/Alerts:** `aria-live="polite"`, semantic tone, no decorative icons unless they encode status.

## Page-specific direction

- **Landing:** replace drifting orbs and scan sweep with a quiet, structured hero; lead with the product's real purpose and current tournaments, not invented claims.
- **Tournaments/discovery:** filters as compact controls; cards prioritize game, format, entry, dates, and status.
- **Tournament detail:** tabs and bracket should read like a competition operations view; rules and registration status are prominent.
- **Matches/brackets:** participant, status, score, and schedule dominate; evidence and referee notes remain role-gated.
- **Auth/register/profile:** calm form surfaces, clear validation, accurate role/access information.
- **Teams/captain:** invitations, roster, and ownership state are explicit and actionable.
- **Leaderboards:** rank, player/team, verified result metrics, and filters; no fake live indicators.
- **Admin:** dense operational layout with clear module navigation, tables, useful actions, and reliable empty states; no decorative widget grid.
- **Notifications/settings:** readable lists, honest empty states, consistent form controls.

## Verification

- Unit and component tests: `npm test`.
- Types: `npm run typecheck`.
- Production build: `npm run build`.
- Dependency audit: `npm audit --omit=dev`.
- Diff hygiene: `git diff --check`.
- E2E: full mock Playwright suite with visual snapshots regenerated after the redesign; accessibility and responsive suites must remain green.

## Deliverables

- Updated design tokens and reusable component/styles in `src/index.css`, `tailwind.config.js`, and shared UI components.
- Emoji and decorative Unicode removed from UI chrome across the app.
- Refined major screens listed above.
- Updated tests/snapshots where copy or visual structure intentionally changed.
- Concise report of changes, tests run, and remaining limitations.
