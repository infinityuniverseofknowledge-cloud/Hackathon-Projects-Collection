# CSP fix — evidence and smoke-test results

## Outcome

The modular Opportunity Pipeline and Scope & Proposal Studio now load their sibling JavaScript under both `file://` and same-origin loopback HTTP in headless Chromium. Their main create/save flows and local persistence passed in all four runs.

## Change made

Updated only the CSP meta tag in:

- `01-pipeline.html`
- `02-scope.html`

Policy in both files is now exactly:

```text
default-src 'none'; style-src 'unsafe-inline'; script-src 'self' file:; img-src data:; form-action 'none'; base-uri 'none'
```

This removes `script-src 'unsafe-inline'`, permits script resources from the current origin (`'self'`) for same-origin HTTP hosting, and permits `file:` script loading for offline local use. It does not add `http:`/`https:` as general script sources, does not add `unsafe-eval`, and retains `default-src 'none'`; other resource classes therefore remain denied unless separately allowed. The file-scheme source is necessarily scheme-wide so the sibling JS remains portable when the app is moved to a different local directory; do not treat untrusted local HTML as safe to open alongside other sensitive local files.

No JavaScript, other HTML, or GitHub content was changed.

## Test setup

- Headless Chromium through Playwright, viewport 1280 × 900.
- Each app tested from its actual local `file://` URL and from a temporary Python HTTP server bound only to `127.0.0.1` (same-origin page and sibling JS). The test server was shut down after the run.
- Verified each page's CSP text matched the policy above and the expected sibling `.js` URL was requested.
- Ran central create/save interaction, checked visible result and `localStorage`, reloaded the page, and checked saved data remained.
- Captured JavaScript page errors and console errors. No external network access or GitHub operations were performed.

## Exact results

| Origin | App | Result |
|---|---|---|
| `file://` | `01-pipeline.html` + `01-pipeline.js` | **PASS.** Add Opportunity opened; saved `CSP Smoke Opportunity`, company `Local Example Ltd`, value USD 1,250 and 70% probability. Record rendered; its localStorage entry survived reload. Sibling JS loaded. No runtime or console errors. |
| `file://` | `02-scope.html` + `02-scope.js` | **PASS.** Entered client `CSP Smoke Client` and project `CSP Smoke Proposal`; added `CSP Smoke Service`, quantity 2 × USD 150; saved draft. USD 300.00 estimate rendered; client and line item were present in localStorage after reload. Sibling JS loaded. No runtime or console errors. |
| Same-origin `http://127.0.0.1:<ephemeral-port>` | `01-pipeline.html` + `01-pipeline.js` | **PASS.** Same flow and saved record as above; reload persistence verified. Same-origin sibling JS loaded. No runtime or console errors. |
| Same-origin `http://127.0.0.1:<ephemeral-port>` | `02-scope.html` + `02-scope.js` | **PASS.** Same client/project and 2 × USD 150 line-item flow as above; USD 300.00 rendered and reload persistence verified. Same-origin sibling JS loaded. No runtime or console errors. |

## Scope / remaining caveat

This verifies CSP and these two principal flows in Chromium, not a full regression suite. CSP intentionally allows same-origin scripts on HTTP and all `file:` scheme scripts; it blocks scripts from other network origins because neither `http:` nor `https:` is separately authorized. Same-origin hosting must still serve the page and `.js` from the same origin. No live public-server/GitHub-hosted deployment was tested.
