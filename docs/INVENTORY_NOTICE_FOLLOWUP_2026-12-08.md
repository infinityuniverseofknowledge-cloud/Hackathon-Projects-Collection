# Inventory follow-up — third-party notice filenames (2026-12-08)

## Finding

The existing offline inventory used by the `evolution/global-20261207` candidate recognized `NOTICE`, `NOTICE.md`, `NOTICE.txt`, and `NOTICE-*` names, but missed the tracked file `SoftwareSuites/OMEGA_AGI_FORGE/THIRD_PARTY_NOTICES.md`. Remote GitHub reads confirmed this path is present in both `main` and PR #2, with the same blob SHA (`4833a926596e097fdf4719422413b6d0fd619f7e`). The referenced `GLOBAL_SOFTWARE_INNOVATION_LAB_EXECUTION_STATE.md` is absent from both branches; the existing `INFINITY_GITHUB_EVOLUTION_STATE.md` remains the checkpoint.

The OMEGA notice states that version 0.1.0 has no third-party runtime/test dependencies and no copied third-party implementation. That statement is recorded as source-file content, not independently verified as a complete provenance or rights audit.

## Change

`tools/inventory.py` now normalizes underscore/hyphen separators and classifies notice filename stems, including `THIRD_PARTY_NOTICE(S)` and concatenated `THIRDPARTY_NOTICE(S)` variants. Stem-boundary checks avoid broad matches such as `THIRD_PARTY_NOTICEBOARD.md`; common `NOTICE` extensions such as `.rst` are recognized as well. No package or runtime dependency was added, and no license text was altered.

`tools/test_inventory.py` now includes the actual OMEGA path in the inventory fixture, positive filename-variant cases and negative near-miss cases.

## Verification

- `python3 -m unittest discover -s tools -v`: 4 tests passed.
- `python3 -m compileall -q tools`: passed.
- A fresh inventory call against the available candidate checkout's Git index listed 547 tracked paths, 10 recognized manifests, 7 license-named files, the OMEGA notice path, and no root license file. The checkout is based at the recorded `main` SHA with PR #2 candidate files staged in its index; this count is not asserted as a freshly fetched remote-tree count. Untracked paths remain outside the scanner's scope.
- The scanner and test work was conducted in an isolated copy; the shared checkout was not edited. PR #1, PR #2 and `main` were not changed by this follow-up.

## Limits

This is a filename-based, offline inventory regression fix. It does not resolve package versions, inspect every source import or asset, validate the contents of every notice, establish ownership or distribution rights, run vulnerability analysis, install dependencies, perform a whole-repository build, or execute browser tests. The repository still has no root license text in the scanned candidate index; unresolved/ambiguous project rights remain unresolved.
