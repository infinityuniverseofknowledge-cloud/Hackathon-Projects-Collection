#!/usr/bin/env python3
"""Offline candidates for external URLs in inline CSS of Git-tracked HTML."""
from __future__ import annotations

import argparse
from array import array
import bisect
import json
import os
import re
import subprocess
import sys
from html.parser import HTMLParser
from pathlib import Path

try:  # Support both `python -m tools...` and direct script execution.
    from . import external_resource_inventory as _base
except ImportError:
    import external_resource_inventory as _base

AuditError = _base.AuditError
MAX_CSS_BYTES = _base.MAX_HTML_BYTES
MAX_REFERENCES_PER_FILE = _base.MAX_REFERENCES_PER_FILE
MAX_TOTAL_REFERENCES = _base.MAX_TOTAL_REFERENCES


def _skip_space_comments(text: str, index: int) -> int:
    while index < len(text):
        if text[index].isspace():
            index += 1
        elif text.startswith("/*", index):
            end = text.find("*/", index + 2)
            if end < 0:
                return len(text)
            index = end + 2
        else:
            return index
    return index


def _read_quoted(text: str, index: int) -> tuple[str, int, bool]:
    quote = text[index]
    index += 1
    out = []
    escaped_or_invalid = False
    while index < len(text):
        char = text[index]
        if char in "\n\r\f":
            escaped_or_invalid = True
        if char == "\\":
            escaped_or_invalid = True
            if index + 1 < len(text):
                index += 2
                continue
            return "".join(out), len(text), True
        if char == quote:
            return "".join(out), index + 1, escaped_or_invalid
        out.append(char)
        index += 1
    return "".join(out), len(text), True


def _consume_url(text: str, index: int):
    match = re.match(r"url\(", text[index:], re.IGNORECASE)
    if not match:
        return None
    open_at = index + match.end() - 1
    value_at = _skip_space_comments(text, open_at + 1)
    if value_at >= len(text):
        return None
    if text[value_at] in "\"'":
        value, end, invalid = _read_quoted(text, value_at)
        end = _skip_space_comments(text, end)
        if end >= len(text) or text[end] != ")":
            return None
        return value, end + 1, invalid
    end = text.find(")", value_at)
    if end < 0:
        return None
    value = text[value_at:end].strip()
    invalid = (not value or any(char.isspace() for char in value)
               or "/*" in value or "*/" in value
               or "(" in value or "\\" in value or "\"" in value or "'" in value)
    return value, end + 1, invalid


def scan_css(css: str, path: str, *, base_line: int = 1, base_column: int = 0,
             context: str = "style_block", location_precision: str = "exact") -> list[dict]:
    """Return conservative, redacted external CSS URL candidates."""
    if not isinstance(css, str):
        return []
    if (len(css) > MAX_CSS_BYTES
            or len(css.encode("utf-8", "surrogatepass")) > MAX_CSS_BYTES):
        raise AuditError("oversized_css", "CSS fragment exceeds bounded input size")
    rows = []
    line_starts = array("I", [0])
    line_starts.extend(match.end() for match in re.finditer(r"\r\n|\r|\n|\f", css))

    def record(raw: str, start: int, kind: str, invalid: bool) -> None:
        if invalid or any(ord(char) < 0x20 or ord(char) == 0x7F for char in raw):
            return
        target = _base._external_target(raw)
        if target is None:
            return
        if len(rows) >= MAX_REFERENCES_PER_FILE:
            raise AuditError("reference_limit_exceeded", "CSS fragment exceeds per-file reference limit")
        if location_precision == "tag_open":
            line, column = base_line, base_column
        else:
            line_index = bisect.bisect_right(line_starts, start) - 1
            line = base_line + line_index
            column = (base_column + start if line_index == 0
                      else start - line_starts[line_index])
        rows.append({
            "path": path, "line": line, "column": column,
            "context": context, "location_precision": location_precision,
            "kind": kind, "origin": target["origin"], "url": target["url"],
        })

    index = 0
    while index < len(css):
        if css.startswith("/*", index):
            end = css.find("*/", index + 2)
            index = len(css) if end < 0 else end + 2
            continue
        if css[index] in "\"'":
            _, index, _ = _read_quoted(css, index)
            continue
        if (css[index] == "@" and css[index:index + 7].lower() == "@import"
                and (index + 7 == len(css)
                     or not (css[index + 7].isalnum() or css[index + 7] in "_-"))):
            value_at = _skip_space_comments(css, index + 7)
            if value_at < len(css) and css[value_at] in "\"'":
                raw, end, invalid = _read_quoted(css, value_at)
                record(raw, value_at, "css_import", invalid)
                index = end
                continue
            parsed = _consume_url(css, value_at) if value_at < len(css) else None
            if parsed:
                raw, end, invalid = parsed
                record(raw, value_at, "css_import", invalid)
                index = end
                continue
            index += 7
            continue
        previous = css[index - 1] if index else ""
        if ((not previous or not (previous.isalnum() or previous in "_-"))
                and css[index:index + 3].lower() == "url"):
            parsed = _consume_url(css, index)
            if parsed:
                raw, end, invalid = parsed
                record(raw, index, "css_url", invalid)
                index = end
                continue
        index += 1
    return rows


