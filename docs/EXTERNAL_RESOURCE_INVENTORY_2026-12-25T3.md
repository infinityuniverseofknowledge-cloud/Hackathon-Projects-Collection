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
