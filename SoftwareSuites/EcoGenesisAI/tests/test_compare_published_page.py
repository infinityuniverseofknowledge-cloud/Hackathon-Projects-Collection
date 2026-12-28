"""Unit tests for the read-only GitHub Pages HTML comparator."""
from pathlib import Path
import sys
import tempfile
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from compare_published_page import (  # noqa: E402
    CompareError,
    MAX_FILE_BYTES,
    _SafePagesRedirectHandler,
    compare_published_page,
    fetch_published_page,
    git_blob_sha,
)

OWNER = "infinityuniverseofknowledge-cloud"
REPO = "Hackathon-Projects-Collection"
URL = f"https://{OWNER}.github.io/{REPO}/SoftwareSuites/EcoGenesisAI/"


class FakeResponse:
    def __init__(self, body, *, status=200, content_type="text/html; charset=utf-8",
                 content_encoding="", content_length=None, final_url=URL, max_chunk=None):
        self.body = body
        self.offset = 0
        self.read_calls = 0
        self.max_chunk = max_chunk
        self.status = status
        self.headers = {"Content-Type": content_type, "Content-Encoding": content_encoding}
        if content_length is not None:
            self.headers["Content-Length"] = str(content_length)
        self.final_url = final_url

    def __enter__(self):
        return self

    def __exit__(self, exc_type, exc, traceback):
        return False

    def geturl(self):
        return self.final_url

    def read(self, limit=-1):
        self.read_calls += 1
        remaining = len(self.body) - self.offset
        if limit < 0:
            limit = remaining
        if self.max_chunk is not None:
            limit = min(limit, self.max_chunk)
        end = self.offset + min(limit, remaining)
        chunk = self.body[self.offset:end]
        self.offset = end
        return chunk


