# External HTML resource inventory — 2026-12-25T3

## Scope

`tools/external_resource_inventory.py` is a standard-library-only offline report over Git-indexed `.html`/`.htm` files. It records explicit external `<script src>`, stylesheet/modulepreload/preload/prefetch `<link href>` (script/style only), and external `<base href>` values. It does not fetch URLs. Query strings, fragments, and URL user-info are omitted. ASCII tab, LF, and CR are removed before URL splitting so multiline HTML attributes do not hide a network target; other embedded ASCII controls and spaces are rejected. Each row retains file, line, column, tag, relation kind, normalized origin, and whether an `integrity` attribute is present.

Bounds: 4 MiB per HTML file, 5,000 recognized references per file, and 50,000 total. Git paths are NUL-separated; unsafe paths and symlinks are rejected. Invalid UTF-8, oversized files, and per-file reference-limit excesses are listed in `skipped_files`. Exceeding the total cap aborts instead of returning a partial inventory.

## Read-only baseline evidence

- Main snapshot: `1a197177245769e28eed223cc41da51cb53242f1`; recursive Git tree complete (`truncated=false`, 700 entries).
- Fetched all 241 HTML/HTM blobs from that immutable snapshot; every Git blob SHA-1 matched the tree; total 30,098,553 bytes; no fetch, decode, size, or hash errors.
- Exact committed parser result: 38 external resource references in 17 files; 9 distinct sanitized URLs across 3 origins; 0 rows with an `integrity` attribute; 0 external base hrefs. All 38 references are script loads; no external stylesheet/preload row appeared.
- Origin occurrences: `https://unpkg.com` 10, `https://cdn.jsdelivr.net` 15, `https://cdnjs.cloudflare.com` 13.
- One distinct URL has no version segment: `https://cdn.jsdelivr.net/npm/chart.js`. Eight URL paths include a version-bearing segment; that does not establish immutability, runtime use, ownership, or license compliance.

Distinct reported URLs:
- `https://cdn.jsdelivr.net/npm/chart.js`
- `https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/controls/OrbitControls.js`
- `https://cdn.jsdelivr.net/pyodide/v0.25.0/full/pyodide.js`
- `https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js`
- `https://unpkg.com/@babel/standalone@7.23.5/babel.min.js`
- `https://unpkg.com/react-dom@18.2.0/umd/react-dom.production.min.js`
- `https://unpkg.com/react@18.2.0/umd/react.production.min.js`
- `https://unpkg.com/three@0.134.0/build/three.min.js`
- `https://unpkg.com/three@0.160.0/build/three.min.js`

## Verification and limits

- 24 offline `unittest` cases passed in memory against the exact committed source and test files. In a checkout, reproduce with `python3 -m unittest discover -s tools -p 'test_external_resource_inventory.py' -v`.
- A deterministic 3,000-input URL-attribute probe, including tab/LF/CR and control-byte insertions, passed no-crash and redaction checks. A regression test covers whitespace-split scheme/path values. Mutation probes confirmed the tests detect query leakage and acceptance of an in-repository symlink.
- The published scanner itself does not issue network requests or install packages. The separate baseline census fetched public Git blobs and verified each Git object ID before applying the committed parser.
- A limited Chromium URL-constructor sanity check in a neutral `example.com` page confirmed the three tab/LF/CR normalization vectors. No repository page or target resource URL was loaded; this was not an application/browser-runtime test.
- This is not a license/provenance audit or vulnerability assessment. No live URL, browser, or runtime behavior was tested; no product HTML was edited. Inline JS imports/fetches/workers, CSS `@import`/`url()`, images/fonts/media, and base-resolved relative URLs are outside the report. External bases are listed separately. An `integrity` attribute's presence is not cryptographically validated.


## Follow-up 2026-12-27 T3: Chart.js pinning and CDN path-version inventory