class _InlineStyleParser(HTMLParser):
    def __init__(self, path: str):
        super().__init__(convert_charrefs=True)
        self.path = path
        self.rows = []
        self.in_style = False

    def handle_starttag(self, tag, attrs):
        line, column = self.getpos()
        values = {}
        for name, value in attrs:
            if name:
                values.setdefault(name.lower(), value)
        if "style" in values and values["style"] is not None:
            rows = scan_css(values["style"], self.path, base_line=line,
                            base_column=column, context="style_attribute",
                            location_precision="tag_open")
            if len(self.rows) + len(rows) > MAX_REFERENCES_PER_FILE:
                raise AuditError("reference_limit_exceeded", "HTML exceeds per-file reference limit")
            self.rows.extend(rows)
        if tag.lower() == "style":
            self.in_style = True

    def handle_endtag(self, tag):
        if tag.lower() == "style":
            self.in_style = False

    def handle_data(self, data):
        if self.in_style:
            line, column = self.getpos()
            rows = scan_css(data, self.path, base_line=line, base_column=column,
                            context="style_block", location_precision="exact")
            if len(self.rows) + len(rows) > MAX_REFERENCES_PER_FILE:
                raise AuditError("reference_limit_exceeded", "HTML exceeds per-file reference limit")
            self.rows.extend(rows)


def parse_html(source: str, path: str) -> list[dict]:
    # Browser-style preprocessing: normalize HTML/CSS line endings before positions are measured.
    source = source.replace("\r\n", "\n").replace("\r", "\n").replace("\f", "\n")
    parser = _InlineStyleParser(path)
    parser.feed(source)
    parser.close()
    return sorted(parser.rows, key=lambda row: (
        row["path"], row["line"], row["column"], row["context"], row["kind"], row["url"]
    ))


def scan_repository(root) -> dict:
    """Scan tracked HTML path names, reading their current working-tree bytes."""
    root = _base._root_path(root)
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
            raw_html = _base._read_tracked_html(root, path)
            source = raw_html.decode("utf-8-sig", errors="strict")
            rows = parse_html(source, path)
        except UnicodeDecodeError:
            skipped.append({"path": path, "status": "invalid_utf8"})
            continue
        except AuditError as error:
            skipped.append({"path": path, "status": error.status})
            continue
        if len(references) + len(rows) > MAX_TOTAL_REFERENCES:
            raise AuditError("total_reference_limit_exceeded", "checkout exceeds total CSS reference limit")
        scanned += 1
        references.extend(rows)
    references.sort(key=lambda row: (
        row["path"], row["line"], row["column"], row["context"], row["kind"], row["url"]
    ))
    return {
        "tracked_html_files": len(html_paths),
        "scanned_html_files": scanned,
        "content_source": "working_tree_bytes_for_git_tracked_paths",
        "external_inline_css_references": len(references),
        "css_import_references": sum(row["kind"] == "css_import" for row in references),
        "css_url_references": sum(row["kind"] == "css_url" for row in references),
        "files_with_external_inline_css": len({row["path"] for row in references}),
        "unique_external_urls": len({row["url"] for row in references}),
        "unique_external_origins": len({row["origin"] for row in references}),
        "external_references": references,
        "skipped_files": sorted(skipped, key=lambda row: (row["path"], row["status"])),
    }


def main(argv=None):
    parser = argparse.ArgumentParser(
        description="Offline candidates for external URLs in inline CSS of Git-tracked HTML."
    )
    parser.add_argument("--root", default=".", help="Git checkout root (default: current directory)")
    args = parser.parse_args(argv)
    try:
        result = scan_repository(Path(args.root))
    except (AuditError, OSError, RuntimeError) as error:
        status = getattr(error, "status", "scan_failed")
        print("inline CSS resource inventory failed: " + status, file=sys.stderr)
        return 2
    print(json.dumps(result, indent=2, sort_keys=True, ensure_ascii=True))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
