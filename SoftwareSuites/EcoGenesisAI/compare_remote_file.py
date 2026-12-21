"""Read-only comparison of a local file with a file in a public GitHub repo.

The Git blob SHA is computed from the exact bytes (``blob <size>\0<data>``),
so this does not depend on a Git checkout or compare decoded text.
"""
from __future__ import annotations

import argparse
import base64
import binascii
import hashlib
import json
import re
import sys
from http.client import HTTPException
from pathlib import Path
from typing import Callable, Optional, Tuple
from urllib.error import HTTPError, URLError
from urllib.parse import quote, urlencode
from urllib.request import HTTPRedirectHandler, Request, build_opener

MAX_FILE_BYTES = 1_000_000
MAX_API_RESPONSE_BYTES = 1_500_000
READ_CHUNK_BYTES = 64 * 1024


class CompareError(Exception):
    """A safe, user-actionable comparison failure."""


class _NoGitHubApiRedirects(HTTPRedirectHandler):
    """Fail closed instead of comparing a redirect target as the requested repo."""

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        raise CompareError(
            "GitHub API redirects are not followed; verify the repository and ref"
        )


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


def git_blob_sha(data: bytes) -> str:
    header = b"blob " + str(len(data)).encode("ascii") + b"\0"
    return hashlib.sha1(header + data).hexdigest()


def _validate(owner: str, repo: str, ref: str, path: str) -> None:
    component = re.compile(r"^[A-Za-z0-9_.-]+$")
    if not component.fullmatch(owner) or not component.fullmatch(repo):
        raise CompareError("owner/repo has unsupported characters")
    if not ref or any(ord(char) < 32 for char in ref):
        raise CompareError("ref is empty or contains control characters")
    if (not path or path.startswith("/") or "\\" in path or
            any(part in ("", ".", "..") for part in path.split("/")) or
            any(ord(char) < 32 for char in path)):
        raise CompareError("path must be a normalized repository-relative file path")


def fetch_remote_file(
    owner: str,
    repo: str,
    ref: str,
    path: str,
    opener: Optional[Callable] = None,
) -> Tuple[bytes, str]:
    """Fetch exact file bytes using only the public, read-only Contents API."""
    _validate(owner, repo, ref, path)
    encoded_path = "/".join(quote(part, safe="-._~") for part in path.split("/"))
    url = (f"https://api.github.com/repos/{quote(owner)}/{quote(repo)}"
           f"/contents/{encoded_path}?{urlencode({'ref': ref})}")
    request = Request(url, headers={
        "Accept": "application/vnd.github+json",
        "User-Agent": "omega-readonly-file-compare/1.0",
        "X-GitHub-Api-Version": "2022-11-28",
    })
    open_url = opener or build_opener(_NoGitHubApiRedirects()).open
    try:
        with open_url(request, timeout=15) as response:
            payload_bytes = _read_bounded_response(
                response, MAX_API_RESPONSE_BYTES, "GitHub API response"
            )
    except HTTPException:
        raise CompareError("GitHub API response was incomplete or malformed") from None
    except HTTPError as exc:
        raise CompareError(f"GitHub API returned HTTP {exc.code}") from None
    except URLError as exc:
        raise CompareError(f"GitHub API request failed: {exc.reason}") from None
    except OSError as exc:
        raise CompareError(f"GitHub API request failed: {exc}") from None
    if len(payload_bytes) > MAX_API_RESPONSE_BYTES:
        raise CompareError("GitHub API response exceeded the size limit")
    try:
        payload = json.loads(payload_bytes.decode("utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError):
        raise CompareError("GitHub API response was not valid JSON") from None
    if not isinstance(payload, dict):
        raise CompareError("GitHub API response was not a file object")
    if payload.get("type") != "file" or payload.get("encoding") != "base64":
        raise CompareError("GitHub API did not return a base64 file")
    encoded_content = payload.get("content")
    if not isinstance(encoded_content, str):
        raise CompareError("GitHub API file content was missing or invalid")
    encoded = "".join(encoded_content.split())
    try:
        remote_bytes = base64.b64decode(encoded, validate=True)
    except (binascii.Error, ValueError):
        raise CompareError("GitHub API file content was not valid base64") from None
    if len(remote_bytes) > MAX_FILE_BYTES:
        raise CompareError("Remote file exceeded the size limit")
    remote_sha = git_blob_sha(remote_bytes)
    reported_sha = payload.get("sha")
    if not isinstance(reported_sha, str) or not re.fullmatch(r"[0-9a-f]{40}", reported_sha):
        raise CompareError("GitHub API returned an invalid blob SHA")
    if reported_sha != remote_sha:
        raise CompareError("GitHub blob SHA did not match the returned bytes")
    return remote_bytes, remote_sha


def compare_file(
    local_path: str,
    owner: str,
    repo: str,
    ref: str,
    path: str,
    opener: Optional[Callable] = None,
) -> Tuple[str, str, bool]:
    """Return (local Git blob SHA, remote Git blob SHA, bytewise match)."""
    with Path(local_path).open("rb") as local_file:
        local_bytes = local_file.read(MAX_FILE_BYTES + 1)
    if len(local_bytes) > MAX_FILE_BYTES:
        raise CompareError("Local file exceeded the size limit")
    remote_bytes, remote_sha = fetch_remote_file(owner, repo, ref, path, opener)
    local_sha = git_blob_sha(local_bytes)
    return local_sha, remote_sha, local_bytes == remote_bytes


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--local", required=True, help="local artifact path")
    parser.add_argument("--owner", required=True)
    parser.add_argument("--repo", required=True)
    parser.add_argument("--ref", required=True, help="branch, tag, or commit SHA")
    parser.add_argument("--path", required=True, help="repository-relative path")
    args = parser.parse_args(argv)
    try:
        local_sha, remote_sha, matched = compare_file(
            args.local, args.owner, args.repo, args.ref, args.path
        )
    except (CompareError, OSError) as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 2
    if matched:
        print(f"MATCH {args.path}@{args.ref} blob={remote_sha}")
        return 0
    print(f"MISMATCH {args.path}@{args.ref} local={local_sha} remote={remote_sha}")
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
