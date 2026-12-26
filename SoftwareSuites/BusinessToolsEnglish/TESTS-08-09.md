# Test evidence — apps 08 and 09

Tested locally with Node.js built-in `vm` and a lightweight DOM/localStorage harness; no package installation, network access, or browser session was used. Both inline scripts passed JavaScript syntax compilation.

## `08-knowledge-atlas.html`

- Added a record with title, category, note, and tags; verified the record count, localStorage write, tag search, and no-match empty state.
- Used an HTML-looking title (`<img src=x onerror=alert(1)>`); it remained literal text. Source check confirmed no `innerHTML` rendering.
- Exported CSV and confirmed its header/content. Imported a valid version-1 JSON backup and confirmed replacement; a backup containing a dangling related-record ID was rejected.
- Exported a title beginning `=2+2`; CSV output prefixed it with an apostrophe (`'=2+2`).

## `09-automation-mapper.html`

- Seeded examples calculated to 265 manual minutes/week, 116.25 candidate minutes/week, and 87.1875 expected-scenario potential minutes/week (displayed as 4.4 h, 1.9 h, and 1.5 h respectively). Switching to the 50% conservative factor recalculated potential to 1.0 h/week.
- Searched the seeded workflows; added and persisted a workflow (2 runs/week × 10 minutes); confirmed the portfolio baseline recalculated from 4.4 h to 4.8 h/week.
- Exported CSV; imported a valid version-1 JSON backup and confirmed replacement; an invalid 130% candidate-share value was rejected.
- Exported a workflow named `+SUM(1,1)`; CSV output prefixed it with an apostrophe. Source check confirmed no `innerHTML` rendering.

## Shared checks and scope

- Confirmed each page has inline CSS/JavaScript, with no external script, stylesheet, URL, or runtime dependency detected by the source check.
- Confirmed JSON backup/restore controls, schema validation paths, replacement confirmation text, CSV quoting/formula-prefix guards, and safe text rendering.
- These are functional checks in a lightweight simulated DOM, not cross-browser visual/accessibility certification. Actual browser rendering, assistive-technology behavior, and storage quota behavior were not tested. Estimates are user-entered planning assumptions only; no automation executes and no savings are guaranteed.
