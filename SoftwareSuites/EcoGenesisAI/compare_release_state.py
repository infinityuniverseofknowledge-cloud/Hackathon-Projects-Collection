"""Read-only three-way check of a candidate artifact against GitHub and Pages.

The CLI uses GET-only comparators and does not publish or change repository state.
Injected fetch callbacks used by direct callers are outside that guarantee. It verifies bytes only;
it cannot prove which commit a host deployed. Exit 0 means local, target-ref,
and live Pages bytes match; exit 1 means a verified content mismatch; exit 2
means the check failed.
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path
from typing import Callable, Optional, Tuple

from compare_remote_file import (
    CompareError as ApiCompareError,
    MAX_FILE_BYTES,
    fetch_remote_file,
    git_blob_sha,
)
from compare_published_page import (
    CompareError as PagesCompareError,
    fetch_published_page,
)


class PreflightError(Exception):
    """Invalid or internally inconsistent comparison data."""


def _read_local(path: str) -> bytes:
    local_path = Path(path)
    if not local_path.is_file():
        raise PreflightError("Local artifact must be a regular file")
    with local_path.open("rb") as handle:
        data = handle.read(MAX_FILE_BYTES + 1)
    if len(data) > MAX_FILE_BYTES:
        raise PreflightError("Local file exceeded the size limit")
    return data


def _checked_fetch(fetcher: Callable, *args) -> Tuple[bytes, str]:
    result = fetcher(*args)
    if not isinstance(result, (tuple, list)) or len(result) != 2:
        raise PreflightError("A remote comparator returned an invalid result")
    data, reported_sha = result
    if not isinstance(data, bytes):
        raise PreflightError("A remote comparator returned non-byte content")
    if len(data) > MAX_FILE_BYTES:
        raise PreflightError("A remote artifact exceeded the size limit")
    actual_sha = git_blob_sha(data)
    if not isinstance(reported_sha, str) or reported_sha != actual_sha:
        raise PreflightError("A remote comparator returned an inconsistent blob SHA")
    return data, actual_sha


def compare_release_state(
    local_path: str, owner: str, repo: str, path: str, target_ref: str,
    pages_url: str, baseline_ref: str = "main",
    api_fetcher: Optional[Callable] = None,
    pages_fetcher: Optional[Callable] = None,
) -> dict:
    """Compare local bytes with target/base Git blobs and the live Pages body."""
    local = _read_local(local_path)
    api = fetch_remote_file if api_fetcher is None else api_fetcher
    published = fetch_published_page if pages_fetcher is None else pages_fetcher
    target, target_sha = _checked_fetch(api, owner, repo, target_ref, path, None)
    baseline, baseline_sha = _checked_fetch(api, owner, repo, baseline_ref, path, None)
    page, page_sha = _checked_fetch(published, owner, repo, pages_url, None)
    local_sha = git_blob_sha(local)
    return {
        "owner": owner, "repo": repo, "path": path,
        "target_ref": target_ref, "baseline_ref": baseline_ref,
        "pages_url": pages_url,
        "local": {"bytes": len(local), "blob": local_sha, "matches_target": local == target},
        "target": {"bytes": len(target), "blob": target_sha},
        "baseline": {"bytes": len(baseline), "blob": baseline_sha},
        "published": {
            "bytes": len(page), "blob": page_sha,
            "matches_target": page == target,
            "matches_baseline": page == baseline,
        },
        "target_matches_baseline": target == baseline,
        "verification_scope": "byte-content-only; sequential non-atomic reads; no deployment-ref provenance; cache headers are diagnostic only",
        "status": (
            "PAGE_BYTES_MATCH_TARGET_AND_BASELINE" if target == baseline and page == target else
            "PAGE_BYTES_MATCH_TARGET" if page == target else
            "PAGE_BYTES_MATCH_BASELINE_ONLY" if page == baseline and page != target else
            "PAGE_BYTES_MATCH_NEITHER"
        ),
        "all_bytes_match_target": local == target and page == target,
    }


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--local", required=True, help="local candidate artifact")
    parser.add_argument("--owner", required=True)
    parser.add_argument("--repo", required=True)
    parser.add_argument("--path", required=True, help="repository-relative file path")
    parser.add_argument("--target-ref", required=True, help="candidate branch/tag/commit")
    parser.add_argument("--baseline-ref", default="main", help="comparison baseline (default: main)")
    parser.add_argument("--pages-url", required=True, help="public HTTPS GitHub Pages URL")
    args = parser.parse_args(argv)
    response_cache_headers = {}

    def pages_fetcher(owner, repo, url, opener):
        return fetch_published_page(
            owner, repo, url, opener, response_metadata=response_cache_headers
        )

    try:
        result = compare_release_state(
            args.local, args.owner, args.repo, args.path, args.target_ref,
            args.pages_url, args.baseline_ref, pages_fetcher=pages_fetcher,
        )
        result["published"]["cache_headers"] = response_cache_headers
    except (ApiCompareError, PagesCompareError, PreflightError, OSError, TypeError, ValueError) as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 2
    print(json.dumps(result, ensure_ascii=True, sort_keys=True))
    return 0 if result["all_bytes_match_target"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
