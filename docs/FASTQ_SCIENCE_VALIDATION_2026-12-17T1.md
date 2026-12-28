# FASTQ validation checkpoint — 2026-12-17 T1

## Scope and branch provenance

- Target: existing draft PR #5, `evolution/fastq-parser-validation-20261211t1`, observed at `ca28dd0d32945281e57d141af5ec5dd1bcd4668f` before this cycle. Its base is the separate draft PR #3 branch `evolution/notice-inventory-20261208t3`, observed at `beef24b6e055af7d1ebcf892e0ce4f8f742fb649`.
- Work was done in an isolated worktree/branch from the PR #5 head. No changes were made to `main`, PR #3, or other PR heads.
- `GLOBAL_SOFTWARE_INNOVATION_LAB_EXECUTION_STATE.md` is absent from both `main` and the PR #5 branch. `INFINITY_GITHUB_EVOLUTION_STATE.md` is present in PR #5 but absent from `main`; this checkpoint is linked from that branch's evolution state.

## Work and outcome

- Re-read the modular TypeScript parser and the embedded Helix HTML parser, their profile comments, and existing regression coverage. No new parser defect was reproduced, so the parser implementation and scientific data/factors were not changed.
- Added a deterministic property-style regression test to `SoftwareSuites/helix-pro/tests/embedded-fastq.test.cjs`. It uses seed `0x17dec202` to build 200 FASTQ inputs with 1–4 records each, varied IUPAC DNA/RNA symbols and case, Phred+33 printable qualities, LF/CRLF, independently wrapped sequence/quality lines, optional repeated titles, and optional final newline. The test compares each parsed result with the exact generated records and quality scores.
- Added `SoftwareSuites/helix-pro/tests/fastq-parity.test.cjs` and included it in `test:html-fastq`. The dependency-free Node test loads the modular and embedded parsers, then checks 500 fixed-seed valid files (1–4 records each) against expected IDs, normalized sequences, quality strings and scores, and requires both parsers to reject 12 malformed fixtures.
- Its modular-code runner erases only the currently reviewed TypeScript annotations and fails closed if that limited transformation no longer matches; execution in a Node VM is a smoke/parity check, not compilation, Vitest, or a replacement for them.

## Verification and limits

- Before this cycle: embedded Node suite 13/13 passed.
- The new embedded corpus test passed alone (1/1). Combined `node --test tests/embedded-fastq.test.cjs tests/fastq-parity.test.cjs`: 16/16 passed. `node --check` passed for both test files and `package.json` parses as JSON. The updated package script's exact Node command was run directly; `npm run` itself is unavailable because npm is absent. `git diff --cached --check` passed on all staged files.
- Environment has Node.js 20.19.2; `npm`, `npx`, `tsc`, Vitest and local `node_modules` are absent. No dependencies were installed. Full Vitest, TypeScript type-check, CI and browser tests remain unverified.
- GitHub reported zero check runs for the observed PR #5 head `ca28dd0d32945281e57d141af5ec5dd1bcd4668f`; this is not a remote test pass.
- The checked profile is the repository's bounded IUPAC DNA/RNA + Sanger/Phred+33 parser: printable quality bytes 33–126, wrapped lines, CRLF and optional repeated-title matching. These tests validate parsing/score mapping only, not biological interpretation, downstream scientific results, clinical use, every FASTQ variant, or product readiness.
- No merge, force-push, deployment, product publication, dependency install or license-file change was made.

## Follow-up 2026-12-24 T1

- Reconciled the open draft PR #5 before work: branch `evolution/fastq-parser-validation-20261211t1` at `c30914559ce8047dc13f3383ea245dca9845a6b1`, based on PR #3 branch `evolution/notice-inventory-20261208t3` at `beef24b6e055af7d1ebcf892e0ce4f8f742fb649`; GitHub reported zero check runs for the observed PR head (absence of checks, not a pass). The separate requested `GLOBAL_SOFTWARE_INNOVATION_LAB_EXECUTION_STATE.md` is absent on that branch and on observed `main`; `INFINITY_GITHUB_EVOLUTION_STATE.md` is present on PR #5 and absent on `main`.
- Added a bounded compatibility case to both FASTQ parsers: when the full header is `@read-17 description metadata`, allow the `+` line to repeat either the complete title or only the first-word ID `read-17`; other mismatches remain rejected. This parser policy is intentionally stated rather than presented as universal conformance: literature and libraries vary between “same identifier” wording and requiring an identical repeated title (Cock et al., 2010, DOI 10.1093/nar/gkp1137; NCBI SRA File Format Guide; Biopython QualityIO; FASTX.jl format documentation).
- Added regression coverage for the embedded page compiling every inline script as JavaScript. It caught an actual syntax error where unescaped backticks in a Rust example comment closed a Helix template literal; fixed only the comment delimiters. The same HTML file had four U+2212 minus characters inside executable Ramachandran plot arithmetic; changed those to ASCII minus so the expressions parse. These are syntax/representation fixes, not scientific recalibration.
- Verified in an isolated worktree derived from the observed PR #5 head: `node --test SoftwareSuites/helix-pro/tests/embedded-fastq.test.cjs SoftwareSuites/helix-pro/tests/fastq-parity.test.cjs` — 19/19 passed. Both test files passed `node --check`; `git diff --check` passed. The VM-based `.ts` parity runner is not `tsc` or Vitest.
- Node.js 20.19.2 is available; npm, npx, Vitest, `tsc`, and local `node_modules` are absent. No dependencies installed. Full CI, TypeScript type-check, package `npm run` invocation, full format conformance and biological validity remain unverified. No merge, force-push, deployment, publication of a product, license change, or `main` modification.


