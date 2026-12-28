# EcoGenesis GitHub Pages publication comparison — 2026-12-28 T0

## Scope and branch state

Read-only publication check plus a fail-closed URL validation regression on the existing EcoGenesis comparison PR. No changes to `main`, GitHub Pages settings, or the HTML candidate.

- `main` was unchanged during this cycle.
- PR #10 remains open and draft at `017c4aef07b7d21b7f4b8339c0778eee8876eb1c`.
- PR #15 remains open and draft, based on `evolution/ecogenesis-api-redirect-guard-20261221t0` (`54f936a07fa4f1e050b0135e720f9ad2bd07e63a`). Its branch includes the path-encoding fix and tests (commits `f50a73ccf46dcc6efb99a67c3721854c9b5f5229` and `de2de4c8a3e2ca2a86959dcf644322ce965d9ae7`).
- The GitHub Checks API returned zero check runs for both PR heads; this is not a passing CI result.

## Live publication comparison

A direct HTTPS GET of `https://infinityuniverseofknowledge-cloud.github.io/Hackathon-Projects-Collection/SoftwareSuites/EcoGenesisAI/` returned HTTP 200, `text/html; charset=utf-8`, 133,505 bytes, with the final URL unchanged.

Git blob identities computed from the exact response bytes:

| Source | Size | Git blob SHA-1 |
|---|---:|---|
| Live Pages response | 133,505 | `bc0ea13d10312519ab0df8a8207edc3297c529a3` |
| `main` `index.html` | 133,505 | `bc0ea13d10312519ab0df8a8207edc3297c529a3` |
| Candidate `index.html` on PR #10 / #15 | 134,142 | `0ecd19a5a59f0cd3d815e3d2601371cf531ca04b` |

The live bytes match `main` exactly and do not match the candidate. The publication fix is therefore still not live. No merge or deployment was performed.

## Comparator hardening and tests

`SoftwareSuites/EcoGenesisAI/compare_published_page.py` now rejects a percent-encoded slash (`%2F`, case-insensitive) in a Pages path before network access. This closes an ambiguous path-identity case where an origin could decode an encoded separator without redirecting. Regressions cover rejected request paths, redirect destinations, and a final response URL. Existing sibling-path, URL, body-size, content-type, and encoding checks remain.

Validation against the exact committed PR #15 blobs:

- 60 Python unit tests passed across `test_compare_published_page.py`, `test_compare_remote_file.py`, and `test_logic.py`.
- 9 Node tests passed against the candidate HTML and `test_html_validation.js`.
- 1,200 generated encoded-slash path variants were rejected by the URL validator without network access.
- Negative control: running the same 9 Node tests against `main` produced 6 failures; one directly confirms fractional household input `2.5` is read as `2` on `main` (the candidate preserves `2.5` for validation). The other failures show additional candidate/main differences and are not attributed solely to this fractional-input issue.

The manual UI interaction in the cloud browser was stateful and not used as acceptance evidence. No browser pass is claimed.

## State-file check and limits

`GLOBAL_SOFTWARE_INNOVATION_LAB_EXECUTION_STATE.md` is absent from `main`, the EcoGenesis PR #15 branch, and `evolution/global-20261207`; no duplicate was created. `INFINITY_GITHUB_EVOLUTION_STATE.md` is absent from `main` and the EcoGenesis branch. It is present on `evolution/global-20261207` (blob `97da2cc564b96ab5a99da6a4474c755d5ff0a456`) and on the separate Chart.js PR #22 branch (blob `800ec095aafe6c9f94812741a7a124181247ac1c`); those unrelated branches were not modified.

PRs #10 and #15 remain drafts awaiting review; Pages still serves `main`. No merge, deployment, product publication, or change to another PR was performed.


## Cache and regression sensitivity addendum — 2026-12-28

A second live GET with a unique query and request `Cache-Control: no-cache` still returned the same 133,505-byte Git blob `bc0ea13d10312519ab0df8a8207edc3297c529a3`. The response reported `X-Cache: HIT`, `Age: 31`, `Cache-Control: max-age=600`, `Last-Modified: Sun, 13 Dec 2026 11:52:10 GMT`; the query variant was also a HIT. Therefore this cycle establishes the bytes clients currently receive, not the uncached Pages origin state. No purge or deployment was attempted.

Mutation sensitivity: the 18 path-comparison tests pass with the guard present; removing only the encoded-slash guard in an in-memory mutant causes 4/18 tests to fail. The mutant was not written to the repository.


## CLI end-to-end check — 2026-12-28

Executed the comparator script from code commit `de2de4c8a3e2ca2a86959dcf644322ce965d9ae7` with in-memory local artifacts and the public Pages URL. `main/index.html` returned exit 0 and `MATCH` at blob `bc0ea13d10312519ab0df8a8207edc3297c529a3`. The PR #10 candidate returned exit 1 and `MISMATCH`: local blob `0ecd19a5a59f0cd3d815e3d2601371cf531ca04b`, published blob `bc0ea13d10312519ab0df8a8207edc3297c529a3`. No repository files were written by this CLI check.
