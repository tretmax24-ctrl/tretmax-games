# Motion asset credits

Motion in TRETMAX GAMES is code-authored unless listed below. Every effect is one-shot or triggered by an interaction, renders its final state under `prefers-reduced-motion`, and is served locally so it works offline.

| File | Source | License | Notes |
| --- | --- | --- | --- |
| `check-draw.svg` | [Motive Originals, "Check draw"](https://freeicon.dev/icons/check-draw/) | [CC0-1.0](https://creativecommons.org/publicdomain/zero/1.0/) | Adapted to a one-shot 260 ms stroke draw with an inline reduced-motion rule. No attribution required; notice retained for provenance. |

All other motion (route transitions, number updates, progress tracks, bracket connectors and status signals) is authored in `src/components/motion` and `src/index.css`. There are no external animation runtimes or hotlinked assets.
