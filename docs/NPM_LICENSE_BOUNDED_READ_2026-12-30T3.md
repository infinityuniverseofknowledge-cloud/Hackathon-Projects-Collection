# npm license-reference audit: bounded manifest reads (2026-12-30 T3)

## Finding

`_read_tracked_manifest()` checked `stat().st_size` against the 512 KiB limit and then called `read_text()` without a read limit. A manifest that grew between those operations could bypass the pre-read size check and be fully allocated before the later scanner-level length check. This was a code-path finding; no live concurrent file-growth incident was observed.

## Change

The reader retains its preflight size check, opens the resolved path in binary mode, and reads at most `MAX_MANIFEST_BYTES + 1`. A result above the limit raises `OversizedManifestError`; UTF-8 decoding occurs only after the byte bound passes. This caps bytes read even if the file changes after `stat()`.

## Verification

- Targeted npm audit suite: 24/24 passed; complete `python3 -m unittest discover -s tools -v`: 56/56 passed on the PR #17 stack plus T3 change.
- Added two regressions: one asserts `read()` is called with exactly 512 KiB + 1 after a stale zero-byte `stat()`; another uses a real temporary file, appends oversized content after the reader opens it, and verifies rejection.
- The repo-wide npm audit returned both tracked manifests (`SoftwareSuites/helix-pro/package.json` and `SoftwareSuites/voltaic/package.json`) as `tracked_reference`, each targeting its tracked `LICENSE` file.
- Python source compilation and `git diff --check` passed. No packages were installed.
- Independent adversarial review identified a residual race: path/symlink checks precede `open()`, so a concurrent final-component replacement can redirect the open; a raced FIFO can also block before the byte-limited read. The byte cap does not eliminate this path race; T3 does not claim hostile-concurrent-filesystem safety.

## Current checkout inventory (offline)

`python3 tools/inventory.py` was rerun against the checkout rebased on PR #17. It reported 560 tracked paths, 10 recognized dependency manifests, 0 recognized common lockfile paths, 7 license-named paths, 1 notice file, and no root license. Exact Git tree counts reconcile the snapshots: `main` had 541 paths, PR #9's head 556, PR #17's head 559 (three added paths: the external-resource inventory tool, its tests, and its report), and the T3 candidate 560 (one additional path: this report). The ledger is modified, not an added path.

The 10 manifests are 5 Cargo (Forge workspace, its 3 child crates, and TORQUE_RS), 2 npm, 2 Python, and 1 Go. Forge defines 20 workspace dependency aliases. The npm manifests declare 41 dependency entries across 21 distinct names (20 shared; `lucide-react` appears only in Helix). `requirements.txt` lists `numpy>=1.24` and `flask>=3.0`; the adjacent `pyproject.toml` has an empty project dependency list and packages only `omega`; Aurora's `go.mod` has no `require` lines. `agi_core` is outside that setuptools package list, but its source imports NumPy and Flask and its requirements file lists both. The third-party notice says OMEGA 0.1.0 has no runtime/test dependencies; that claim aligns with the installable `omega` package's empty runtime list, while it does not describe the separately nested `agi_core` directory. This is a scope distinction, not proof that either area is complete.

Cargo metadata records the Forge workspace expression `MIT OR Apache-2.0`, three child crates with `license.workspace = true` (unresolved by this scanner), and TORQUE_RS `MIT`. The inventory finds no TORQUE_RS license/notice file and no license metadata or license-named file under OMEGA_AGI_FORGE; the project-local license status remains unresolved. Do not infer rights from package names or from another subproject's license. These are declaration/path observations, not resolution or legal conclusions.

## Scope and limits

This is a bounded-read correction, not a complete filesystem-race defense, npm dependency resolution, SPDX validation, license interpretation, legal clearance, vulnerability scan, browser test, or whole-repository build. No manifest, license text, product, or payment setting was changed.

The branch is based on PR #17's head `a251b46483d661cdb327bcd19a0db5c2a0573ad5`, itself stacked on PR #9's head `8bf47e18102de44b54d32bc35517e0ec130ca3fc`; PR #17 is an open draft and PR #9 had zero check runs at this check. The observed `main` head was `1a197177245769e28eed223cc41da51cb53242f1`; it was not modified. `GLOBAL_SOFTWARE_INNOVATION_LAB_EXECUTION_STATE.md` is absent from this candidate tree; `INFINITY_GITHUB_EVOLUTION_STATE.md` is the available checkpoint.
