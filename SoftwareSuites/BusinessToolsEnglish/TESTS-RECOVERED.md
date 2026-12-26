# Recovered apps — audit and test record

Date: 2026-12-26. Scope: `01-pipeline.html`, `02-scope.html`, `04-launch.html`, `05-kpi.html` only. Tested in a locally launched headless Chromium/CDP session; the shared browser was not used.

## Results

- JavaScript syntax check (`node --check`) passed for all four HTML files.
- **01 Pipeline:** browser form accepted a $1,200.50 opportunity at 25%; dashboard showed $1,200.50 gross and $300.13 weighted value (rounded from $300.125). A markup-injection probe did not create an `<img>` element in the records area.
- **02 Scope:** found and fixed broken first-run initialization and persistence/backup schema. It now initializes one editable line when storage is empty. A 3 × $50 plus 1 × $20 proposal, with 10% discount and 5% tax, showed $170.00 subtotal and $160.65 total. Reload restored the project, both lines, and total. Saved output now includes the required format/version/currency metadata; metadata-free drafts made by the earlier recovered code are accepted as legacy and normalized. Invalid stored data is protected from routine autosave until a valid restore or explicit reset.
- **04 Launch:** browser-created task displayed its title, description, priority, status and dates, and reported “Task added.”
- **05 KPI:** saved 200 visits, 10 leads, 2 orders, $250 gross, $100 costs and $10 refunds. Displayed lead rate 5.00%, lead-to-order 20.00%, visitor-to-order 1.00%, average order value $125.00 and net pre-tax contribution $140.00; local storage was written.
- **Malformed import path:** uploaded malformed JSON through each app’s actual file-input handler. All four rejected it with a visible error; the current app data was reported unchanged. No storage data was created by these malformed imports.

## Changes

Only `02-scope.html` was edited. On an empty profile it previously rendered no initial line item. Its validator also stripped the metadata required by its own load/restore validator, so autosaved drafts could not be reloaded and generated backups could not pass restore validation. Fixed initial rendering, emitted metadata, retained compatibility with metadata-free prior drafts, and prevented an invalid saved draft from being overwritten by ordinary edits. No changes were made to `01-pipeline.html`, `04-launch.html`, `05-kpi.html`, `03`, GitHub, or any shared browser session.

## Remaining verification gaps

- Did not perform a valid JSON export→import round-trip in each app, exercise CSV files in a spreadsheet, or test maximum-size datasets / browser-storage quota exhaustion.
- Launch task dependency chains and completion blocking were not exercised in this final run.
- Tests are local Chromium smoke/functional checks, not cross-browser, mobile, accounting, or production-readiness certification.
