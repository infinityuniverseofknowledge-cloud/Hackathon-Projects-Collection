# FASTQ full-title preservation — 2026-12-31 T1

## Finding

At the reviewed PR #5 snapshot, both Helix parsers parsed the complete defline after `@` into a local `title` variable, then returned only the first whitespace-delimited token as `id`. Any description after that token—including a newer Illumina mate field such as `2:Y:18:ATCACG`—was discarded. This is metadata loss, not evidence that sequence or quality parsing was wrong. A regression fixture failed against the unmodified snapshot because the returned record had no `title` field.

## Change

- `FastqRecord` exposes optional `title`, the exact text after the leading `@`, including spaces and optional metadata. The parser always populates it; the interface marks it optional so existing consumers that construct records manually remain structurally compatible. `id` remains the first whitespace-delimited token.
- The embedded Helix parser returns the same field; the FASTQ import handoff retains it, and list/detail labels prefer the full title while bounding canvas text width.
- Paired-end metadata is preserved for inspection only. No mate pairing, order, run metadata, or SRA submission validation was added.

## Scientific scope

NCBI SRA's [FASTQ guide](https://www.ncbi.nlm.nih.gov/sra/docs/submitformats) describes an identifier plus optional information and documents paired-read indicators including newer Illumina text after whitespace. That makes retaining the header useful, but does not imply this parser recognizes or validates those indicators. The profile remains the existing IUPAC DNA/RNA plus Sanger/Phred+33 subset; Cock et al. describe incompatible FASTQ variants and general Sanger quality ASCII 33–126 ([NAR 38(6), 1767–1771, DOI 10.1093/nar/gkp1137](https://doi.org/10.1093/nar/gkp1137)). The parser is not a general FASTQ-conformance, Phred-64/Solexa, paired-end, or SRA validator.

## Evidence and limits

- Negative control against the PR #5 base (`f4b3a35383a9cf8e118c67ac613af854628f783b`) reproduced the defect: the old embedded parser returned the same `id` but no `title`; the candidate retains the full title while sequence and qualities stay unchanged.
- On the candidate, the focused Node suites passed **28/28** (embedded 18/18; differential/parity 10/10). The new checks cover the Illumina mate header and execute the actual import mapping callback to confirm `title` survives handoff; the canvas label source prefers `title` with bounded width. The embedded test parses every inline Helix script.
- The deterministic valid corpus compared 5,000 generated files; the bounded arbitrary-text parity corpus compared 5,000 inputs, with 281 accepted by both implementations and equal outputs. The embedded fixed-seed wrapped corpus covers 200 generated samples. These are regression/parity checks, not a format oracle.
- `node --check` passed for both test files; `git diff --check` passed. No TypeScript compiler, Vitest, browser interaction, GitHub CI, real sequencing dataset, or SRA submission was run in this cycle. No claim of full format conformance or product readiness is made.

## Review boundary

Changes are committed to the existing draft PR #5 head using ordinary, non-force commits; its base and `main` were not modified, and no unrelated PR was changed. No merge, deployment, product release, license change, dependency install, or force-push was performed.
