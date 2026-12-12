# Cargo license-metadata inventory — 2026-12-11 T3

## Scope and provenance

This follow-up extends the offline filename inventory on PR #3's branch `evolution/notice-inventory-20261208t3` (head `beef24b6e055af7d1ebcf892e0ce4f8f742fb649`). The baseline `tools/inventory.py` and `tools/test_inventory.py` blobs were independently confirmed against that branch by SHA-1 (`6da070c128e67141284c6316f224bc0079a9be34` and `36d6239f8bc084da51da70341180a47583fb078f`). The Forge and TORQUE_RS Cargo manifests were also read from the same ref; their blobs match the inspected local copies (`0c7efbdd03cbd124b84fdc0948bfe87fddc85135` and `38c84ff24d73731c870bf53980005cad66746893`).

The execution used an isolated candidate copy. A separate pre-existing local worktree contained unrelated staged, unstaged, and untracked work; it was not edited or staged for this change. `main` and existing PR heads were not changed.

## Change

The inventory now emits `cargo_license_metadata` for literal, single-line quoted `license` and `license-file` fields in Cargo `[package]` and `[workspace.package]` sections. A package-level `license.workspace = true` is recorded as a `workspace_inheritance` marker, without resolving its value. The declared license-file path is normalized relative to the manifest and reported only if it remains inside the repository; a separate boolean indicates whether that normalized path is Git-tracked. Cargo manifests are read only when their resolved path remains within the repository and the manifest itself is not a symlink. This is descriptive metadata, not a rights determination.

The bounded scanner deliberately does not parse full TOML, interpret SPDX expressions, resolve workspace inheritance values, recognize escaped or multiline TOML strings, verify license text, or decide whether declared notices authorize use. It records only the literal `license.workspace = true` reference, not the resulting license expression. Invalid/missing/out-of-tree manifests are skipped. A tracked path flag is not proof that a license file exists or is legally sufficient.

## Observed candidate-index result

The available candidate index reported 547 tracked paths, 10 recognized dependency metadata paths, 0 lock/checksum filenames in the bounded name set, 7 license-named files, 1 recognized notice, and no root license. The new field produced five Cargo records: two direct declarations (`SoftwareSuites/forge/Cargo.toml` workspace package `MIT OR Apache-2.0`; `TORQUE_RS/Cargo.toml` package `MIT`) and three Forge child crate declarations of `license.workspace = true`. The three markers expose inheritance without resolving the effective values. This is the available staged candidate index, not a separately fetched full remote-tree count.

## Verification

- `python3 -m unittest discover -s tools -v`: 8/8 tests passed, including package/workspace section scoping, inheritance markers without resolution, ignored dependency/target sections, tracked and untracked license-file cases, traversal rejection, symlink escape rejection, filename regressions, and the `setup.py` false-positive guard.
- `python3 -m py_compile tools/inventory.py tools/test_inventory.py`: passed.
- An actual offline scan against the available 547-path candidate index returned the five Cargo records above.
- No packages were installed. No Cargo build, browser test, vulnerability scan, complete source/asset audit, legal review, publication as a product, or deployment was performed.

This is a narrow technical inventory improvement. It does not certify repository rights, resolve dependencies, or imply any release readiness. Preserve existing notices and obtain appropriate rights review before distribution or commercial use.
