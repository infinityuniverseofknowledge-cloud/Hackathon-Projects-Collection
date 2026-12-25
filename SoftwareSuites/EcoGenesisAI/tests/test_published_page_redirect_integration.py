"""Loopback integration coverage for GitHub Pages redirect handling."""
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
import sys
from threading import Thread
import unittest
from urllib.request import Request, urlopen
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from compare_published_page import CompareError, fetch_published_page  # noqa: E402

OWNER = "infinityuniverseofknowledge-cloud"
REPO = "Hackathon-Projects-Collection"
URL = f"https://{OWNER}.github.io/{REPO}/SoftwareSuites/EcoGenesisAI/"


class PublishedPageRedirectIntegrationTests(unittest.TestCase):
    def test_default_opener_follows_control_redirect(self):
        requested_path = "/requested/"
        sibling_path = "/requested/UnrelatedPage/"

        class RedirectServer(BaseHTTPRequestHandler):
            target_hits = 0

            def do_GET(self):
                if self.path == requested_path:
                    self.send_response(302)
                    self.send_header("Location", sibling_path)
                    self.send_header("Content-Length", "0")
                    self.end_headers()
                elif self.path == sibling_path:
                    type(self).target_hits += 1
                    body = b"<html>wrong sibling</html>"
                    self.send_response(200)
                    self.send_header("Content-Type", "text/html")
                    self.send_header("Content-Length", str(len(body)))
                    self.end_headers()
                    self.wfile.write(body)
                else:
                    self.send_error(404)

            def log_message(self, format_string, *args):
                pass

        server = HTTPServer(("127.0.0.1", 0), RedirectServer)
        worker = Thread(target=server.serve_forever, daemon=True)
        worker.start()
        try:
            local_url = f"http://127.0.0.1:{server.server_port}{requested_path}"
            with urlopen(local_url, timeout=5) as response:
                self.assertEqual(response.status, 200)
                self.assertEqual(response.read(), b"<html>wrong sibling</html>")
            self.assertEqual(RedirectServer.target_hits, 1)
        finally:
            server.shutdown()
            worker.join(timeout=5)
            server.server_close()

    def test_pages_opener_rejects_redirects_without_requesting_sibling(self):
        requested_path = "/requested/"
        sibling_path = "/requested/UnrelatedPage/"

        class RedirectServer(BaseHTTPRequestHandler):
            redirect_status = 302
            target_hits = 0

            def do_GET(self):
                if self.path == requested_path:
                    self.send_response(type(self).redirect_status)
                    self.send_header("Location", sibling_path)
                    self.send_header("Content-Length", "0")
                    self.end_headers()
                elif self.path == sibling_path:
                    type(self).target_hits += 1
                    body = b"<html>wrong sibling</html>"
                    self.send_response(200)
                    self.send_header("Content-Type", "text/html")
                    self.send_header("Content-Length", str(len(body)))
                    self.end_headers()
                    self.wfile.write(body)
                else:
                    self.send_error(404)

            def log_message(self, format_string, *args):
                pass

        server = HTTPServer(("127.0.0.1", 0), RedirectServer)
        worker = Thread(target=server.serve_forever, daemon=True)
        worker.start()
        local_url = f"http://127.0.0.1:{server.server_port}{requested_path}"

        def route_initial_request(url, **kwargs):
            self.assertEqual(url, URL)
            return Request(local_url, **kwargs)

        try:
            for status in (301, 302, 303, 307, 308):
                with self.subTest(status=status):
                    RedirectServer.redirect_status = status
                    with patch("compare_published_page.Request", side_effect=route_initial_request):
                        with self.assertRaisesRegex(CompareError, "must use HTTPS"):
                            fetch_published_page(OWNER, REPO, URL)
                    self.assertEqual(RedirectServer.target_hits, 0)
        finally:
            server.shutdown()
            worker.join(timeout=5)
            server.server_close()


if __name__ == "__main__":
    unittest.main()
