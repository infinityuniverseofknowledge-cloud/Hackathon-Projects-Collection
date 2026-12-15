# npm license audit: Unicode-safe JSON output (2026-12-15 T3)

## Reproduced issue

The bounded scanner accepts a valid JSON escape for an unpaired surrogate, such as `"license": "\ud800"`. The existing `ensure_ascii=False` output left that surrogate in the Python string; encoding the CLI JSON as UTF-8 raised `UnicodeEncodeError` instead of returning an inventory record. This was reproduced against the exact PR #8 scanner blob.

## Change and regression coverage

The CLI now serializes with `ensure_ascii=True`, yielding valid ASCII JSON escapes for all values while preserving the decoded value for JSON consumers. A regression test covers the hostile-but-valid input and confirms the rendered output is UTF-8 encodable and round-trips through `json.loads`. No dependency manifest, license declaration, notice or license text was changed.

## Verification

- 22/22 standard-library unit tests passed in memory after fetching the exact branch source and test files from GitHub.
- The GitHub recursive tree for the resulting candidate head was complete (`truncated=false`) and contained 555 blob paths. The two tracked `package.json` files were `SoftwareSuites/helix-pro/package.json` and `SoftwareSuites/voltaic/package.json`; both references resolved to tracked `LICENSE` paths.
- A normal local checkout test command and remote CI were not run. The sandbox reports no free disk and the shell runner is unavailable; this does not affect the in-memory Python test result.

## Limits

This is a serialization robustness fix, not SPDX validation or legal clearance. No browser tests, package installation, vulnerability analysis, full build, legal review or deployment occurred. `GLOBAL_SOFTWARE_INNOVATION_LAB_EXECUTION_STATE.md` returned HTTP 404 on the candidate branch; `INFINITY_GITHUB_EVOLUTION_STATE.md` is the available checkpoint.