## Follow-up — test-generator and quality-offset audit (2026-12-26 T1)

Correction to the prior corpus description: the fixed-seed LCG used `% 4` on its low bits, and the checked-in 500-file generator actually produced 500 single-record files despite intending 1–4 records. T1 now samples the high bits for bounded choices and asserts that all record counts 1–4 and both LF/CRLF occur. The parity corpus now contains 5,000 files; it contains 12,537 records across 5,000 inputs (1,218/1,257/1,295/1,230 files with 1/2/3/4 records). A new regression also checks an encoding-ambiguous quality byte: `h` (ASCII 104) maps to Q71 under the declared +33 profile (while +64 would yield Q40), and the embedded UI continues to disclose `Phred+33 assumido`.

This verifies deterministic parser behavior and variant disclosure only. It does not infer file provenance, validate sequencing quality, or establish biological or clinical correctness.


### Bounded differential fuzz follow-up (2026-12-26 T1)

At candidate head `184835c8a6670316636bbb6a103de6beda97d7b7`, a reproducible 5,000-input text corpus varied line endings, short lines, ASCII/control/non-ASCII characters, and malformed fragments. Embedded and modular parsers had no acceptance or output mismatches; both parsed 281 inputs. This is a cross-implementation parity smoke test, not an independent format-validity oracle. The same parity fuzz test fails against the observed `main` snapshot, so it also distinguishes the candidate from that baseline.


### Non-IUPAC sequence regression and baseline control (2026-12-26 T1)

The candidate now has a direct rejection fixture for `@bad\n~@C\t@~@\n+\n!!!!!!!\n`; both implementations reject punctuation/control bytes in sequence data. Re-running the final suite against the observed `main` snapshot failed 10/17 embedded tests and 4/6 parity tests. The main HTML also fails JavaScript compilation at `Unexpected identifier 'torsions'`. These are negative-control results, not CI or browser validation.

### Complete quality-byte coverage across both parsers (T1)

At candidate code snapshot `79b6148`, the parity suite now maps all 94 printable Sanger bytes (ASCII 33-126) to Phred+33 Q0-93 in both parser implementations and rejects adjacent byte values 32 and 127. The candidate passed embedded 17/17 and parity 7/7; the `main` negative control failed 10/17 and 5/7 respectively. The import path stores raw qualities but does not consume the parsed `qscores` downstream; this validates parser behavior, not a quality-based biological analysis.



## Follow-up 2026-12-28 T1 — exact-head regression and science review

The prior PR body named `eedfc5…` as current. At the start of this follow-up PR #5 was at `777078de6321665a0fbb8aeccb77cf8b2d30f8d3`; a test-only commit moved it to `e87a0c4d6d2d38f829b17ac3bf1e0d384e81764b`, now confirmed by both the PR endpoint and a cache-busted branch read. The parser implementation was not changed in this follow-up.

- At pre-update head `777078…`, both Node suites passed 24/24; `node --check` passed for both `.cjs` files. At exact post-update head `e87a0c4…`, the two suites passed 25/25 with Node v20.19.2 (`node --test`, 896 ms); `node --check` again passed for both.
- Added a deterministic exhaustive regression: all 128 ASCII values as one-character sequence inputs; all 32 upper/lower declared IUPAC symbols crossed with quality codes 0–127 (4,096 cases per parser); and six Unicode lookalikes. Only ASCII qualities 33–126 are accepted and mapped to `code - 33`.
- Mutation checks used disposable `/dev/shm` copies only: accepting DEL (127) caused 3/25 test failures; wrong embedded +64 mapping, 13/25; wrong modular mapping, 5/25; deleting valid `B`, 4/25; accepting `X`, 2/25. No mutants were pushed.
- Re-measured deterministic corpus: 5,000 generated valid files, 12,537 records (1/2/3/4-record files: 1,218/1,257/1,295/1,230), 2,493 LF and 2,507 CRLF. Bounded arbitrary-text parity test: 5,000 inputs, 281 accepted by both; this is parity coverage, not a format-validity oracle.
- Science scope cross-checked against Cock et al. (2010), DOI [10.1093/nar/gkp1137](https://doi.org/10.1093/nar/gkp1137), and [NCBI SRA submission formats](https://www.ncbi.nlm.nih.gov/sra/docs/submitformats/). Encoding needs provenance; this parser explicitly assumes Sanger/Phred+33 and does not infer historical offsets. Independent review found no new reproducible defect within the declared profile.

**Limits:** no `tsc`/Vitest, no browser test of the candidate, and GitHub returned zero check-runs. No product listing, merge, deployment, `main` change, or license-file change. PR #5 remains draft pending maintainer review.
