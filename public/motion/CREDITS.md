# Motion asset credits

Third-party animation assets used by TRETMAX GAMES are listed here with their source and license.
Assets are vendored locally (no hotlinking) so the demo works offline and remains reproducible.

| File | Source | License | Notes |
| --- | --- | --- | --- |
| `animate.min.css` | [animate.css](https://animate.style/) via [cdnjs](https://cdnjs.cloudflare.com/ajax/libs/animate.css/4.1.1/animate.min.css) | MIT | General-purpose CSS animation utility library. |
| `trophy.json` | [LottieFiles animation lf20_touohxv0](https://assets2.lottiefiles.com/packages/lf20_touohxv0.json) | LottieFiles Free License — review upstream terms before commercial reuse | Trophy graphic rendered on the "Climb & collect" section. |
| `confetti.json` | [LottieFiles animation lf20_u4yrau](https://assets1.lottiefiles.com/packages/lf20_u4yrau.json) | LottieFiles Free License — review upstream terms before commercial reuse | Celebration burst shown after successful tournament registration. |

All other motion in the app (aurora mesh drift, holographic card highlights, shimmer skeletons,
conic live rings, page transitions and microinteractions) is authored in code via Framer Motion
and custom CSS in `src/index.css` — no third-party licensing applies to those.
