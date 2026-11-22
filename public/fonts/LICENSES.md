# Font licenses

Both typefaces are self-hosted in this directory and licensed under the **SIL Open Font License, Version 1.1**. The complete license text is included alongside each font.

| Font | File | Copyright | License |
| --- | --- | --- | --- |
| Inter Variable | `InterVariable.woff2` | Copyright (c) 2016 The Inter Project Authors | `OFL-Inter.txt` |
| Oxanium Variable | `Oxanium[wght].ttf` | Copyright 2019 The Oxanium Project Authors | `OFL-Oxanium.txt` |

## OFL 1.1 summary

The fonts may be used, studied, modified and redistributed, including in commercial products, provided the license and copyright notices accompany them. Modified versions must not use the reserved font names without written permission from the copyright holders. The fonts are provided "as is", without warranty. The full terms are in the two license files above and at <https://openfontlicense.org/open-font-license-official-text/>.

No font is loaded from a CDN. The interface declares `@font-face` families `Inter` and `Oxanium` in `src/index.css` with `font-display: swap` so each page renders with a local fallback while the font file loads.
