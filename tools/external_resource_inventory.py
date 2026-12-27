#!/usr/bin/env python3
"""Inventory explicit external HTML script/style URLs in tracked files, offline."""
from __future__ import annotations

import argparse
import json
import os
import re
import subprocess
import sys
from html.parser import HTMLParser
from pathlib import Path, PurePosixPath
from urllib.parse import urlsplit

MAX_HTML_BYTES = 4 * 1024 * 1024
MAX_REFERENCES_PER_FILE = 5_000
MAX_TOTAL_REFERENCES = 50_000
_CDNJS_VERSION_SEGMENT_RE = re.compile(
    r"(?:r[0-9]+|v?[0-9]+(?:\.[0-9]+)*(?:[-+][0-9A-Za-z.-]+)?)"
)


class AuditError(Exception):
    """A fail-closed input or repository-index error with a stable status."""

    def __init__(self, status, message):
        super().__init__(message)
        self.status = status


def _safe_repo_path(value):
    """Accept only Git-style relative paths below the checkout root."""
    if (not isinstance(value, str) or not value or "\x00" in value
            or "\\" in value or value.startswith("/")):
        return False
    return all(part not in ("", ".", "..") for part in value.split("/"))


def _external_target(value):
    """Return a redacted HTTP(S) target, or None for non-network/invalid values."""
    if not isinstance(value, str):
        return None
    # WHATWG URL parsing removes ASCII tab/newline characters before parsing.
    # Drop them here so multiline HTML attributes do not hide a network target.
    value = value.replace("\t", "").replace("\n", "").replace("\r", "").strip()
    if not value or any(ord(char) <= 0x20 or ord(char) == 0x7F for char in value):
        return None
    try:
        parsed = urlsplit(value)
        protocol_relative = not parsed.scheme and bool(parsed.netloc)
        scheme = parsed.scheme.lower()
        if protocol_relative:
            prefix = "//"
        elif scheme in {"http", "https"} and parsed.netloc:
            prefix = scheme + "://"
        else:
            return None
        hostname = parsed.hostname
        if not hostname:
            return None
        if ":" in hostname:
            host = "[" + hostname.lower() + "]"
        else:
            host = hostname.encode("idna").decode("ascii").lower()
        port = parsed.port
    except (UnicodeError, ValueError):
        return None
    if port is not None and not (
        (scheme == "http" and port == 80) or (scheme == "https" and port == 443)
    ):
        host += ":" + str(port)
    origin = prefix + host
    # Credentials, query values, and fragments are intentionally not emitted.
    return {"origin": origin, "url": origin + parsed.path}


def _cdn_version_segment(url):
    """Return a known-CDN marker and path version, without resolving packages."""
    parsed = urlsplit(url)
    host = (parsed.hostname or "").lower()
    parts = [part for part in parsed.path.split("/") if part]
    if host == "cdn.jsdelivr.net" and parts[:1] == ["npm"]:
        if len(parts) < 2:
            return True, None
        package_index = 2 if parts[1].startswith("@") else 1
        if len(parts) <= package_index:
            return True, None
        package = parts[package_index]
        if "@" not in package:
            return True, None
        version = package.rsplit("@", 1)[1]
        return True, version or None
    if host == "unpkg.com":
        if not parts:
            return True, None
        package_index = 1 if parts[0].startswith("@") else 0
        if len(parts) <= package_index:
            return True, None
        package = parts[package_index]
        if "@" not in package:
            return True, None
        version = package.rsplit("@", 1)[1]
        return True, version or None
    if host == "cdnjs.cloudflare.com" and parts[:2] == ["ajax", "libs"]:
        # CDNJS URLs use /ajax/libs/<library>/<version>/<file>. Without a
        # version, the would-be segment can be a filename (e.g. three.min.js).
        # Keep only version-shaped tokens; do not infer one from path position.
        if len(parts) < 4:
            return True, None
        candidate = parts[3]
        if _CDNJS_VERSION_SEGMENT_RE.fullmatch(candidate):
            return True, candidate
        return True, None
    return False, None


class _ResourceParser(HTMLParser):
    """Collect explicit external script/style loads and external base hrefs."""

    def __init__(self, path):
        super().__init__(convert_charrefs=True)
        self.path = path
        self.references = []

    def handle_starttag(self, tag, attributes):
        tag = tag.lower()
        attrs = {}
        for name, value in attributes:
            if name:
                attrs.setdefault(name.lower(), value)
        if tag == "script" and "src" in attrs:
            self._record(tag, "src", "script", attrs)
            return
        if tag == "link" and "href" in attrs:
            relations = set((attrs.get("rel") or "").casefold().split())
            as_type = (attrs.get("as") or "").casefold().strip()
            if "stylesheet" in relations:
                kind = "stylesheet"
            elif "modulepreload" in relations:
                kind = "modulepreload"
            elif "preload" in relations and as_type in {"script", "style"}:
                kind = "preload_" + as_type
            elif "prefetch" in relations and as_type in {"script", "style"}:
                kind = "prefetch_" + as_type
            else:
                return
            self._record(tag, "href", kind, attrs)
            return
        if tag == "base" and "href" in attrs:
            self._record(tag, "href", "base_href", attrs)

    def _record(self, tag, attribute, kind, attrs):
        target = _external_target(attrs.get(attribute))
        if target is None:
            return
        if len(self.references) >= MAX_REFERENCES_PER_FILE:
            raise AuditError("reference_limit_exceeded", "HTML exceeds the per-file reference limit")
        line, column = self.getpos()
        record = {
            "path": self.path, "line": line, "column": column,
            "tag": tag, "attribute": attribute, "kind": kind,
            "origin": target["origin"], "url": target["url"],
        }
        if tag in {"script", "link"}:
            record["integrity_attribute_present"] = "integrity" in attrs
            known_cdn, version_segment = _cdn_version_segment(target["url"])
            if known_cdn:
                record["cdn_version_segment_known"] = True
                record["cdn_version_segment"] = version_segment
        self.references.append(record)


