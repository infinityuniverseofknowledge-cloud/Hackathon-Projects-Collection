# Smoke tests — modular business English apps

**Result:** 8 of 10 pages passed a central interaction smoke test in headless Chromium; two modular pages are blocked by their CSP, and one of the functioning apps has a serious narrow-mobile overflow. No source files were changed.

## Method

- Chromium via Playwright, headless; local `file://` URLs; viewport **390 × 844 px**.
- Opened all nine HTML/JS modular pairs in `github_modular/` plus original `03-pricing.html`.
- Exercised a central add/save or recalculate flow, checked rendered results, console/page errors and `document.documentElement.scrollWidth` after interaction.
- These are smoke tests, not full regression, persistence-reload, keyboard/accessibility, or export/restore tests.

## Per-app results

| App | Load / interaction | JavaScript or console errors | Mobile overflow | Result / notes |
|---|---|---|---|---|
| **01 — Opportunity Pipeline** (`01-pipeline.html` + `.js`) | HTML/title loads; clicking “Add opportunity” does not open the form; unable to fill or save an opportunity. | **CSP console error:** loading sibling `01-pipeline.js` is blocked by `script-src 'unsafe-inline'`. | No (390/390 px) | **FAIL — critical:** external application script is blocked; core flow unusable. |
| **02 — Scope & Proposal Studio** (`02-scope.html` + `.js`) | HTML/title loads; tried client/project entry, Add line item and Save draft; no working application behavior observed. | **CSP console error:** loading sibling `02-scope.js` is blocked by `script-src 'unsafe-inline'`. | No (390/390 px) | **FAIL — critical:** external application script is blocked; calculation/save behavior cannot run. |
| **03 — Pricing Lab** (`03-pricing.html`, original single-file) | Changed price to 55, saved assumptions, added a scenario; localStorage keys `pricing-lab-v1` and `pricing-lab-scenarios-v1` were created. | None. | No (390/390 px) | **PASS.** Original inline-script version remains functional. |
| **04 — Launch Desk** (`04-launch.html` + `.js`) | Added “Smoke task”; task appeared with description and “Task added.” confirmation. | None. | No (390/390 px) | **PASS.** |
| **05 — KPI Dashboard** (`05-kpi.html` + `.js`) | Entered traffic/leads/orders/gross and saved; “Entry saved.” confirmation appeared. | None. | No (390/390 px) | **PASS.** |
| **06 — Experiment Lab** (`06-experiment-lab.html` + `.js`) | Created “Smoke experiment”; it appeared in rendered page content. | None. | No (390/390 px) | **PASS.** |
| **07 — Client Journey** (`07-client-journey.html` + `.js`) | Added “Smoke Contact” / “Example Co” with next action; client card appeared and “Client added.” confirmation appeared. | None. | No (390/390 px) | **PASS.** |
| **08 — Knowledge Atlas** (`08-knowledge-atlas.html` + `.js`) | Added “Smoke note”; title/body appeared in the saved record. | None. | No (390/390 px) | **PASS.** |
| **09 — Automation Mapper** (`09-automation-mapper.html` + `.js`) | Created “Smoke workflow” with required step description; save closed the form and workflow appeared. | None. | No (390/390 px) | **PASS.** First save attempt was correctly stopped by required step-description validation; succeeded when the required step was supplied. |
| **10 — Resilience Simulator** (`10-resilience-simulator.html` + `.js`) | Changed starting cash and recalculated. | None. | **Yes — 626 px document width at 390 px viewport.** Several cards/fields reach 582–614 px wide. | **PARTIAL:** calculation interaction runs, but the page causes substantial horizontal overflow on mobile. |

## Priority follow-up

1. Fix the CSP on `01-pipeline.html` and `02-scope.html` so the published sibling scripts are permitted while retaining an appropriate policy; re-run both end-to-end flows.
2. Make `10-resilience-simulator.html` responsive at narrow widths and retest for no horizontal document overflow.
3. After those fixes, run broader checks for backup import/export, reload persistence, validation/error states, and desktop layout.
