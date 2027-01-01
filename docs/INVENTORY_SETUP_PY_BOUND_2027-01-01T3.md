# Bounded `setup.py` inventory follow-up — 2027-01-01 T3

## Change
The offline dependency inventory previously read every tracked `setup.py` fully into memory before parsing it. The new scanner caps reads at 1 MiB + 1 byte, accepts only regular files (and opens with non-following/nonblocking flags where the platform supports them), and returns structured skip reasons in `setup_py_scan_skips` for unreadable, non-regular, oversized, invalid-UTF-8, or syntactically invalid candidates. Existing manifest recognition remains based on static AST calls to `setuptools.setup` or `distutils.core.setup`; no setup code is executed.

## Verification performed
- `python3 -B -m unittest discover -s tools -v`: all 17 discovered tests passed, including exact-limit acceptance, oversized content, measured max+1-byte read request, growth after open, FIFO nonblocking rejection, invalid UTF-8 and syntax errors, open failure, final and parent-directory symlink rejection through both safe-dir-fd and `lstat` fallback paths, POSIX/Windows/UNC traversal rejection, and Windows-separator rejection in the path opener.
- `python3 -m compileall -q tools`: passed.
- `git diff --cached --check`: passed.
- A local high-confidence credential-pattern scan found no matches in the five staged text files. GitHub Advanced Security scanning was unavailable because the repository does not have the feature enabled; this was not a comprehensive secrets audit.
- Live `python3 tools/inventory.py` JSON output parsed successfully against the candidate index including the new report: 554 tracked paths, 10 recognized dependency metadata paths, 0 common lock/checksum paths, 7 license-named files, 1 recognized notice, no root license, and no `setup.py` scan skips. The counts are filename classifications, not resolution or legal clearance.

## Limits and status
This does not resolve dependencies, verify runtime use, inspect untracked content, execute package scripts, or perform a legal review. The 1 MiB limit intentionally means a larger `setup.py` is omitted as a manifest and explicitly reported for manual inspection. No dependency installation, full repository build, browser test, deployment, publication, or merge occurred. The change is prepared on a new child branch of draft PR #3; main and existing PR heads were not changed by the local work.
