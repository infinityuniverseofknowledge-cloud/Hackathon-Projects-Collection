# Resilience Simulator — responsive fix verification

## Cause and minimal fix

At a 390 px viewport, the page and body expanded to 626 px: each `.grid > .card` had the CSS Grid item default `min-width: auto`, so its intrinsic minimum content width (notably the two-column `.fields` grid and its form controls) overrode the available grid track width. The card measured 614 px and the fields 582 px. This was the source of the page-level horizontal overflow.

Added the single rule `.grid>.card{min-width:0}` to both the modular page and its self-contained original. The cards can now shrink to the grid track and their contents reflow. The monthly table retains its existing, intentional horizontal scrolling inside `.table-wrap`; it does not widen the document.

## Playwright headless results

Tested both HTML files directly via `file://` in headless Chromium at 320×900, 390×844, and 1280×900.

| Requested / actual viewport | Document / body width | Card width | Result |
|---|---:|---:|---|
| 320×900 (`innerWidth` / client width 320) | 320 / 320 px | 296 px | Pass; no page-level horizontal overflow |
| 390×844 (`innerWidth` / client width 390) | 390 / 390 px | 366 px | Pass; no page-level horizontal overflow |
| 1280×900 (`innerWidth` / client width 1280) | 1280 / 1280 px | 423 px | Pass; desktop layout retained |

The same dimensions and outcomes passed on both the modular and original HTML.

## Calculation and runtime checks

- Defaults: 19 monthly rows (month 0 through 18), base runway **15.0 months**, ending cash **−9,000 USD**.
- Recalculation after changing monthly expenses from 15,000 to 10,000: ending cash **81,000 USD**, runway label **Not depleted in horizon**.
- No Playwright page errors at any tested viewport.
