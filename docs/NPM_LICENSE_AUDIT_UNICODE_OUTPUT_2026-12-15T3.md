# npm license audit: Unicode-safe JSON output (2026-12-15 T3)

## Reproduced issue

The bounded scanner accepts a valid JSON escape for an unpaired surrogate, such as `"license": "\ud800"`. The existing `ensure_ascii=False` output left that surrogate in the Python string; encoding the CLI JSON as UTF-8 raised `UnicodeEncodeError` instead of returning an inventory record. This was reproduced against the exact PR #8 scanner blob.

## Change and regression coverage

The CLI now serializes with `ensure_ascii=True`, yielding valid ASCII JSON escapes for all values while preserving the decoded value for JSON consumers. A regression test covers the hostile-but-valid input and confirms the rendered output is UTF-8 encodable and round-trips through `json.loads`. No dependency manifest, license declaration, notice or license text was changed.

## Verification

- 22/22 standard-library unit tests passed in memory after fetching the exact branch source and test files from GitHub.
- The final GitHub recursive tree was complete (`truncated=false`) and contained 556 blob paths. Its two tracked `package.json` files (`SoftwareSuites/helix-pro` and `SoftwareSuites/voltaic`) both reference tracked `LICENSE` paths.
- A bounded filename-based census found 10 recognized manifests: five `Cargo.toml`, two `package.json`, one `pyproject.toml`, one `requirements.txt`, and one `go.mod`. Five Cargo license fields comprise workspace `MIT OR Apache-2.0`, three `workspace = true` inheritances, and `TORQUE_RS` `MIT`. The npm manifests declare 41 dependency entries over 21 unique names (20 shared); no common lockfiles in the checked patterns, so versions are not resolved. Eight license-named paths include seven conventional license texts and `OMEGA_AGI_FORGE/LICENSE_AUDIT.md`; no `NOTICE`-named files or `.github/workflows` entries were tracked. Metadata only, not a completeness or legal-clearance claim.
- The 22/22 unit tests now include a deterministic CLI round-trip across all 2,048 unpaired surrogate code points; output was ASCII JSON and values round-tripped exactly.
- A normal local checkout test command and remote CI were not run. The sandbox reports no free disk and the shell runner is unavailable; this does not affect the in-memory Python test result.

## Limits

This is a serialization robustness fix, not SPDX validation or legal clearance. No browser tests, package installation, vulnerability analysis, full build, legal review or deployment occurred. `GLOBAL_SOFTWARE_INNOVATION_LAB_EXECUTION_STATE.md` returned HTTP 404 on the candidate branch; `INFINITY_GITHUB_EVOLUTION_STATE.md` is the available checkpoint.
