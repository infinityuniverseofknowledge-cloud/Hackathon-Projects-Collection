"""Offline regression checks for pinned Chart.js CDN usage and audit metadata."""
from html.parser import HTMLParser
from pathlib import Path
import tempfile
import unittest
from unittest import mock

import external_resource_inventory as audit


ROOT = Path(__file__).resolve().parents[1]
CHART_URL = "https://cdn.jsdelivr.net/npm/chart.js@4.6.4/dist/chart.umd.min.js"
CHART_SRI = (
    "sha384-QNblkbyxBIEDBeWMlGbRmPym07awAt0w3j/IL6gBfgQ85NJYarUUYonyyUpT8zPS"
)
APPS = (
    "SoftwareSuites/AetherOS/index.html",
    "SoftwareSuites/OmegaOS/index.html",
)


class _ScriptTags(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.tags = []

    def handle_starttag(self, tag, attrs):
        if tag.lower() == "script":
            self.tags.append(dict(attrs))


class ChartJsCdnPinningTests(unittest.TestCase):
    def test_both_apps_pin_same_umd_artifact_with_sri_and_cors(self):
        for relative in APPS:
            with self.subTest(path=relative):
                html = (ROOT / relative).read_text(encoding="utf-8")
                parser = _ScriptTags()
                parser.feed(html)
                matches = [tag for tag in parser.tags if tag.get("src", "").startswith("https://cdn.jsdelivr.net/npm/chart.js")]
                self.assertEqual(len(matches), 1)
                self.assertEqual(matches[0].get("src"), CHART_URL)
                self.assertEqual(matches[0].get("integrity"), CHART_SRI)
                self.assertEqual(matches[0].get("crossorigin"), "anonymous")
                self.assertIn("new Chart(", html)

    def test_version_segment_heuristics_cover_known_cdn_shapes_only(self):
        cases = (
            ("https://cdn.jsdelivr.net/npm/chart.js@4.6.4/dist/chart.umd.min.js", True, "4.6.4"),
            ("https://cdn.jsdelivr.net/npm/@scope/pkg@1.2.3/file.js", True, "1.2.3"),
            ("https://cdn.jsdelivr.net/npm/chart.js/dist/chart.umd.min.js", True, None),
            ("https://cdn.jsdelivr.net/npm/chart.js@latest/dist/chart.umd.min.js", True, "latest"),
            ("https://unpkg.com/@scope/pkg@2.0.0/index.js", True, "2.0.0"),
            ("https://unpkg.com/react@^18.2.0/umd/react.js", True, "^18.2.0"),
            ("https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js", True, "r128"),
            ("https://cdnjs.cloudflare.com/ajax/libs/three.js/3.2.1-rc.1/three.min.js", True, "3.2.1-rc.1"),
            ("https://cdnjs.cloudflare.com/ajax/libs/three.js/three.min.js", True, None),
            ("https://assets.example/pkg@4.6.4/app.js", False, None),
        )
        for url, expected_known, expected_version in cases:
            with self.subTest(url=url):
                self.assertEqual(audit._cdn_version_segment(url), (expected_known, expected_version))

    def test_summary_separates_known_cdn_references_with_and_without_path_version(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            (root / "apps.html").write_text(
                f'<script src="{CHART_URL}" integrity="{CHART_SRI}"></script>'
                '<script src="https://cdn.jsdelivr.net/npm/chart.js"></script>'
                '<script src="https://assets.example/app.js"></script>',
                encoding="utf-8",
            )
            with mock.patch.object(audit.subprocess, "check_output", return_value=b"apps.html\x00"):
                result = audit.scan_repository(root)
        self.assertEqual(result["known_cdn_resource_references"], 2)
        self.assertEqual(result["known_cdn_references_with_version_segment"], 1)
        self.assertEqual(result["known_cdn_references_without_version_segment"], 1)
        self.assertEqual(result["resources_with_integrity_attribute"], 1)


if __name__ == "__main__":
    unittest.main()
