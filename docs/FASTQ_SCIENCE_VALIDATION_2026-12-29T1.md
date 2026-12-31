# FASTQ science and focused typecheck — 2026-12-29 T1

## Scope and exact input

This follow-up starts from PR #5 head `d98e5818c5f7c65255b21154697742d199a3d5a5` (branch `evolution/fastq-parser-validation-20261211t1`, stacked on PR #3). The parser, embedded HTML, and two Node test files were fetched at that exact commit and byte-compared with the tested snapshot. No parser runtime logic was changed in this follow-up.

## Scientific compatibility review

- NCBI's [SRA File Format Guide](https://www.ncbi.nlm.nih.gov/sra/docs/submitformats) describes multiple FASTQ variants. Its Phred-33 table lists a permitted character expression ending in `A-I`, which tops out at ASCII 73 (Q40 under offset 33). This is an SRA submission profile, not a universal bound for Sanger FASTQ.
- Cock et al., [The Sanger FASTQ file format for sequences with quality scores, and the Solexa/Illumina FASTQ variants](https://doi.org/10.1093/nar/gkp1137), Table 1, gives Sanger `fastq-sanger` ASCII 33–126, offset 33, PHRED 0–93. This supports the parser's general Sanger printable-byte range. The correct conclusion is to keep these profiles distinct, not silently clamp general FASTQ to the SRA table.
- The NCBI guide also specifies paired-end submission as ordered forward/reverse files or alternating interleaved records, with recognized `/1`/`/2` and newer Illumina mate indicators. The Helix parser returns records independently; it does not establish pairing or validate mate order. Its `id` extraction retains a `/1`/`/2` suffix when it is in the first token, but discards description text after whitespace, where the newer Illumina mate indicator may appear. Do not describe this importer as an SRA paired-end validator.
- The implemented profile remains intentionally narrow: IUPAC DNA/RNA symbols and Sanger/Phred+33 ASCII, with wrapped sequence/quality lines. It does not auto-detect Phred-64/Solexa or validate SRA submission metadata. No new parser defect was reproduced from these findings.

## Changes and verification

- Added `typecheck:fastq` to `SoftwareSuites/helix-pro/package.json` and `tsconfig.fastq.json` with strict, no-emit TypeScript checking scoped to `lib/bio/parse/fastq.ts`.
- On the byte-verified PR #5 head and Node v20.19.2, `node --test tests/embedded-fastq.test.cjs tests/fastq-parity.test.cjs` passed 25/25 (about 0.95 seconds). The parity test also generated 5,000 bounded text inputs; 281 were parsed by both implementations with equal results. This is parity evidence, not a format-validity or biological-data oracle.
- `node --check` passed for both test files.
- TypeScript 5.6.3 `tsc --project tsconfig.fastq.json` exited 0. The compiler was run from an isolated temporary copy; it was not installed into the repository.

## Limits

The environment has Node but no `npm` executable, so the npm wrapper script itself could not be invoked; the exact `tsc` command in that script was run directly. Full Vitest, browser testing, CI, real biological FASTQ datasets, paired-end validation, and an SRA upload were not run. No deployment, merge, product publication, license change, or edit to `main` was made. Keep PR #5 in draft pending normal review.