class PublishedPageComparatorTests(unittest.TestCase):
    def test_fetches_exact_bytes_with_public_read_only_headers(self):
        body = b"<!doctype html>\nexact bytes\n"
        seen = {}

        def opener(request, timeout):
            seen["url"] = request.full_url
            seen["timeout"] = timeout
            seen["headers"] = {key.lower(): value for key, value in request.header_items()}
            return FakeResponse(body)

        page_bytes, page_sha = fetch_published_page(OWNER, REPO, URL, opener=opener)
        self.assertEqual(page_bytes, body)
        self.assertEqual(page_sha, git_blob_sha(body))
        self.assertEqual(seen["url"], URL)
        self.assertEqual(seen["timeout"], 15)
        self.assertEqual(seen["headers"]["accept"], "text/html")
        self.assertEqual(seen["headers"]["accept-encoding"], "identity")
        self.assertNotIn("authorization", seen["headers"])

    def test_rejects_unsafe_url_before_network(self):
        invalid = [
            URL.replace("https://", "http://", 1),
            URL.replace(f"{OWNER}.github.io", "other.github.io"),
            URL.replace(f"/{REPO}/", "/another-repo/"),
            URL + "?cache=1",
            URL + "#fragment",
            URL.replace("https://", "https://user@", 1),
            URL.replace(".github.io/", ".github.io:444/"),
            URL.replace("EcoGenesisAI/", "%2e%2e/"),
        ]
        def forbidden_opener(*args, **kwargs):
            self.fail("network must not be called for an unsafe URL")
        for url in invalid:
            with self.subTest(url=url), self.assertRaises(CompareError):
                fetch_published_page(OWNER, REPO, url, opener=forbidden_opener)

    def test_rejects_encoded_path_controls_before_network(self):
        invalid_paths = ["bad%00path", "bad%0Apath", "bad%7Fpath", "bad%20path"]

        def forbidden_opener(*args, **kwargs):
            self.fail("network must not be called for an encoded control or whitespace path")

        for path in invalid_paths:
            url = URL + path
            with self.subTest(path=path), self.assertRaisesRegex(
                CompareError, "encoded whitespace/control"
            ):
                fetch_published_page(OWNER, REPO, url, opener=forbidden_opener)

    def test_rejects_encoded_path_separator_before_network(self):
        invalid_paths = ["part%2Fchild", "part%2fchild"]
        def forbidden_opener(*args, **kwargs):
            self.fail("network must not be called for an encoded path separator")
        for path in invalid_paths:
            with self.subTest(path=path), self.assertRaisesRegex(CompareError, "encoded path separator"):
                fetch_published_page(OWNER, REPO, URL + path, opener=forbidden_opener)

    def test_rejects_redirect_outside_owner_or_repository(self):
        handler = _SafePagesRedirectHandler(OWNER, REPO, URL)
        request = __import__("urllib.request", fromlist=["Request"]).Request(URL)
        with self.assertRaisesRegex(CompareError, "owner's github.io host"):
            handler.redirect_request(request, None, 302, "Found", {}, "https://attacker.example/file")
        with self.assertRaisesRegex(CompareError, "inside this repository"):
            handler.redirect_request(request, None, 302, "Found", {},
                                     f"https://{OWNER}.github.io/other-repo/file")

    def test_rejects_redirect_to_sibling_path_inside_repository(self):
        handler = _SafePagesRedirectHandler(OWNER, REPO, URL)
        request = __import__("urllib.request", fromlist=["Request"]).Request(URL)
        sibling_url = URL.replace("EcoGenesisAI/", "UnrelatedPage/")
        with self.assertRaisesRegex(CompareError, "changed the requested path"):
            handler.redirect_request(request, None, 302, "Found", {}, sibling_url)

    def test_rejects_redirect_that_decodes_an_encoded_path_separator(self):
        encoded_url = URL + "part%2Fchild"
        handler = _SafePagesRedirectHandler(OWNER, REPO, URL)
        request = __import__("urllib.request", fromlist=["Request"]).Request(URL)
        with self.assertRaisesRegex(CompareError, "encoded path separator"):
            handler.redirect_request(request, None, 302, "Found", {}, encoded_url)

    def test_response_must_be_successful_html_without_compression(self):
        cases = [
            (FakeResponse(b"not found", status=404), "HTTP 404"),
            (FakeResponse(b"{}", content_type="application/json"), "text/html"),
            (FakeResponse(b"compressed", content_encoding="gzip"), "content encoding"),
        ]
        for response, message in cases:
            with self.subTest(message=message), self.assertRaisesRegex(CompareError, message):
                fetch_published_page(OWNER, REPO, URL,
                                     opener=lambda request, timeout: response)

    def test_rejects_redirected_final_url_outside_repository(self):
        response = FakeResponse(b"<html>", final_url=f"https://{OWNER}.github.io/other/file")
        with self.assertRaisesRegex(CompareError, "inside this repository"):
            fetch_published_page(OWNER, REPO, URL,
                                 opener=lambda request, timeout: response)

    def test_same_repo_sibling_redirect_cannot_fake_an_exact_match(self):
        body = b"<html>candidate</html>"
        sibling_url = URL.replace("EcoGenesisAI/", "UnrelatedPage/")
        response = FakeResponse(body, final_url=sibling_url)
        with tempfile.TemporaryDirectory() as directory:
            local = Path(directory) / "candidate.html"
            local.write_bytes(body)
            with self.assertRaisesRegex(CompareError, "changed the requested path"):
                compare_published_page(
                    str(local), OWNER, REPO, URL,
                    opener=lambda request, timeout: response,
                )

    def test_encoded_separator_redirect_cannot_fake_an_exact_match(self):
        body = b"<html>candidate</html>"
        response = FakeResponse(body, final_url=URL + "part%2Fchild")
        with tempfile.TemporaryDirectory() as directory:
            local = Path(directory) / "candidate.html"
            local.write_bytes(body)
            with self.assertRaisesRegex(CompareError, "encoded path separator"):
                compare_published_page(
                    str(local), OWNER, REPO, URL,
                    opener=lambda request, timeout: response,
                )

    def test_rejects_truncated_declared_body_even_when_prefix_matches_local(self):
        body = b"candidate prefix"
        response = FakeResponse(body, content_length=len(body) + 40)
        with tempfile.TemporaryDirectory() as directory:
            local = Path(directory) / "candidate.html"
            local.write_bytes(body)
            with self.assertRaisesRegex(CompareError, "Content-Length"):
                compare_published_page(
                    str(local), OWNER, REPO, URL,
                    opener=lambda request, timeout: response,
                )

    def test_short_reads_without_content_length_consume_full_body(self):
        body = b"candidate prefix plus an unseen tail"
        candidate_prefix = b"candidate prefix"
        response = FakeResponse(body, max_chunk=len(candidate_prefix))
        with tempfile.TemporaryDirectory() as directory:
            local = Path(directory) / "candidate.html"
            local.write_bytes(candidate_prefix)
            local_sha, page_sha, matched = compare_published_page(
                str(local), OWNER, REPO, URL,
                opener=lambda request, timeout: response,
            )
        self.assertFalse(matched)
        self.assertEqual(local_sha, git_blob_sha(candidate_prefix))
        self.assertEqual(page_sha, git_blob_sha(body))
        self.assertGreater(response.read_calls, 1)

    def test_incomplete_http_response_is_reported_safely(self):
        from http.client import IncompleteRead

        def fail_open(request, timeout):
            raise IncompleteRead(b"partial", expected=100)

        with self.assertRaisesRegex(CompareError, "incomplete or malformed"):
            fetch_published_page(OWNER, REPO, URL, opener=fail_open)

    def test_rejects_invalid_or_oversized_declared_content_length(self):
        cases = [
            ("not-a-number", "invalid Content-Length"),
            (str(MAX_FILE_BYTES + 1), "exceeded the size limit"),
        ]
        for declared, message in cases:
            response = FakeResponse(b"", content_length=declared)
            with self.subTest(declared=declared), self.assertRaisesRegex(CompareError, message):
                fetch_published_page(
                    OWNER, REPO, URL, opener=lambda request, timeout: response
                )

    def test_enforces_page_size_limit(self):
        response = FakeResponse(b"x" * (MAX_FILE_BYTES + 1))
        with self.assertRaisesRegex(CompareError, "exceeded the size limit"):
            fetch_published_page(OWNER, REPO, URL,
                                 opener=lambda request, timeout: response)

    def test_rejects_oversized_local_file_before_network(self):
        with tempfile.TemporaryDirectory() as directory:
            local = Path(directory) / "large.html"
            local.write_bytes(b"x" * (MAX_FILE_BYTES + 1))
            def forbidden_opener(*args, **kwargs):
                self.fail("network must not be called for an oversized local file")
            with self.assertRaisesRegex(CompareError, "Local file exceeded"):
                compare_published_page(str(local), OWNER, REPO, URL, opener=forbidden_opener)

    def test_reports_exact_match_and_stale_publication_mismatch(self):
        for published, expected in [(b"candidate html", True), (b"old main html", False)]:
            with self.subTest(expected_match=expected), tempfile.TemporaryDirectory() as directory:
                local = Path(directory) / "candidate.html"
                local.write_bytes(b"candidate html")
                local_sha, page_sha, matched = compare_published_page(
                    str(local), OWNER, REPO, URL,
                    opener=lambda request, timeout: FakeResponse(published),
                )
                self.assertEqual(matched, expected)
                self.assertEqual(local_sha, git_blob_sha(b"candidate html"))
                self.assertEqual(page_sha, git_blob_sha(published))


if __name__ == "__main__":
    unittest.main()