def parse_html_document(source, path):
    """Parse one UTF-8 HTML document without network or browser claims."""
    parser = _ResourceParser(path)
    parser.feed(source)
    parser.close()
    return sorted(parser.references, key=lambda item: (
        item["path"], item["line"], item["column"], item["tag"], item["kind"], item["url"]
    ))


def _root_path(root):
    try:
        root = Path(root).resolve(strict=True)
    except (OSError, RuntimeError) as error:
        raise AuditError("invalid_root", "checkout root cannot be resolved") from error
    if not root.is_dir():
        raise AuditError("invalid_root", "checkout root is not a directory")
    return root


def _read_tracked_html(root, relative_path):
    if not _safe_repo_path(relative_path):
        raise AuditError("unsafe_path", "path is not repository-relative and safe")
    root = _root_path(root)
    candidate = root
    for part in PurePosixPath(relative_path).parts:
        candidate = candidate / part
        if candidate.is_symlink():
            raise AuditError("symlink_path", "symlink in tracked path")
    try:
        resolved = candidate.resolve(strict=True)
        resolved.relative_to(root)
    except (OSError, RuntimeError, ValueError) as error:
        raise AuditError("unreadable_file", "tracked path cannot be safely resolved") from error
    if not resolved.is_file():
        raise AuditError("not_regular_file", "tracked path is not a regular file")
    try:
        with resolved.open("rb") as source:
            data = source.read(MAX_HTML_BYTES + 1)
    except OSError as error:
        raise AuditError("unreadable_file", "tracked file could not be read") from error
    if len(data) > MAX_HTML_BYTES:
        raise AuditError("oversized_html", "HTML exceeds the bounded input size")
    return data


def scan_repository(root):
    """Scan Git-index HTML paths only; failures and skipped files are explicit."""
    root = _root_path(root)
    try:
        raw_paths = subprocess.check_output(["git", "-C", str(root), "ls-files", "-z"])
    except (OSError, subprocess.CalledProcessError) as error:
        raise AuditError("git_index_unavailable", "git ls-files failed") from error
    paths = [os.fsdecode(path) for path in raw_paths.split(b"\x00") if path]
    html_paths = sorted(path for path in paths if path.lower().endswith((".html", ".htm")))
    references = []
    skipped = []
    scanned = 0
    for path in html_paths:
        try:
            raw_html = _read_tracked_html(root, path)
        except AuditError as error:
            skipped.append({"path": path, "status": error.status})
            continue
        try:
            text = raw_html.decode("utf-8-sig", errors="strict")
        except UnicodeDecodeError:
            skipped.append({"path": path, "status": "invalid_utf8"})
            continue
        try:
            file_references = parse_html_document(text, path)
        except AuditError as error:
            skipped.append({"path": path, "status": error.status})
            continue
        if len(references) + len(file_references) > MAX_TOTAL_REFERENCES:
            raise AuditError("total_reference_limit_exceeded", "checkout exceeds total reference limit")
        scanned += 1
        references.extend(file_references)
    references.sort(key=lambda item: (
        item["path"], item["line"], item["column"], item["tag"], item["kind"], item["url"]
    ))
    resources = [item for item in references if item["kind"] != "base_href"]
    return {
        "tracked_html_files": len(html_paths),
        "scanned_html_files": scanned,
        "external_resource_references": len(resources),
        "files_with_external_resources": len({item["path"] for item in resources}),
        "unique_external_resource_urls": len({item["url"] for item in resources}),
        "unique_external_origins": len({item["origin"] for item in resources}),
        "resources_with_integrity_attribute": sum(item.get("integrity_attribute_present", False) for item in resources),
        "known_cdn_resource_references": sum(item.get("cdn_version_segment_known", False) for item in resources),
        "known_cdn_references_with_version_segment": sum(
            item.get("cdn_version_segment_known", False) and bool(item.get("cdn_version_segment"))
            for item in resources
        ),
        "known_cdn_references_without_version_segment": sum(
            item.get("cdn_version_segment_known", False) and not item.get("cdn_version_segment")
            for item in resources
        ),
        "external_base_href_references": sum(item["kind"] == "base_href" for item in references),
        "external_references": references,
        "skipped_files": sorted(skipped, key=lambda item: (item["path"], item["status"])),
    }


def main(argv=None):
    parser = argparse.ArgumentParser(description="Offline inventory of explicit external script/style refs in Git-tracked HTML.")
    parser.add_argument("--root", default=".", help="Git checkout root (default: current directory)")
    args = parser.parse_args(argv)
    try:
        result = scan_repository(Path(args.root))
    except (AuditError, OSError, RuntimeError) as error:
        print("external resource inventory failed: " + str(error), file=sys.stderr)
        return 2
    print(json.dumps(result, indent=2, sort_keys=True, ensure_ascii=True))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
