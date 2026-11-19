# Research: Apple, Google and Samsung

Checked November 20, 2026, local UTC+03:00. Official sources are indexed in SOURCES.csv. This is an original research summary, not a downloaded copy of the companies' design systems. Source observations and TRETMAX recommendations are separated below.

## Apple: content clarity with a distinct control layer

Official observations [A1-A4]: Apple's materials guidance puts Liquid Glass in navigation and controls rather than everywhere in the content. Its motion guidance favors purposeful, brief, optional effects. Its layout guidance emphasizes adaptation, clear grouping and progressive disclosure.

TRETMAX interpretation: use a restrained translucent toolbar over the arena artwork, solid readable tournament cards and spacious profile sections. A selected tournament should remain visually connected to its detail panel. In Windows/Electron, CSS blur is an approximation, not Apple's native Liquid Glass. Keep a solid-background fallback and avoid full-screen refraction.

Avoid: glass behind dense brackets, translucent error messages, tiny low-contrast captions, permanent background movement, copied Apple icons or proprietary fonts.

## Google: expressive emphasis without sacrificing recognition

Official observations [G1-G3]: Material 3 Expressive combines color, shape, typography and motion to emphasize useful actions. Google's motion guidance distinguishes expressive from standard schemes and describes a physics-based system. The research article also reports cases where unfamiliar layouts or missing labels harmed usability.

TRETMAX interpretation: one lime primary action per region, strongly grouped game filters, clear selected states and modest shape change on press. Discovery may be energetic. Results, disputes and financial records should be calmer and precise. The gallery uses CSS timing approximations, not the official spring implementation.

Avoid: decorative shapes replacing labels, every card competing for attention, bouncing numeric balances or result tables, assuming a design trend automatically makes our app usable.

Evidence limits [G4]: Google's primary research reports a study across ten applications and 48 participants. Its findings are context-specific, not measured improvements for TRETMAX. We need our own task-based tests before claiming faster registration or better engagement.

## Samsung: comfortable reach and consistent spatial behavior

Official observations [S1-S2]: One UI emphasizes task focus, natural interaction, comfortable viewing and responsive layouts. Its overview separates a viewing area above from an interaction area below. Its motion documentation uses consistent spatial relationships and distinguishes image overlap from text overlap during transitions.

TRETMAX interpretation: on phones, put registration and check-in actions in an easily reached lower region without obscuring content. On desktop, keep key actions near the detail pane. Opening a modal dims the background and closing it restores focus to its trigger. Crossfade artwork, but avoid overlaying old and new rules text.

Avoid: cloning a Galaxy home screen, dragging mobile-only chrome into a desktop window, hidden back actions or delayed button response.

## Shared recommendation: clarity first, energy second

The following is our proposed synthesis, not a claim that all three vendors publish the same rules:

1. Strong content hierarchy before effects.
2. Visible, labeled actions before unfamiliar gestures.
3. Motion explains selection, origin, progress or confirmation.
4. Solid readable surfaces for rules, errors and competition data.
5. Restrained celebration only after confirmed server success.
6. Motion control, keyboard access and low-end device fallbacks from the start.

## Accessibility source

W3C's explanation of WCAG 2.3.3 (Level AAA) calls for a way to disable non-essential interaction-triggered movement [W1]. This pack therefore includes both an operating-system reduced-motion response and an explicit motion toggle. This single feature is not a claim of full WCAG conformance.

## Video study list

Use the official Apple and Google video links V1-V2 in SOURCES.csv. They remain online references. No vendor advertising videos, proprietary UI kits, product screenshots or font binaries have been copied into this pack.

## What is included locally

Original interactive HTML studies, original SVG art, original CSS/JSON tokens, a motion specification, a staged implementation plan, two attributed reference photos and this source-indexed research. The existing application and backend were not changed by making this research pack.
