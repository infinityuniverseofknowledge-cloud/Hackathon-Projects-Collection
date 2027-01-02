import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from compare_published_page import CompareError, fetch_published_page

OWNER = "infinityuniverseofknowledge-cloud"
REPO = "Hackathon-Projects-Collection"
URL = f"https://{OWNER}.github.io/{REPO}/SoftwareSuites/EcoGenesisAI/"


class FakeResponse:
    def __init__(self, body, extra_headers=None):
        self.body = body
        self.offset = 0
        self.status = 200
        self.headers = {
            "Content-Type": "text/html; charset=utf-8",
            "Content-Encoding": "identity",
            "Content-Length": str(len(body)),
        }
        self.headers.update(extra_headers or {})

    def __enter__(self):
        return self

    def __exit__(self, exc_type, exc, traceback):
        return False

    def geturl(self):
        return URL

    def read(self, limit=-1):
        if limit < 0:
            limit = len(self.body) - self.offset
        end = self.offset + min(limit, len(self.body) - self.offset)
        chunk = self.body[self.offset:end]
        self.offset = end
        return chunk


class PublishedPageCacheDiagnosticsTests(unittest.TestCase):
    def test_sends_revalidation_directives_without_credentials(self):
        seen = {}
        def opener(request, timeout):
            seen["headers"] = {key.lower(): value for key, value in request.header_items()}
            return FakeResponse(b"page")

        fetch_published_page(OWNER, REPO, URL, opener=opener)
        self.assertEqual(seen["headers"]["cache-control"], "no-cache, max-age=0")
        self.assertEqual(seen["headers"]["pragma"], "no-cache")
        self.assertNotIn("authorization", seen["headers"])

    def test_captures_only_allowlisted_bounded_printable_headers(self):
        metadata = {}
        def opener(request, timeout):
            return FakeResponse(b"page", {
                "Age": "417", "Cache-Control": "max-age=600", "ETag": '"tag"',
                "Last-Modified": "Sun, 13 Dec 2026 11:52:10 GMT", "X-Cache": "HIT",
                "Set-Cookie": "session=private", "X-Unlisted": "not captured",
            })
        fetch_published_page(OWNER, REPO, URL, opener=opener, response_metadata=metadata)
        self.assertEqual(metadata, {
            "cache_control": "max-age=600", "age": "417", "etag": '"tag"',
            "last_modified": "Sun, 13 Dec 2026 11:52:10 GMT", "x_cache": "HIT",
        })

        invalid = {}
        def bad_headers(request, timeout):
            return FakeResponse(b"page", {
                "Age": "1\r\nSet-Cookie: secret", "X-Cache": "x" * 257,
            })
        fetch_published_page(OWNER, REPO, URL, opener=bad_headers, response_metadata=invalid)
        self.assertEqual(invalid, {})

    def test_rejects_bad_metadata_sink_before_network(self):
        calls = []
        def opener(request, timeout):
            calls.append(request)
            return FakeResponse(b"must not be requested")
        with self.assertRaisesRegex(CompareError, "metadata sink must be a dictionary"):
            fetch_published_page(OWNER, REPO, URL, opener=opener, response_metadata=[])
        self.assertEqual(calls, [])


if __name__ == "__main__":
    unittest.main()
