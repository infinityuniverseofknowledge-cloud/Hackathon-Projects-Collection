# Infinity GitHub Evolution State

## Baseline and scope
- Baseline `main`: `62facd2eb0ff05c315dcc4262c63b49e0f1b1367`, inspected 2026-12-07. Repository-wide recursive tree and static pattern scan; not a complete individual security review.
- 538 tracked files, 158 directories, 238 HTML files; files are not necessarily distinct apps. 34 identical root/SoftwareSuites HTML pairs. Detailed baseline evidence in `docs/GLOBAL_AUDIT_2026-12-07.md`.
- PR #1 (`ascension/six-html-safety-20261206`) remains separate and unmerged; its six app changes are not part of PR #2.
- Run `python3 tools/inventory.py` from the checkout root, or invoke its absolute path from another working directory, to print a fresh JSON inventory of tracked paths, recognized manifests/lockfiles, licenses and notices. It does not discover untracked files, resolve dependencies, or verify runtime use.
- The task-referenced `GLOBAL_SOFTWARE_INNOVATION_LAB_EXECUTION_STATE.md` was not found in this working copy or by repository-wide filename search; its root path is absent on `main` and PR #2. This existing evolution-state file remains the checkpoint; no duplicate state file was created.

## This branch: verified work
- EcoGenesisAI (`SoftwareSuites/EcoGenesisAI`): validates finite numeric values and integer household sizes in the Python mirror and rejects huge integers without crashing. An HTML counterpart was tested locally but was not uploaded: the publication service refused the large file. Existing and new Python test functions: 26 passed using a standard-library runner. The root duplicate is unchanged and may diverge.
- Experimental `SoftwareSuites/CSVGuard`: local CSV parser and structural/formula-prefix review. 21 Node tests passed: 15 parser/triage cases, including the reproduced U+0085 prefix and fixed-seed 1,200-row mixed UTF-16 corpus, plus 6 DOM-harness cases for stale-result clearing, oversized files, read failures and file-read races. The app now clears old results when input changes and prevents stale file reads replacing newer/manual input. This is not browser validation; screen-reader accessibility, performance, spreadsheet-specific behavior and third-party review remain unverified. Alerts are conservative triage, not sanitization or a security guarantee.
- Offline dependency/license inventory: 10 recognized dependency metadata paths and 7 files named as license files were found in the candidate index (one Forge Apache file is only an abbreviated notice); no root license text or recognized common lock/checksum file was found. The accompanying report distinguishes manifests from resolved dependencies, flags the `OMEGA_AGI_FORGE` `requirements.txt` / `pyproject.toml` mismatch, documents the TectonicOS `setup.py` false positive and its external Three.js CDN reference, and records rights gaps/ambiguities without asserting legal clearance. The initial standard-library test suite had 3 tests; the 2026-12-08 follow-up now has 5 tests covering notice and lockfile filename regressions, and all pass. No package installs, lockfile resolution, whole-repository build or vulnerability scan were run.
- `docs/DEPENDENCY_LICENSE_AUDIT_2026-12-07.md` preserves paths, declared requirements and scan limitations. Its original counts are from the candidate index at the time; the scanner only reports Git-tracked paths. Do not interpret the inventory as a complete source/asset license audit.
- The EcoGenesis HTML remains unchanged in the remote branch; complete publication and browser testing are pending.

## Safety and deferred patches
- Static warning counts are audit indicators, not proven vulnerabilities. Two code playgrounds execute user-supplied JS without isolation.
- Both Helix and Voltaic webhooks can acknowledge failed entitlement updates; checkout uses GET. Not production-ready; payment and contract terms require separate review. Some license notices have commercial-use conditions or unresolved scope; no rights are inferred for CSVGuard or all repository contents.
- Independent review found incorrect FASTQ sequence acceptance, RoomStudio3D imported-room containment gap, and ChessStudio overflow in drafted patches. These changes were excluded pending fixes and tests. CSV and EcoGenesis overflow review findings were fixed and tested.

## Tracks and next targets
1. Security: audit playground isolation and billing webhook retries with test fixtures; no live payments.
2. UX: audit keyboard/screen-reader behavior and run browser tests.
3. Engines: correct and independently test the rejected chess and room patches.
4. AI/data: validate the FASTQ parser against real format constraints before reuse.
5. Science: expand EcoGenesis numeric and calculation boundary tests; avoid clinical claims.
6. Infrastructure: extend dependency/source-reference inventory and compare duplicates before changing them.
7. Games/3D: verify import handling and geometric bounds.
8. Docs/tests/distribution: reconcile README, licensing, browser smoke tests and reproducible CI.

