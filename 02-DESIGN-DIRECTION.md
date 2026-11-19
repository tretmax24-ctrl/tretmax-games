# Proposed TRETMAX direction: Arena / Editorial

This is an original design proposal, not an Apple, Google or Samsung specification.

## Brand idea

Competitive energy with the discipline of a sports publication. Dramatic headlines, an acid-lime signal color, warm neutral content surfaces and precise competition data. Avoid generic neon-purple gamer dashboards. Preserve the recognizable existing TRETMAX identity while refining its hierarchy.

## Visual system

| Role | Proposed value | Intended use |
|---|---|---|
| Ink | #11120F | Navigation and dark surfaces |
| Paper | #F0EFE8 | Reading backgrounds |
| Signal | #D5FF38 | Primary actions on dark text |
| Muted light | #B9BCAE | Secondary text on ink |
| Muted dark | #565B4E | Secondary text on paper |
| Danger | #A91F36 | Error text on paper |
| Danger light | #FFB0BE | Error text on ink |
| Surface | #1D2119 | Dark panels |
| Border | #3C4333 | Decorative dark separators, not sole input boundaries |

Validate actual component contrast, states, photos and text sizes before production. Do not assume palette approval proves accessibility. Use dark text on lime, never small lime text on paper. Pair every status color with words and, where useful, a shape or icon.

Typography proposal: use the existing app's licensed web fonts if retained. For this offline pack, use system-ui and a system condensed fallback without bundling external font binaries. Body 16px minimum as a product target, line-height 1.5, dense tables only where needed. Uppercase is for short labels, not paragraphs.

Spacing proposal: 4/8/12/16/24/32/48/64px. Content max-width about 1280px. 12 columns on wide screens, 8 on tablet, 4 on narrow screens. These are proposed breakpoints, not official vendor measurements.

Shape proposal: 12px buttons, 20px cards, 28px modal surfaces, pill shapes only for compact filters and statuses. Reserve an angular corner motif for promotional graphics.

## Screen direction

### Home

One dominant editorial headline, one arena image, one discovery action. Clearly say which tournaments are published and which visuals are promotional concepts. Do not show fabricated live participant counts or prize totals.

### Tournament discovery

Search plus game/status filters above cards. Cards prioritize game, eligibility, entry mode, deadline and status. Filter changes preserve focus. Empty, loading and service-error states use equally deliberate layouts. No fake progress bars.

### Tournament detail

Desktop: information column plus a stable action summary. Phone: readable single column with a reachable action region that does not cover content or the keyboard. Important rules stay on an opaque surface. Server eligibility is checked before registration.

### Profile

A player identity card, per-game IDs, verified history and team access. Separate actual achievements from demonstration samples. No invented win percentages.

### Admin

Calmer tables and readable forms, strong change previews and audit context. No celebratory effects for changing permissions or reviewing money. Owner and admin permissions remain enforced by the backend.

### Matches and brackets

Use clean connectors, clear round labels and selection highlights. Keep a textual match list alternative. Advance a participant only after server verification. Motion illustrates a confirmed change, never predicts a winner.

## Photos and illustrations

Downloaded hardware photos are mood references, not evidence of a TRETMAX event. Prioritize commissioned Ugandan mobile-gaming photos for launch: consenting players, hands on phones, venues and organizers. Obtain appropriate releases and avoid implying sponsorship by device or game companies.

Original arena poster is an abstract, editable vector concept, not a real venue, product screenshot or licensed game image.

## Deliberately excluded

Copied OS screens, Apple/Samsung logos, proprietary font files, game-character renders without permission, random esports-team photos presented as our team, infinite particles, autoplay hero videos, cursor-following distortion and motion-only error feedback.