- Rechecked the exact parent branch `evolution/html-external-resource-inventory-20261225t3` at `a251b46483d661cdb327bcd19a0db5c2a0573ad5` before editing. Its offline scan found 239 tracked/scanned HTML files, 38 external resource references in 17 files, 9 distinct URLs across 3 origins, no SRI attributes, and no external `base href`. The only versionless URL was `https://cdn.jsdelivr.net/npm/chart.js`, used by `SoftwareSuites/AetherOS/index.html` and `SoftwareSuites/OmegaOS/index.html`.
- The live npm registry metadata for `chart.js` reported version `4.6.4`, declared license `MIT`, and version publish time `2026-12-24T11:44:37.545Z` and package metadata updated `2026-12-24T11:44:37.847Z` (latest metadata: <https://registry.npmjs.org/chart.js/latest>; exact version record: <https://registry.npmjs.org/chart.js/4.6.4>). This is package metadata, not legal review or proof of rights for unrelated repository contents. No third-party source or license text was vendored or modified.
- Both pages now reference the explicit UMD artifact `https://cdn.jsdelivr.net/npm/chart.js@4.6.4/dist/chart.umd.min.js` and carry `crossorigin="anonymous"` plus SHA-384 SRI `sha384-QNblkbyxBIEDBeWMlGbRmPym07awAt0w3j/IL6gBfgQ85NJYarUUYonyyUpT8zPS`. The digest was computed from the exact 225,797-byte HTTPS response for that URL; the response returned HTTP 200, JavaScript content type, and `Access-Control-Allow-Origin: *`. This verifies the fetched bytes against the recorded digest, not browser execution.
- Extended the offline inventory with syntax-based version-segment indicators for jsDelivr npm paths, unpkg package paths, and cdnjs `/ajax/libs/` paths. CDNJS candidates must look version-shaped, avoiding a false positive where an unversioned URL's filename (for example `three.min.js`) occupies the expected path position. Tests also show npm tags/ranges are emitted as raw selectors, not resolved semantic versions. Summary counts distinguish references with and without a selector segment. These heuristics do not verify the remote package/version, inspect licenses, validate SRI values, or establish runtime use.
- A post-change scanner run over this sparse worktree found 239 tracked HTML paths, but only 108 files were readable; 131 omitted sparse-checkout paths were reported `unreadable_file`. The partial snapshot contained 12 external references in 4 files, 8 distinct URLs/3 origins, 2 SRI attributes and 11 recognized-CDN references with selectors. Both Chart.js rows resolved to the same pinned path. These partial totals must not be compared with the full parent baseline (38 references/17 files/9 URLs); the scanner correctly reports unreadable paths rather than pretending this is a full-tree scan.
- Added regression checks for the two app tags, SRI/CORS attributes, supported and unsupported CDN URL shapes, and summary counts. `PYTHONDONTWRITEBYTECODE=1 python3 -m unittest discover -s tools -p 'test_*.py' -v`: 27/27 passed, including the pre-existing 24 scanner tests. Python AST syntax checks passed for the scanner and both test modules; `git diff --check` passed. No browser, app runtime, CI, full build, package installation, legal review, product publication, or deployment was run.
- Work is isolated in `evolution/chartjs-cdn-pin-20261227t3`, based on the exact PR #17 head above. Existing local changes in the separate `evolution/npm-license-target-integrity-20261226t3` worktree were left untouched. `main`, PR #17 and PR #9 were not edited; no merge or force push occurred.


## Exact-version npm license metadata checked 2026-12-27

Fetched each package/version endpoint directly from the npm registry (`https://registry.npmjs.org/<package>/<version>`) and checked that returned `name` and `version` matched the requested artifact. These are publisher-declared SPDX-like `license` fields, not independent legal opinions or validation of bundled notices.

| Observed external resource | Package/version checked | Registry-declared license |
|---|---|---|
| `https://cdn.jsdelivr.net/npm/chart.js` → replaced by `https://cdn.jsdelivr.net/npm/chart.js@4.6.4/dist/chart.umd.min.js` | `chart.js@4.6.4` | MIT |
| `https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/controls/OrbitControls.js` | `three@0.128.0` | MIT |
| `https://cdn.jsdelivr.net/pyodide/v0.25.0/full/pyodide.js` | `pyodide@0.25.0` | Apache-2.0 |
| `https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js` | cdnjs asset; npm package/version mapping not verified | Not established |
| `https://unpkg.com/@babel/standalone@7.23.5/babel.min.js` | `@babel/standalone@7.23.5` | MIT |
| `https://unpkg.com/react-dom@18.2.0/umd/react-dom.production.min.js` | `react-dom@18.2.0` | MIT |
| `https://unpkg.com/react@18.2.0/umd/react.production.min.js` | `react@18.2.0` | MIT |
| `https://unpkg.com/three@0.134.0/build/three.min.js` | `three@0.134.0` | MIT |
| `https://unpkg.com/three@0.160.0/build/three.min.js` | `three@0.160.0` | MIT |

For each npm-backed row, the exact registry endpoint returned the requested package name and version. This does not independently establish that a CDN-served file's bytes match an npm tarball. The separate cdnjs `three.js/r128` URL is only classified by path; its bytes were not matched to a package release. npm `dist.integrity` values identify package tarballs, not individual CDN JavaScript files. Bundled/transitive notices, runtime use, copyright notices, and redistribution rights still need separate review before product redistribution.
