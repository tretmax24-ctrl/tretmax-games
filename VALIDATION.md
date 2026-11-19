# Validation record

Checked locally November 20, 2026 (UTC+03:00).

## Passed

- Actual Chromium/Electron opened START-HERE.html with all HTTP/HTTPS requests blocked.
- Six motion-study cards rendered and all three local images decoded.
- Five state-toggle buttons changed state and replay activated all five.
- Explicit Reduce motion control applied the reduced-motion mode.
- Native dialog opened, Escape dismissed it and focus returned to its opening button.
- No horizontal document overflow in the tested desktop viewport or at 390px width.
- No captured JavaScript syntax/reference/uncaught errors.
- Local document and asset links exist.
- tokens.json parses, both downloaded files have JPEG signatures, and SOURCES.csv has 17 source records.
- Screenshots and structured browser results are saved under validation/.

## Re-run

From the existing Tretmax-games- repository, with its installed Electron dependency:

```text
node node_modules\electron\cli.js "C:\Users\USER\Desktop\TRETMAX Design Research\tools\validate-gallery.cjs"
```

File-only integrity check:

```text
node "C:\Users\USER\Desktop\TRETMAX Design Research\tools\validate-files.cjs"
```

## Limits

This is not a complete accessibility audit, screen-reader usability study, device lab test, photo-rights clearance or performance benchmark. The OS-level preference wiring exists in the gallery, but automated validation exercised the explicit toggle rather than changing Windows settings. Source URLs were researched online, but the integrity checker does not guarantee external sites will remain reachable. Design decisions and timing values are proposals. The live app, server data, money and user accounts were not changed by this pack.
