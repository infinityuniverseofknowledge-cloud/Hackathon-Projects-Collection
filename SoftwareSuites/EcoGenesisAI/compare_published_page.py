"""Compare a local HTML artifact with a public GitHub Pages response, read-only."""
from __future__ import annotations

import argparse
from http.client import HTTPException
import hashlib
import re
import sys
from pathlib import Path
from typing import Callable, Optional, Tuple
from urllib.error import HTTPError, URLError
from urllib.parse import unquote, urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener

MAX_FILE_BYTES = 1_000_000
READ_CHUNK_BYTES = 64 * 1024
CACHE_DIAGNOSTIC_HEADERS = ("Cache-Control", "Age", "ETag", "Last-Modified", "X-Cache")
MAX_CACHE_HEADER_CHARS = 256

def _safe_cache_diagnostics(headers) -> dict:
    """Return a small allowlist of printable response cache diagnostics."""
    captured = {}
    getter = getattr(headers, "get", None)
    if getter is None:
        return captured
    for name in CACHE_DIAGNOSTIC_HEADERS:
        value = getter(name)
        if not isinstance(value, str):
            continue
        value = value.strip()
        if (not value or len(value) > MAX_CACHE_HEADER_CHARS or
                any(ord(char) < 32 or ord(char) == 127 for char in value)):
            continue
        captured[name.lower().replace("-", "_")] = value
    return captured


class CompareError(Exception):
    """A safe, user-actionable comparison failure."""


def git_blob_sha(data: bytes) -> str:
    header = b"blob " + str(len(data)).encode("ascii") + b"\0"
    return hashlib.sha1(header + data).hexdigest()


def _validate_pages_url(owner: str, repo: str, url: str):
    component = re.compile(r"^[A-Za-z0-9_.-]+$")
    if not component.fullmatch(owner) or not component.fullmatch(repo):
        raise CompareError("owner/repo has unsupported characters")
    if not isinstance(url, str) or not url or any(ord(char) < 32 or char.isspace() for char in url):
        raise CompareError("published URL is empty or contains whitespace/control characters")
    try:
        parts = urlsplit(url)
        port = parts.port
    except ValueError:
        raise CompareError("published URL is malformed") from None
    expected_host = f"{owner.lower()}.github.io"
    if parts.scheme.lower() != "https":
        raise CompareError("published URL must use HTTPS")
    if parts.username is not None or parts.password is not None:
        raise CompareError("published URL must not contain credentials")
    if parts.hostname is None or parts.hostname.lower() != expected_host or port not in (None, 443):
        raise CompareError("published URL must stay on the owner's github.io host")
    if parts.query or parts.fragment:
        raise CompareError("published URL must not contain a query or fragment")
    if re.search(r"%(?:2f)", parts.path, re.IGNORECASE):
        raise CompareError("published URL path contains an encoded path separator")
    decoded_path = unquote(parts.path)
    if any(char.isspace() or ord(char) < 32 or ord(char) == 127 for char in decoded_path):
        raise CompareError("published URL path contains encoded whitespace/control characters")
    if "%" in decoded_path or "\\" in decoded_path:
        raise CompareError("published URL path has unsupported encoding")
    if decoded_path != f"/{repo}" and not decoded_path.startswith(f"/{repo}/"):
        raise CompareError("published URL path must stay inside this repository")
    segments = decoded_path.split("/")
    if any(segment in (".", "..") for segment in segments):
        raise CompareError("published URL path contains traversal segments")
    if any(segment == "" for segment in segments[1:-1]):
        raise CompareError("published URL path contains an empty segment")
    return parts


def _validated_pages_path(owner: str, repo: str, url: str) -> str:
    """Return the validated raw path for fail-closed redirect identity checks."""
    return _validate_pages_url(owner, repo, url).path


def _read_bounded_response(response, max_bytes: int, description: str) -> bytes:
    """Read a streaming response to EOF without trusting one read to be complete."""
    chunks = []
    total = 0
    while True:
        limit = min(READ_CHUNK_BYTES, max_bytes + 1 - total)
        chunk = response.read(limit)
        if not isinstance(chunk, bytes):
            raise CompareError(f"{description} returned non-byte content")
        if not chunk:
            break
        total += len(chunk)
        if total > max_bytes:
            raise CompareError(f"{description} exceeded the size limit")
        chunks.append(chunk)
    return b"".join(chunks)


def _declared_content_length(headers) -> Optional[int]:
    """Validate an optional Content-Length before trusting the response body."""
    get_all = getattr(headers, "get_all", None)
    values = get_all("Content-Length") if get_all else None
    if values is None:
        value = headers.get("Content-Length") if headers is not None else None
        values = [] if value is None else [value]
    if not values:
        return None
    if len(values) != 1:
        raise CompareError("Published endpoint returned duplicate Content-Length headers")
    value = values[0]
    if not isinstance(value, str) or not re.fullmatch(r"[0-9]+", value.strip()):
        raise CompareError("Published endpoint returned invalid Content-Length")
    length = int(value.strip())
    if length > MAX_FILE_BYTES:
        raise CompareError("Published page exceeded the size limit")
    return length


