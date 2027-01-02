# EcoGenesis Pages preflight — 2027-01-02 T0

## Refs and scope

- Read-only verification against immutable snapshots; no deployment, merge, or product HTML edit.
- Preflight tooling snapshot: PR #25 branch `evolution/ecogenesis-pages-cache-evidence-20261230t0`; first run used head `d28dfa049eb208cb8f25ec2efeca0944b019f112`. PR #25 is stacked on PR #23 (`0646199a8996b661e6cf592f984eb90827cbd82b`).
- Candidate HTML: PR #10 head `017c4aef07b7d21b7f4b8339c0778eee8876eb1c`; baseline `main` `1a197177245769e28eed223cc41da51cb53242f1`.

## Three-way comparison and controls

The PR #25 read-only CLI was run with local PR #10 `index.html`, candidate ref #10, baseline ref `main`, and the public EcoGenesis Pages URL.

- Candidate/local and GitHub target: 134,142 bytes; Git blob `0ecd19a5a59f0cd3d815e3d2601371cf531ca04b`; SHA-256 `304514d3212da3f76431965703211d20162fb212b2753e5368ddd53874924426`. Local bytes matched target.
- Baseline `main`: 133,505 bytes; Git blob `bc0ea13d10312519ab0df8a8207edc3297c529a3`; SHA-256 `e4a3677602603a46e1132f8811992a7066f08edc8a7d63bdf7787e95d2a9fe94`.
- Initial result: `PAGE_BYTES_MATCH_BASELINE_ONLY`, exit 1. Published bytes equaled baseline, not candidate. Initial response headers: `Age: 0`, `Cache-Control: max-age=600`, `ETag: "6b1e86ea-20981"`, `Last-Modified: Sun, 13 Dec 2026 11:52:10 GMT`, `X-Cache: MISS`.
- Repeated candidate check 1 and 2 both returned `PAGE_BYTES_MATCH_BASELINE_ONLY`, exit 1; the response remained baseline blob `bc0ea13d10312519ab0df8a8207edc3297c529a3`. Observed `X-Cache: HIT`, `Age: 142` then `143`, same ETag.
- Positive control using local `main`, target `main`, and PR #10 as baseline returned `PAGE_BYTES_MATCH_TARGET`, exit 0; local bytes matched target and published bytes. Its headers showed `X-Cache: HIT`, `Age: 143`, same ETag.
- The comparator distinguished the candidate mismatch from the matching-baseline control in these runs. Reads are sequential/non-atomic; repeated observations are not long-term stability evidence, and headers do not establish which ref was deployed.

## Browser smoke and QA

- In an isolated cloud browser, opened the public page `https://infinityuniverseofknowledge-cloud.github.io/Hackathon-Projects-Collection/SoftwareSuites/EcoGenesisAI/`, selected Compare, and observed the “How You Compare” screen with Energy `500.0 kWh/pp` and target `150`. Console reported 0 JS errors and 0 failed requests. This exercises only the currently published page, not the PR #10 candidate or Android.
- Re-fetched comparator and tests from immutable PR #25 snapshot; `python3 -m unittest discover -s tests -v`: 80 passed. `node --test tests/test_html_validation.js`: 9 passed.
- PR #25 check-run query returned zero CI check runs. No candidate-browser or Android test was run.
- PR #10 is still open and draft against `main`; its candidate remains different from current Pages bytes. This comparison does not determine why Pages serves those bytes and does not authorize publication.
- `GLOBAL_SOFTWARE_INNOVATION_LAB_EXECUTION_STATE.md` returned 404 on the PR #25 ref and was not created. `INFINITY_GITHUB_EVOLUTION_STATE.md` includes the checkpoint and follow-up smoke result. No edits to `main`, PR #10, or unrelated PR branches. No licence or product content changed.
