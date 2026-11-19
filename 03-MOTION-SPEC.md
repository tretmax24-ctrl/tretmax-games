# Proposed motion and transition specification

All numbers below are original TRETMAX starting targets for testing, not vendor-prescribed values or verified performance measurements. Official background sources: A2, G1, S2 and W1 in SOURCES.csv. The HTML gallery is a design study, not a production UI library.

## Motion vocabulary

- Functional: short feedback, no bounce, minimal distance.
- Navigational: relate origin and destination, preserve reading position.
- Celebratory: rare, small, only after verified completion.
- Decorative: static by default, user-triggered replay only in this pack.

## Interaction matrix

| Interaction | Trigger | Proposed motion | Timing | Reduced motion |
|---|---|---|---|---|
| Button press | pointer or keyboard activation | scale 1 to .98 and return | 100ms | color/outline only |
| Card hover | fine pointer only | lift 3px plus border emphasis | 160ms | border emphasis only |
| Card reveal | explicit replay in study | opacity plus 10px rise | 240ms | immediate content |
| Game filter | selection | short indicator slide | 180ms | immediate selection |
| Page change | actual route transition | content fades with small 8px offset | 220ms | immediate content |
| Detail panel | open selected item | opacity plus 12px rise | 280ms | immediate open |
| Modal | open | opacity plus scale .98 to 1 | 200ms | immediate open |
| Modal exit | close | opacity fade | 140ms | immediate close |
| Confirmation | server success | checkmark stroke/opacity | 260ms | static icon plus text |
| Bracket advancement | verified result | small connector emphasis | 240ms | static highlight plus text |
| Artwork swap | intentional navigation | image crossfade | 200ms | immediate swap |
| Error | validation or backend error | no shaking | immediate text | unchanged |
| Loading | real pending request | static skeleton plus status text | no minimum delay | same |

Use approximate CSS easing `cubic-bezier(.2,.8,.2,1)` for ordinary entrance and `cubic-bezier(.4,0,1,1)` for exit. For a restrained spring-like prototype, use `cubic-bezier(.2,1.2,.3,1)` only on spatial changes, never on numeric or color/opacity interpolation. A cubic-bezier approximation is not a velocity-preserving spring engine.

## Original motion-graphics storyboard: Arena Signal

Editable poster in assets/original/arena-poster.svg. Proposed promotional sequence, not a downloaded Apple/Google/Samsung film:

1. 0-200ms: opaque charcoal stage and lime corner mark appear.
2. 200-450ms: diagonal arena frame reveals by a short mask.
3. 450-700ms: headline fades up by 12px, then stops.
4. 700-950ms: game or event identifier appears, without inventing live data.
5. 950-1200ms: discovery action appears with steady contrast.
6. Hold a static end frame. No looping, flashing, bass-reactive jitter or forced waiting.

On reduced motion, show the final composition immediately. No sound by default. Do not export as a production ad until image/game rights, real event data and encoding budgets are approved.

## Interaction rules

- Never hold a network request until an animation completes.
- Permit repeated input safely, cancel or retarget stale animations.
- Do not briefly show a success state before the backend response.
- Preserve semantic button labels while adding visual feedback.
- Opening a dialog moves focus inside. Escape closes. Closing restores focus.
- When changing routes, announce/update the page title and place focus logically.
- Do not animate rules text over other rules text.
- Keep all essential information available without animation or hover.
- A live status message should not repeatedly interrupt screen readers.

## Performance targets to validate

Prefer transform and opacity. Keep blur to one small control layer with a solid fallback. Do not animate giant shadows or full-window backdrop filters. Target responsive behavior on entry-level Android hardware, integrated Windows graphics and slow networks. Stop offscreen work. Lazy-load noncritical photos. Treat smooth rendering as a measured result, not a claim from choosing CSS.

Proposed photo delivery budget: about 100-250KB per card crop and 250KB for the initial hero after optimization. Included source reference JPGs may exceed the target and must not be shipped unchanged merely because they are local.

## QA cases

Keyboard-only, 200% zoom, 360px width, Windows animation disabled, browser reduced-motion setting, slow CPU/network, repeated dialog open/close, failed registration, session expiration, server timeout, long game names and no-image state. The gallery has no backend and cannot validate real tournament or auth results.
