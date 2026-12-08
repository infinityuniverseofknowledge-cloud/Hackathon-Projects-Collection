# Inventory follow-up — notice and lockfile coverage (2026-12-08)

## Findings

The existing offline inventory used by the `evolution/global-20261207` candidate recognized `NOTICE`, `NOTICE.md`, `NOTICE.txt`, and `NOTICE-*` names, but missed the tracked file `SoftwareSuites/OMEGA_AGI_FORGE/THIRD_PARTY_NOTICES.md`. Remote GitHub reads confirmed this path is present in both `main` and PR #2, with the same blob SHA (`4833a926596e097fdf4719422413b6d0fd619f7e`). The referenced `GLOBAL_SOFTWARE_INNOVATION_LAB_EXECUTION_STATE.md` is absent from both branches; the existing `INFINITY_GITHUB_EVOLUTION_STATE.md` remains the checkpoint.

The OMEGA notice states that version 0.1.0 has no third-party runtime/test dependencies and no copied third-party implementation. That statement is recorded as source-file content, not independently verified as a complete provenance or rights audit.

The available candidate checkout index contains 10 recognized dependency metadata paths and no path matching the scanner's bounded common lock/checksum filename set. It also contains 7 license-named files, the OMEGA notice, and no root license file. These are candidate-index counts, not a newly fetched exact remote-tree inventory.

## Changes

`tools/inventory.py` now normalizes underscore/hyphen separators and classifies notice filename stems, including `THIRD_PARTY_NOTICE(S)` and concatenated `THIRDPARTY_NOTICE(S)` variants. Stem-boundary checks avoid broad matches such as `THIRD_PARTY_NOTICEBOARD.md`; common `NOTICE` extensions such as `.rst` are recognized as well.

The scanner now returns a separate `dependency_lockfiles` list for a bounded set of common lock/checksum filenames across npm, pnpm, Yarn, Bun, Cargo, Go, Python, Composer, Gradle, Deno, and Nix. The existing `dependency_manifests` field remains unchanged for compatibility. Filename classification does not parse or validate lockfile contents, pinning, integrity hashes, or resolved dependency trees.

`tools/test_inventory.py` covers the actual OMEGA notice path, positive notice variants and false-positive near misses, lockfile fixtures and near misses, manifest/license classification, and `setup.py` detection.

## Verification

- `python3 -m unittest discover -s tools -v`: 5 tests passed.
- `python3 -m compileall -q tools`: passed.
- Inventory against the available candidate checkout Git index: 547 tracked paths, 10 recognized dependency metadata paths, 0 recognized lock/checksum paths, 7 license-named files, 1 notice, and no root license. The index includes staged candidate changes; this is not a separately fetched exact remote-tree count. Untracked paths remain outside the scanner's scope.
- PR #3 is a draft stacked on PR #2 for review. `main`, PR #1, and PR #2 head refs remain unchanged.

## Limits

This is a filename-based, offline inventory improvement. It does not resolve package versions, inspect every source import or asset, validate the contents of every notice, establish ownership or distribution rights, run vulnerability analysis, install dependencies, perform a whole-repository build, or execute browser tests. The repository still has no root license text in the scanned candidate index; unresolved/ambiguous project rights remain unresolved.
