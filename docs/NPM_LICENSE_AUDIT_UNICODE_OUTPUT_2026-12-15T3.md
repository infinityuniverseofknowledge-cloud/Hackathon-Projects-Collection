# npm license audit: Unicode-safe JSON output (2026-12-15 T3)

## Reproduced issue

The Python standard-library `json` decoder accepts input containing an escaped unpaired surrogate, such as `"license": "\ud800"`. The existing `ensure_ascii=False` output left that surrogate in the Python string; encoding the CLI JSON as UTF-8 raised `UnicodeEncodeError` instead of returning an inventory record. This was reproduced against the exact PR #8 scanner blob.

## Change and regression coverage

The CLI now serializes with `ensure_ascii=True`, yielding valid ASCII JSON escapes for all values while preserving the decoded value for JSON consumers. A regression test covers the edge-case input and confirms the rendered output is UTF-8 encodable and round-trips through `json.loads`. No dependency manifest, license declaration, notice or license text was changed.

## Verification

- 22/22 standard-library unit tests passed in memory after fetching the exact branch source and test files from GitHub. The CLI regression enumerates all 2,048 unpaired surrogate code points and verifies ASCII-only output plus exact JSON round-trip.
- The final GitHub recursive tree was complete (`truncated=false`) and contained 556 blob paths. Its two npm manifests both reference tracked `LICENSE` paths.
- A bounded filename census found 10 recognized manifests: five `Cargo.toml`, two `package.json`, one `pyproject.toml`, one `requirements.txt`, and one `go.mod`. Cargo declares workspace `MIT OR Apache-2.0`, three inherited crate values and `TORQUE_RS` `MIT`; Forge defines 20 workspace dependency aliases. The npm manifests have 41 entries over 21 unique names (20 shared; Helix alone adds `lucide-react`); both say `SEE LICENSE IN LICENSE`. Python has two lower-bound requirements (`numpy>=1.24`, `flask>=3.0`); `pyproject.toml` contains no project dependency/license declaration. Aurora `go.mod` has no `require` entries. No common lockfile patterns were tracked, so versions are unresolved. Eight license-named paths include seven conventional texts and `OMEGA_AGI_FORGE/LICENSE_AUDIT.md`; no `NOTICE`-named files or `.github/workflows` entries were tracked. Metadata only, not legal clearance.
- A normal local checkout test command and remote CI were not run. The sandbox reports no free disk and the shell runner is unavailable; this does not affect the in-memory Python test result.

## Limits

This is a serialization robustness fix, not SPDX validation or legal clearance. No browser tests, package installation, vulnerability analysis, full build, legal review or deployment occurred. `GLOBAL_SOFTWARE_INNOVATION_LAB_EXECUTION_STATE.md` returned HTTP 404 on the candidate branch; `INFINITY_GITHUB_EVOLUTION_STATE.md` is the available checkpoint.
