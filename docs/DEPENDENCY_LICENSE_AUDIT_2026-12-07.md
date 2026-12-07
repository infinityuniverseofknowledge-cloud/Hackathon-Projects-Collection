# Dependency and license inventory — 2026-12-07

## Scope and limits

Static inventory of Git-tracked paths in the candidate checkout for PR #2. The recorded `main` baseline is `62facd2eb0ff05c315dcc4262c63b49e0f1b1367` with 538 tracked files; the local Git index at the time of the scan included staged candidate additions, while untracked report/test files were excluded. The inventory command does not resolve versions, install packages, query vulnerability databases, audit every source import, or establish ownership. No whole-repository build or browser test was run. This is a technical screening, not legal advice or a license-compliance certification.

`python3 tools/inventory.py` reports recognized dependency/lock manifests, license-text files and notices. Its `setup.py` check parses Python AST and only counts a file when it imports a supported packaging `setup()` API and calls it. This avoids treating the unrelated embedded application script `SoftwareSuites/TectonicOS/setup.py` as package metadata.

## Recognized dependency manifests

Ten tracked files were identified:

- `SoftwareSuites/OMEGA_AGI_FORGE/agi_core/requirements.txt` — `numpy>=1.24`, `flask>=3.0`.
- `SoftwareSuites/OMEGA_AGI_FORGE/pyproject.toml` — build requirement `setuptools>=68`; project `dependencies = []`. This differs from the sibling `requirements.txt`, so install paths can produce different runtime environments.
- `SoftwareSuites/aurora/go.mod` — declares Go 1.22 and no direct module requirements.
- `SoftwareSuites/forge/Cargo.toml` plus its three crate manifests — workspace dependencies include `anyhow`, `thiserror`, `serde`, `serde_json`, `toml`, `sha2`, `hex`, `walkdir`, `glob`, `rayon`, `clap`, `tokio`, `reqwest`, `axum`, `notify`, `tracing`, `tracing-subscriber`, `indicatif`, `chrono`, and `dashmap`; CLI/core tests also declare `assert_cmd`, `predicates`, and `tempfile`.
- `SoftwareSuites/helix-pro/package.json` — 11 direct runtime declarations: `@stripe/stripe-js ^4.7.0`, `@supabase/ssr ^0.5.2`, `@supabase/supabase-js ^2.45.4`, `clsx ^2.1.1`, `lucide-react ^0.451.0`, `next 14.2.15`, `react/react-dom ^18.3.1`, `stripe ^17.2.0`, `tailwind-merge ^2.5.3`, `zustand ^5.0.0`. Ten dev declarations: `@types/node ^22.7.5`, `@types/react ^18.3.11`, `@types/react-dom ^18.3.1`, `autoprefixer ^10.4.20`, `eslint ^8.57.1`, `eslint-config-next 14.2.15`, `postcss ^8.4.47`, `tailwindcss ^3.4.13`, `typescript ^5.6.3`, `vitest ^2.1.2`; Node engine is `>=20.0.0`.
- `SoftwareSuites/voltaic/package.json` — same direct runtime declarations except no `lucide-react` (10 runtime entries); the same ten dev dependency declarations and Node engine are present.
- `TORQUE_RS/Cargo.toml` — direct dependencies `serde` and `serde_json`; metadata says MIT.

No tracked lockfiles were found among the recognized npm, Cargo, Go and Python lockfile names (`package-lock.json`, `pnpm-lock.yaml`, `yarn.lock`, `Cargo.lock`, `go.sum`, and common Python lockfiles). This is a filename-based scan, not proof that every possible lock format was covered. Manifest entries are declared requirements, not evidence of installed or resolved packages. Ranges and transitive selections are not frozen by this inventory; no version resolution or vulnerability scan was performed.

`SoftwareSuites/TectonicOS/setup.py` is not a packaging manifest: AST inspection found standard-library Python imports and no packaging `setup()` call. The embedded HTML uses an import map to fetch Three.js 0.160.0 and OrbitControls from `unpkg.com` at runtime. The same file contains a hard-coded Termux Downloads path. Browser/network behavior was not tested.

## License-text inventory

Seven tracked license-text files cover six suite directories:

- `SoftwareSuites/aurora/LICENSE` — MIT.
- `SoftwareSuites/forge/LICENSE-MIT` and `LICENSE-APACHE` — the MIT file contains license text; the Apache file is a short notice pointing to the full Apache-2.0 text online, not the full license text. Cargo workspace metadata declares `MIT OR Apache-2.0`.
- `SoftwareSuites/helix-pro/LICENSE` — custom dual-license notice. It labels the MIT option for academic/open-source use while separately directing commercial SaaS or for-profit use to obtain a commercial license. The notice's scope/interaction is ambiguous on its face; no legal interpretation is made here.
- `SoftwareSuites/lumen/LICENSE` — MIT.
- `SoftwareSuites/savant/LICENSE` — MIT.
- `SoftwareSuites/voltaic/LICENSE` — custom dual-license notice with the same stated commercial-license request for SaaS/for-profit use.

No root-level license file was found. No dedicated license was found for the new CSVGuard files or for `TORQUE_RS` (despite its Cargo metadata saying `MIT`). The inventory does not grant, infer, or expand rights for any project or contribution; preserve each project's notices and resolve missing/ambiguous rights before distribution or commercial use. Third-party package licenses were not individually audited.

## Reproducible check

The scanner is offline and uses Python's standard library plus `git ls-files`. `tools/test_inventory.py` covers license-vs-notice classification, root-license detection, requirements-file variants, and avoiding the `setup.py` application-script false positive. The recorded run for this revision passed all 3 tests. Counts should be regenerated from the target commit because the candidate branch adds tracked files after the baseline.