## Commercial status
No product in this branch is declared ready for sale. CSVGuard is an experimental offline utility, not a certified security product. The repository has no root license text in the scanned candidate index, and the CSVGuard files have no dedicated license file; contribution/distribution rights must not be inferred from unrelated suite licenses. `forge` is a candidate for later engineering assessment, not validated for release. Resolve rights and test deliverables before any sale or deployment.

## Follow-up 2026-12-08: notice and lockfile inventory

- Confirmed remotely that `SoftwareSuites/OMEGA_AGI_FORGE/THIRD_PARTY_NOTICES.md` is present in both `main` and PR #2 (same file blob), while `GLOBAL_SOFTWARE_INNOVATION_LAB_EXECUTION_STATE.md` is absent from both. The OMEGA notice's claim of no third-party runtime/test dependencies or copied implementation is recorded, not independently audited.
- Extended the offline inventory with underscore/hyphen-normalized notice filename-stem matching and bounded common lock/checksum filename recognition in a separate `dependency_lockfiles` field. Added tests for the actual OMEGA path, notice variants/near misses, lockfile examples/near misses, and the existing manifest/license cases. `NOTICE.rst` is recognized without matching generic `noticeboard` names.
- Tests: 5/5 standard-library unit tests passed; `compileall` passed. The candidate index scan returned 547 tracked paths, 10 dependency metadata paths, 0 recognized common lock/checksum paths, 7 license-named files, one recognized notice and `root_license_present: false`. This is the available local staged candidate index, not a separately fetched full remote tree; see `docs/INVENTORY_NOTICE_FOLLOWUP_2026-12-08.md` for scope and limits.
- No dependencies were installed. No browser tests, full build, package resolution, vulnerability scan, legal review, publication, or deployment occurred. Draft PR #3 is open from `evolution/notice-inventory-20261208t3`, stacked on PR #2, for review only; `main`, PR #1 and PR #2 head refs remain unchanged.


## Follow-up 2027-01-01 T3: bounded `setup.py` inventory reads

- Branch-local follow-up to the offline dependency inventory in draft PR #3. Revalidated PR #3 head `beef24b6e055af7d1ebcf892e0ce4f8f742fb649` and its base PR #2; this work is on a separate child branch. Related draft PR #26 bounds npm manifest reads, but this change is in the distinct Python `setup.py` classifier.
- `tools/inventory.py` now caps `setup.py` input at 1 MiB + 1 byte, rejects non-regular files and uses non-following/nonblocking open flags where supported. It adds `setup_py_scan_skips` so paths omitted due to size, type, decoding, syntax, or access are visible; static AST matching remains and no packaging script is executed.
- Regression suite: `python3 -B -m unittest discover -s tools -v` passed all 17 discovered tests after the final fallback-path test, including exact-limit acceptance, oversized file, measured max+1 read request, file growth after open, FIFO without blocking, invalid UTF-8, syntax/open failure reporting, final and parent-directory symlink rejection through safe-dir-fd and `lstat` fallback paths, POSIX/Windows/UNC traversal rejection, and Windows-separator rejection in the path opener. Python AST parsing, `python3 -B -m compileall -q tools`, and `git diff --cached --check` passed after the test changes. A local high-confidence credential-pattern scan found no matches in the five staged text files; GitHub Advanced Security scanning was unavailable because the repository does not have the feature enabled. The live CLI JSON scan also passed: 554 tracked paths, 10 recognized dependency metadata paths, 0 recognized common lock/checksum paths, 7 license-named files, 1 recognized notice, no root license, and no `setup.py` scan skips.
- `GLOBAL_SOFTWARE_INNOVATION_LAB_EXECUTION_STATE.md` is absent from this branch's file tree; retain this file as the existing checkpoint rather than creating a duplicate.
- No dependencies installed, package resolution, full repository build, browser/CI validation, legal review, product publication, deployment, or merge. The implementation and tests are pushed to the new review-only child branch `evolution/setup-inventory-bounded-parse-20270101t3`; this checkpoint and dated report are being added separately. `main` and the existing PR #3/#26 heads were not modified.
