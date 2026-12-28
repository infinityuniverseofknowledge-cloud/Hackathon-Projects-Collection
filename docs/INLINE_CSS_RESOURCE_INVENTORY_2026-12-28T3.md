# Inline CSS external-resource inventory — 2026-12-28 T3

## Change

Added `tools/inline_css_resource_inventory.py` as a separate standard-library scanner for external references inside HTML inline `<style>` blocks and `style` attributes. It deliberately complements, rather than modifies, `tools/external_resource_inventory.py`.

The implementation reads Git-tracked HTML/HTM paths through the existing scanner's bounded, symlink-rejecting reader and URL sanitizer. It recognizes `@import` and CSS `url()` candidates; comments/strings are skipped, data/local/fragment/relative URLs are excluded, and credentials/query/fragment are redacted by the shared sanitizer. Output counts imports, URL functions, files, unique sanitized URLs and origins. No network, packages, browser, or product HTML changes.

## Boundaries

This is a conservative static candidate inventory, not a CSS parser or runtime network audit. It does not inspect linked `.css` files, JavaScript/CSSOM, escaped CSS identifiers or CSS escape sequences; malformed/ambiguous unquoted URLs are discarded. It normalizes HTML/CSS line endings for line positions. A style-attribute hit is located at the opening tag (its column is not the exact token column). A result does not prove the browser fetched the resource.

## Verification

- New tests: 24/24 passed. Existing HTML inventory regressions: 24/24 passed (48/48 combined). All are Python standard-library, offline tests.
- The deterministic 300-case mutation test and explicit malformed URL, URL-spacing, byte-limit, credential/query-redaction, CR/LF/FF position, tracked-path, symlink, and output-summary tests passed.
- Independent adversarial review found permissive `url (` matching, malformed unquoted parentheses, and LF-only position accounting. All were corrected and regression-tested before publication.
- Smoke scan used a local sparse checkout at a different HEAD (`9c1f2ce…`); the base scanner blob exactly matched remote PR #22's `92affd4…`. That checkout had 239 tracked HTML paths: 108 readable and 131 skipped, so this is not a full-repository census. It returned 2 CSS `@import` references in 2 files, 1 unique sanitized URL and 1 origin. The existing HTML-tag scanner separately returned 12 references in 4 files. These figures describe that partial local snapshot only.
- Revalidated exact remote PR #9 license-audit source/tests: 30/30 standard-library tests passed after fetching its four relevant files; the `tools/inventory.py` and `tools/test_inventory.py` blobs match GitHub SHAs `e98c3d…` and `825790…`. This is regression verification, not a new full tree audit. PR #9's recorded census says 556 blobs and 10 recognized manifests, no common lockfile, five Cargo license fields, and 41 npm declarations across 21 names; those census figures were not recomputed in this cycle.
- A separate local license worktree was stale (`4f95d24…`, while remote PR #9 head was `8bf47e1…`) and contained a pre-existing untracked `tools/__pycache__/`; it was not used for remote counts and left untouched.

## Limits

No full checkout/build, browser QA, CI, vulnerability scan, resolved dependency graph, legal clearance, merge, deployment, or product publication. The root `GLOBAL_SOFTWARE_INNOVATION_LAB_EXECUTION_STATE.md` path was absent on the inspected PR #22 head; this checkpoint file remains the available state record. Candidate branch is intended to remain a draft stacked on PR #22, itself stacked on PR #17. `main` and existing PR heads are not to be modified.