class _SafePagesRedirectHandler(HTTPRedirectHandler):
    """Follow only HTTPS redirects that preserve the requested Pages path."""

    def __init__(self, owner: str, repo: str, requested_url: str):
        super().__init__()
        self.owner = owner
        self.repo = repo
        self.requested_path = _validated_pages_path(owner, repo, requested_url)

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        redirected_path = _validated_pages_path(self.owner, self.repo, newurl)
        if redirected_path != self.requested_path:
            raise CompareError("Published page redirect changed the requested path")
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def fetch_published_page(
    owner: str,
    repo: str,
    url: str,
    opener: Optional[Callable] = None,
    response_metadata: Optional[dict] = None,
) -> Tuple[bytes, str]:
    """Fetch exact public HTML bytes and optionally record safe cache diagnostics.

    Cache revalidation request directives are hints only; the returned response may
    still come from an intermediary cache and cannot establish deployment provenance.
    """
    if response_metadata is not None and not isinstance(response_metadata, dict):
        raise CompareError("Response metadata sink must be a dictionary")
    requested_path = _validated_pages_path(owner, repo, url)
    request = Request(url, headers={
        "Accept": "text/html",
        "Accept-Encoding": "identity",
        "Cache-Control": "no-cache, max-age=0",
        "Pragma": "no-cache",
        "User-Agent": "omega-readonly-pages-compare/1.0",
    })
    open_url = opener or build_opener(
        _SafePagesRedirectHandler(owner, repo, url)
    ).open
    try:
        with open_url(request, timeout=15) as response:
            status = getattr(response, "status", None)
            if status is None:
                getcode = getattr(response, "getcode", None)
                status = getcode() if getcode else None
            if status != 200:
                raise CompareError(f"Published page returned HTTP {status}")
            final_url = response.geturl() if hasattr(response, "geturl") else url
            final_path = _validated_pages_path(owner, repo, final_url)
            if final_path != requested_path:
                raise CompareError("Published page redirect changed the requested path")
            headers = getattr(response, "headers", {}) or {}
            content_type = headers.get("Content-Type", "")
            if content_type.split(";", 1)[0].strip().lower() != "text/html":
                raise CompareError("Published endpoint did not return text/html")
            content_encoding = headers.get("Content-Encoding", "").strip().lower()
            if content_encoding not in ("", "identity"):
                raise CompareError("Published endpoint returned an unsupported content encoding")
            content_length = _declared_content_length(headers)
            page_bytes = _read_bounded_response(response, MAX_FILE_BYTES, "Published page")
            if content_length is not None and len(page_bytes) != content_length:
                raise CompareError("Published page body length did not match Content-Length")
            if response_metadata is not None:
                response_metadata.update(_safe_cache_diagnostics(headers))
    except HTTPError as exc:
        raise CompareError(f"Published page returned HTTP {exc.code}") from None
    except URLError as exc:
        raise CompareError(f"Published page request failed: {exc.reason}") from None
    except HTTPException:
        raise CompareError("Published page response was incomplete or malformed") from None
    except OSError as exc:
        raise CompareError(f"Published page request failed: {exc}") from None
    if not isinstance(page_bytes, bytes):
        raise CompareError("Published endpoint returned non-byte content")
    if len(page_bytes) > MAX_FILE_BYTES:
        raise CompareError("Published page exceeded the size limit")
    return page_bytes, git_blob_sha(page_bytes)


def compare_published_page(
    local_path: str,
    owner: str,
    repo: str,
    url: str,
    opener: Optional[Callable] = None,
) -> Tuple[str, str, bool]:
    """Return (local Git blob SHA, published Git blob SHA, bytewise match)."""
    with Path(local_path).open("rb") as local_file:
        local_bytes = local_file.read(MAX_FILE_BYTES + 1)
    if len(local_bytes) > MAX_FILE_BYTES:
        raise CompareError("Local file exceeded the size limit")
    page_bytes, page_sha = fetch_published_page(owner, repo, url, opener)
    local_sha = git_blob_sha(local_bytes)
    return local_sha, page_sha, local_bytes == page_bytes


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--local", required=True, help="local HTML artifact path")
    parser.add_argument("--owner", required=True, help="GitHub owner")
    parser.add_argument("--repo", required=True, help="repository name")
    parser.add_argument("--url", required=True, help="public HTTPS GitHub Pages URL")
    args = parser.parse_args(argv)
    try:
        local_sha, page_sha, matched = compare_published_page(
            args.local, args.owner, args.repo, args.url
        )
    except (CompareError, OSError) as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 2
    if matched:
        print(f"MATCH published {args.url} blob={page_sha}")
        return 0
    print(f"MISMATCH published {args.url} local={local_sha} published={page_sha}")
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
