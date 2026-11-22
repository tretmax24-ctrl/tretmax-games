# Crystal Broadcast front-end design

Date: 2026-11-22

## Intent

Replace the rejected flat green/grid Arena Floor direction with **Crystal Broadcast**: a premium, glass-heavy competitive gaming interface with champagne-metal edges and always-on cinematic motion. The app is a Ugandan mobile-esports platform; the design should feel like a broadcast control room meets a championship stage, not a dashboard template.

The user selected option A from the visual companion, borrowing option B’s champagne-metal edges, and explicitly asked for real on-screen motion and downloaded official pictures. No further approval questions are required.

## Goals

- Establish a Crystal Broadcast token system: obsidian navy base, frosted glass, ice-blue light, champagne/brushed metal, platinum text.
- Add persistent motion: drifting arena lights, specular sweeps, live pulses, scan line, animated ticker and a staged load reveal. Motion is on by default; OS reduced-motion remains the fallback.
- Download official publisher/app-store artwork for all seven games into `public/games/` and render it in game cards, game detail heroes, tournament cards and tournament detail heroes.
- Keep the existing app behavior, routes, data sources, mock-mode default and Supabase data untouched.
- Keep text readable, keyboard focus visible and reduced-motion honored.

## Non-goals

- No Supabase schema, rows, seed files, migrations or repository changes.
- No new runtime dependencies.
- No payments, wallets, ledgers, supervisor rows or admin workflow changes.
- No remote image hotlinking.
- No redesign of product logic; this is visual and asset work.

## Palette

| Token | Value | Role |
|---|---|---|
| `--obsidian` | `#05080d` | Page base |
| `--deep` | `#0a1018` | Raised dark surface |
| `--glass` | `rgba(255,255,255,0.075)` | Frosted panel fill |
| `--ice` | `#7ee7ff` | Live/active signal |
| `--champagne` | `#d9c6a5` | Metal edge, premium accent |
| `--platinum` | `#eef4ff` | Primary text |

Secondary: violet `#8b5cf6` for featured depth, coral `#ff6b6b` for live status. No acid green remains as a primary accent.

## Type and layout

- Display: Space Grotesk, tight tracking, large hero.
- Body: Inter, 1.5 line height.
- Layout: centered max-width shell, asymmetric hero (headline + live glass card), horizontal official-art game strip, tournament feed with glass panels, dense tables for standings.
- All colors, radii, shadows and motion live in `src/index.css`; components consume existing class names where possible.

## Motion

- Page load: one orchestrated reveal of hero headline and live card.
- Always-moving background: two or three blurred light orbs drifting with transform only.
- Live card: pulsing dot, animated progress bar, specular sheen across primary buttons.
- Ticker: continuous horizontal loop.
- Controls: hover/focus respond with transform/opacity; no `transition: all`, no background-position animation.
- `prefers-reduced-motion` stops continuous motion but leaves content fully visible.

## Artwork

- Seven local JPG files from official Google Play publisher listings: `codm.jpg`, `pubgm.jpg`, `freefire.jpg`, `fc-mobile.jpg`, `efootball.jpg`, `8ball.jpg`, `chess.jpg`.
- `src/data/gameArt.ts` maps game IDs to local files and source URLs.
- `public/games/CREDITS.md` records source and rights note.
- Art is decorative (`alt=""`), layered under text scrims; missing images fall back to gradients.

## Verification

- `npm test`, `npm run typecheck`, `npm run build`.
- Mock-mode Playwright full suite; regenerate visual baselines deliberately.
- Browser smoke of home, games, tournaments and admin; confirm no Supabase changes.
