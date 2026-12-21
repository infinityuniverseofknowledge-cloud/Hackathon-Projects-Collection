"""Unit tests for the read-only GitHub artifact comparator (stdlib only)."""
import base64
from contextlib import redirect_stderr
from http.server import BaseHTTPRequestHandler, HTTPServer
from io import StringIO
import json
from pathlib import Path
import sys
import tempfile
from threading import Thread
import unittest
from unittest.mock import patch
from urllib.request import Request

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from compare_remote_file import (  # noqa: E402
    CompareError,
    _NoGitHubApiRedirects,
    MAX_API_RESPONSE_BYTES,
    MAX_FILE_BYTES,
    compare_file,
    fetch_remote_file,
    git_blob_sha,
    main,
)


class FakeResponse:
    def __init__(self, body, *, max_chunk=None):
        self.body = body
        self.offset = 0
        self.max_chunk = max_chunk

    def __enter__(self):
        return self

    def __exit__(self, exc_type, exc, traceback):
        return False

    def read(self, limit=-1):
        remaining = len(self.body) - self.offset
        if limit < 0:
            limit = remaining
        if self.max_chunk is not None:
            limit = min(limit, self.max_chunk)
        end = self.offset + min(limit, remaining)
        chunk = self.body[self.offset:end]
        self.offset = end
        return chunk


def api_payload(data, *, reported_sha=None, kind="file", encoding="base64"):
    wrapped = base64.b64encode(data).decode("ascii")
    wrapped = "\n".join(wrapped[i:i + 64] for i in range(0, len(wrapped), 64))
    return json.dumps({
        "type": kind,
        "encoding": encoding,
        "content": wrapped,
        "sha": reported_sha or git_blob_sha(data),
    }).encode("utf-8")


