# Infinity GitHub Evolution State

## Baseline and scope
- Baseline `main`: `62facd2eb0ff05c315dcc4262c63b49e0f1b1367`, inspected 2026-12-07. Repository-wide recursive tree and static pattern scan; not a complete individual security review.
- 538 tracked files, 158 directories, 238 HTML files; files are not necessarily distinct apps. 34 identical root/SoftwareSuites HTML pairs. Detailed evidence in `docs/GLOBAL_AUDIT_2026-12-07.md`.
- PR #1 (`ascension/six-html-safety-20261206`) remains separate and unmerged; its six app changes are not part of this branch.
- Run `python3 tools/inventory.py` from any directory in a Git checkout to generate a fresh machine-readable tracked-file and manifest inventory. This does not discover untracked files or verify actual runtime dependencies.

## This branch: verified work
- EcoGenesisAI (`SoftwareSuites/EcoGenesisAI`): validates finite numeric values and integer household sizes in the Python mirror and rejects huge integers without crashing. An HTML counterpart was tested locally but was not uploaded: the publication service refused the large file. Existing and new Python test functions: 26 passed using a standard-library runner. The root duplicate is unchanged and may diverge.
- New experimental `SoftwareSuites/CSVGuard`: local CSV parser and structural/formula-prefix review. 12 Node tests passed, including malformed input, multiline fields, invalid input-size limits and Unicode whitespace prefixes. The tool cannot guarantee detection or sanitization and is not security-certified. Browser UX, screen-reader accessibility, performance and third-party review remain unverified. No commercial readiness claimed.
- The EcoGenesis HTML remains unchanged on this remote branch; complete publication and browser testing are pending. No dependency installation, build of whole repository, or complete browser testing was performed.

## Safety and deferred patches
- Static warning counts are audit indicators, not proven vulnerabilities. Two code playgrounds execute user-supplied JS without isolation.
- Both Helix and Voltaic webhooks can acknowledge failed entitlement updates; checkout uses GET. Not production-ready; payment and contract terms require separate review. Licensing for commercial use is restricted or unresolved in some suites.
- Independent review found incorrect FASTQ sequence acceptance, RoomStudio3D imported-room containment gap, and ChessStudio overflow in drafted patches. These changes were excluded from this branch pending fixes and tests. CSV and EcoGenesis overflow review findings were fixed and tested.

## Tracks and next targets
1. Security: audit playground isolation and billing webhook retries with test fixtures; no live payments.
2. UX: audit keyboard/screen-reader behavior and run browser tests.
3. Engines: correct and independently test the rejected chess and room patches.
4. AI/data: validate the FASTQ parser against real format constraints before reuse.
5. Science: expand EcoGenesis numeric and calculation boundary tests; avoid clinical claims.
6. Infrastructure: inventory dependencies and compare duplicates before changing them.
7. Games/3D: verify import handling and geometric bounds.
8. Docs/tests/distribution: reconcile README, licensing, browser smoke tests and reproducible CI.

## Commercial status
No product in this branch is declared ready for sale. CSVGuard is an experimental offline utility, not a certified security product. `forge` is a candidate for later engineering assessment, not validated for release. Resolve rights and test deliverables before any sale or deployment.