class ComparatorTests(unittest.TestCase):
    def call(self, body, local_bytes, *, ref="feature/eco", path="SoftwareSuites/EcoGenesisAI/index.html"):
        seen = {}

        def opener(request, timeout):
            seen["url"] = request.full_url
            seen["timeout"] = timeout
            seen["headers"] = {key.lower(): value for key, value in request.header_items()}
            return FakeResponse(body)

        with tempfile.TemporaryDirectory() as directory:
            local = Path(directory) / "artifact.html"
            local.write_bytes(local_bytes)
            result = compare_file(
                str(local), "example-org", "example-repo", ref, path, opener=opener
            )
        return result, seen

    def test_exact_bytes_match_and_branch_slash_is_encoded(self):
        data = b"<html>\x00\nexact bytes</html>\n"
        (local_sha, remote_sha, matched), seen = self.call(api_payload(data), data)
        self.assertTrue(matched)
        self.assertEqual(local_sha, git_blob_sha(data))
        self.assertEqual(remote_sha, local_sha)
        self.assertIn("ref=feature%2Feco", seen["url"])
        self.assertEqual(seen["timeout"], 15)
        self.assertIn("application/vnd.github+json", seen["headers"]["accept"])
        self.assertNotIn("authorization", seen["headers"])

    def test_redirect_handler_refuses_unverified_redirect_targets(self):
        request = Request(
            "https://api.github.com/repos/example-org/example-repo/contents/index.html"
        )
        handler = _NoGitHubApiRedirects()
        for status in (301, 302, 303, 307, 308):
            with self.subTest(status=status):
                with self.assertRaisesRegex(CompareError, "redirects are not followed"):
                    handler.redirect_request(
                        request,
                        None,
                        status,
                        "Redirect",
                        {},
                        "https://attacker.example/payload",
                    )

    def test_cli_reports_redirect_failure_without_traceback(self):
        class RedirectingOpener:
            def open(self, request, timeout):
                raise CompareError(
                    "GitHub API redirects are not followed; verify the repository and ref"
                )

        with tempfile.TemporaryDirectory() as directory:
            local = Path(directory) / "artifact.html"
            local.write_bytes(b"local bytes")
            errors = StringIO()
            with patch("compare_remote_file.build_opener", return_value=RedirectingOpener()):
                with redirect_stderr(errors):
                    status = main([
                        "--local", str(local),
                        "--owner", "example-org",
                        "--repo", "example-repo",
                        "--ref", "main",
                        "--path", "index.html",
                    ])

        self.assertEqual(status, 2)
        self.assertIn("ERROR: GitHub API redirects are not followed", errors.getvalue())
        self.assertNotIn("Traceback", errors.getvalue())

    def test_default_fetch_builds_opener_with_redirect_guard(self):
        data = b"verified repository bytes"
        handlers = []

        class FakeOpener:
            def open(self, request, timeout):
                return FakeResponse(api_payload(data))

        def fake_build_opener(*configured_handlers):
            handlers.extend(configured_handlers)
            return FakeOpener()

        with patch("compare_remote_file.build_opener", side_effect=fake_build_opener):
            remote_bytes, remote_sha = fetch_remote_file(
                "example-org", "example-repo", "main", "index.html"
            )

        self.assertEqual(remote_bytes, data)
        self.assertEqual(remote_sha, git_blob_sha(data))
        self.assertEqual(len(handlers), 1)
        self.assertIsInstance(handlers[0], _NoGitHubApiRedirects)

    def test_default_opener_does_not_follow_real_http_redirect(self):
        class RedirectHandler(BaseHTTPRequestHandler):
            target_hits = 0
            redirect_status = 302

            def do_GET(self):
                if self.path.startswith(
                    "/repos/example-org/example-repo/contents/index.html"
                ):
                    self.send_response(type(self).redirect_status)
                    self.send_header("Location", "/unverified-target")
                    self.end_headers()
                elif self.path == "/unverified-target":
                    type(self).target_hits += 1
                    self.send_response(200)
                    self.end_headers()
                    self.wfile.write(api_payload(b"unverified bytes"))
                else:
                    self.send_error(404)

            def log_message(self, format, *args):
                pass

        server = HTTPServer(("127.0.0.1", 0), RedirectHandler)
        server_thread = Thread(target=server.serve_forever, daemon=True)
        server_thread.start()
        try:
            local_api = f"http://127.0.0.1:{server.server_port}"

            def local_request(url, headers):
                self.assertTrue(url.startswith("https://api.github.com/"))
                rewritten_url = url.replace("https://api.github.com", local_api, 1)
                return Request(rewritten_url, headers=headers)

            with patch("compare_remote_file.Request", side_effect=local_request):
                for status in (301, 302, 303, 307, 308):
                    with self.subTest(status=status):
                        RedirectHandler.redirect_status = status
                        with self.assertRaisesRegex(
                            CompareError, "redirects are not followed"
                        ):
                            fetch_remote_file(
                                "example-org", "example-repo", str(status), "index.html"
                            )
                        self.assertEqual(RedirectHandler.target_hits, 0)
        finally:
            server.shutdown()
            server_thread.join(timeout=2)
            server.server_close()

        self.assertEqual(RedirectHandler.target_hits, 0)

    def test_short_reads_without_content_length_parse_full_api_response(self):
        data = b"streamed response bytes"
        response = FakeResponse(api_payload(data), max_chunk=11)
        remote_bytes, remote_sha = fetch_remote_file(
            "example-org", "example-repo", "main", "index.html",
            opener=lambda request, timeout: response,
        )
        self.assertEqual(remote_bytes, data)
        self.assertEqual(remote_sha, git_blob_sha(data))

    def test_stale_local_file_is_reported_as_mismatch(self):
        remote = b"new remote html"
        local = b"stale local html"
        (local_sha, remote_sha, matched), _ = self.call(api_payload(remote), local)
        self.assertFalse(matched)
        self.assertNotEqual(local_sha, remote_sha)

    def test_remote_blob_sha_must_match_decoded_bytes(self):
        data = b"html"
        with self.assertRaisesRegex(CompareError, "blob SHA"):
            fetch_remote_file(
                "example-org", "example-repo", "main", "index.html",
                opener=lambda request, timeout: FakeResponse(
                    api_payload(data, reported_sha="0" * 40)
                ),
            )

    def test_incomplete_http_response_is_reported_safely(self):
        from http.client import IncompleteRead

        def fail_open(request, timeout):
            raise IncompleteRead(b"partial", expected=100)

        with self.assertRaisesRegex(CompareError, "incomplete or malformed"):
            fetch_remote_file(
                "example-org", "example-repo", "main", "index.html", opener=fail_open
            )

    def test_rejects_non_object_json_and_invalid_blob_sha(self):
        with self.assertRaisesRegex(CompareError, "not a file object"):
            fetch_remote_file(
                "example-org", "example-repo", "main", "index.html",
                opener=lambda request, timeout: FakeResponse(b"[]"),
            )
        with self.assertRaisesRegex(CompareError, "invalid blob SHA"):
            fetch_remote_file(
                "example-org", "example-repo", "main", "index.html",
                opener=lambda request, timeout: FakeResponse(
                    api_payload(b"html", reported_sha="not-a-sha")
                ),
            )

    def test_rejects_directory_or_non_base64_response(self):
        with self.assertRaisesRegex(CompareError, "base64 file"):
            fetch_remote_file(
                "example-org", "example-repo", "main", "index.html",
                opener=lambda request, timeout: FakeResponse(
                    api_payload(b"", kind="dir")
                ),
            )
        with self.assertRaisesRegex(CompareError, "base64 file"):
            fetch_remote_file(
                "example-org", "example-repo", "main", "index.html",
                opener=lambda request, timeout: FakeResponse(
                    api_payload(b"", encoding="none")
                ),
            )

    def test_rejects_path_traversal_before_network(self):
        def forbidden_opener(*args, **kwargs):
            self.fail("network must not be called for an unsafe path")

        with self.assertRaisesRegex(CompareError, "normalized"):
            fetch_remote_file(
                "example-org", "example-repo", "main", "../secret",
                opener=forbidden_opener,
            )

    def test_rejects_invalid_base64(self):
        body = json.dumps({
            "type": "file", "encoding": "base64", "content": "%%%", "sha": "0" * 40
        }).encode("utf-8")
        with self.assertRaisesRegex(CompareError, "valid base64"):
            fetch_remote_file(
                "example-org", "example-repo", "main", "index.html",
                opener=lambda request, timeout: FakeResponse(body),
            )

    def test_enforces_remote_and_response_size_limits(self):
        oversized_file = b"x" * (MAX_FILE_BYTES + 1)
        with self.assertRaisesRegex(CompareError, "Remote file exceeded"):
            fetch_remote_file(
                "example-org", "example-repo", "main", "large.bin",
                opener=lambda request, timeout: FakeResponse(api_payload(oversized_file)),
            )
        oversized_response = b" " * (MAX_API_RESPONSE_BYTES + 1)
        with self.assertRaisesRegex(CompareError, "response exceeded"):
            fetch_remote_file(
                "example-org", "example-repo", "main", "index.html",
                opener=lambda request, timeout: FakeResponse(oversized_response),
            )

    def test_rejects_oversized_local_file_before_network(self):
        with tempfile.TemporaryDirectory() as directory:
            local = Path(directory) / "large.bin"
            local.write_bytes(b"x" * (MAX_FILE_BYTES + 1))
            def forbidden_opener(*args, **kwargs):
                self.fail("network must not be called for an oversized local file")
            with self.assertRaisesRegex(CompareError, "Local file exceeded"):
                compare_file(
                    str(local), "example-org", "example-repo", "main", "large.bin",
                    opener=forbidden_opener,
                )


if __name__ == "__main__":
    unittest.main()
