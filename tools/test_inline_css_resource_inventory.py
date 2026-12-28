import contextlib
import io
import json
import random
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).parent))
import inline_css_resource_inventory as audit


class InlineCssResourceInventoryTests(unittest.TestCase):
    def parse(self, source):
        return audit.parse_html(source, "fixture.html")

    def test_import_and_url_are_classified_and_queries_redacted(self):
        rows = audit.scan_css('@import url("https://fonts.example/a.css?family=x"); .a{src:url(//cdn.example/f.woff2)}', "a.html")
        self.assertEqual([row["kind"] for row in rows], ["css_import", "css_url"])
        self.assertEqual(rows[0]["url"], "https://fonts.example/a.css")
        self.assertEqual(rows[1]["url"], "//cdn.example/f.woff2")

    def test_url_credentials_query_fragment_are_redacted(self):
        row = audit.scan_css('x{a:url("https://u:secret@CDN.example:443/a?token=secret#frag")}', "x")[0]
        self.assertEqual(row["origin"], "https://cdn.example")
        self.assertEqual(row["url"], "https://cdn.example/a")
        self.assertNotIn("secret", str(row))
        self.assertNotIn("frag", str(row))

    def test_protocol_relative_and_idna_normalized(self):
        rows = audit.scan_css("x{a:url(//BÜCHER.example/a);b:url(http://cdn.example:8080/b)}", "x")
        self.assertEqual(rows[0]["origin"], "//xn--bcher-kva.example")
        self.assertEqual(rows[1]["origin"], "http://cdn.example:8080")

    def test_local_data_fragment_blob_and_non_http_ignored(self):
        css = "x{a:url(../a);b:url(#id);c:url(data:x);d:url(blob:https://x);e:url(ftp://x/a)}"
        self.assertEqual(audit.scan_css(css, "x"), [])

    def test_comments_strings_and_script_text_ignored(self):
        css = '/* url(https://comment.invalid/a) */ x{content:"url(https://string.invalid/a)";fill:url(#g)}'
        self.assertEqual(audit.scan_css(css, "x"), [])
        self.assertEqual(self.parse('<script>const x="url(https://script.invalid/a)";</script>'), [])

    def test_comments_between_import_tokens(self):
        rows = audit.scan_css('@import /*a*/ url(/*b*/ "https://cdn.example/a.css");', "x")
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["kind"], "css_import")

    def test_escaped_or_malformed_candidates_fail_closed(self):
        css = 'a{x:url(https://x.invalid/a\\20 b);y:url("https://x.invalid/a);z:url("https://x.invalid/a\\20 b")}'
        self.assertEqual(audit.scan_css(css, "x"), [])

    def test_invalid_newline_in_css_string_not_repaired_as_url(self):
        self.assertEqual(audit.scan_css('x{a:url("https://x.invalid/a\n.js")}', "x"), [])

    def test_css_comments_cannot_supply_url(self):
        self.assertEqual(audit.scan_css('x{a:url(/* https://x.invalid/a */)}', "x"), [])

    def test_invalid_url_function_spacing_and_parentheses_fail_closed(self):
        css = "a{x:url (https://space.example/a);y:url(https://paren.example/a(b))}"
        self.assertEqual(audit.scan_css(css, "x"), [])

    def test_css_line_endings_count_as_lines(self):
        for newline in ("\n", "\r", "\r\n", "\f"):
            with self.subTest(newline=repr(newline)):
                rows = audit.scan_css("a{}" + newline + "b{background:url(https://cdn.example/a)}", "x")
                self.assertEqual(rows[0]["line"], 2)

    def test_exact_block_location(self):
        rows = audit.scan_css("a{\n background: url(\"https://cdn.example/a.png\");\n}", "x", base_line=10)
        self.assertEqual((rows[0]["line"], rows[0]["column"]), (11, 13))
        self.assertEqual(rows[0]["location_precision"], "exact")

    def test_style_attributes_report_tag_open_precision(self):
        rows = self.parse('<div\n style="background:url(https://img.example/a.png)">')
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["context"], "style_attribute")
        self.assertEqual(rows[0]["location_precision"], "tag_open")
        self.assertEqual(rows[0]["line"], 1)

    def test_style_blocks_scanned_but_link_and_script_not_double_counted(self):
        source = ('<link rel="stylesheet" href="https://tag.example/a.css"><style>\n'
                  '@import "https://fonts.example/a.css?x=1";\n'
                  '.a{background:url(//cdn.example/a.png)}</style>'
                  '<body style="background:url(https://img.example/a.png)">'
                  '<script>url(https://script.example/a)</script>')
        rows = audit.parse_html(source, "page.html")
        self.assertEqual(len(rows), 3)
        self.assertEqual({row["context"] for row in rows}, {"style_block", "style_attribute"})
        self.assertNotIn("tag.example", str(rows))
        self.assertNotIn("script.example", str(rows))

    def test_entity_decoding_in_style_attribute(self):
        row = self.parse('<div style="background:url(https://x.example/a&amp;b.png?token=x)">')[0]
        self.assertEqual(row["url"], "https://x.example/a&b.png")

    def test_per_file_limit_covers_multiple_style_fragments(self):
        source = '<div style="url(https://x.example/1)"><style>url(https://x.example/2)</style>'
        with mock.patch.object(audit, "MAX_REFERENCES_PER_FILE", 1):
            with self.assertRaises(audit.AuditError) as error:
                audit.parse_html(source, "x")
        self.assertEqual(error.exception.status, "reference_limit_exceeded")

    def test_css_byte_limit(self):
        with mock.patch.object(audit, "MAX_CSS_BYTES", 3):
            with self.assertRaises(audit.AuditError) as error:
                audit.scan_css("1234", "x")
        self.assertEqual(error.exception.status, "oversized_css")

    def test_tracked_paths_only_and_symlink_reported(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            (root / "tracked.html").write_text('<style>url(https://x.example/a)</style>', encoding="utf-8")
            (root / "untracked.html").write_text('<style>url(https://u.example/a)</style>', encoding="utf-8")
            (root / "linked.html").symlink_to(root / "tracked.html")
            subprocess.run(["git", "init", "-q", str(root)], check=True)
            subprocess.run(["git", "-C", str(root), "add", "tracked.html", "linked.html"], check=True)
            result = audit.scan_repository(root)
        self.assertEqual(result["tracked_html_files"], 2)
        self.assertEqual(result["scanned_html_files"], 1)
        self.assertEqual(result["external_inline_css_references"], 1)
        self.assertEqual(result["content_source"], "working_tree_bytes_for_git_tracked_paths")
        self.assertEqual(result["skipped_files"], [{"path": "linked.html", "status": "symlink_path"}])

    def test_repository_summary_counts_rows_and_unique_values(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            (root / "a.html").write_text(
                '<style>@import "https://one.example/a.css";'
                'a{background:url(https://two.example/a.png)}</style>', encoding="utf-8")
            subprocess.run(["git", "init", "-q", str(root)], check=True)
            subprocess.run(["git", "-C", str(root), "add", "a.html"], check=True)
            result = audit.scan_repository(root)
        self.assertEqual(result["external_inline_css_references"], len(result["external_references"]))
        self.assertEqual(result["css_import_references"], 1)
        self.assertEqual(result["css_url_references"], 1)
        self.assertEqual(result["files_with_external_inline_css"], 1)
        self.assertEqual(result["unique_external_urls"], 2)
        self.assertEqual(result["unique_external_origins"], 2)

    def test_worktree_content_for_tracked_path_is_explicit(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            (root / "a.html").write_text('<style>url(https://first.example/a)</style>', encoding="utf-8")
            subprocess.run(["git", "init", "-q", str(root)], check=True)
            subprocess.run(["git", "-C", str(root), "add", "a.html"], check=True)
            (root / "a.html").write_text('<style>url(https://second.example/a)</style>', encoding="utf-8")
            with mock.patch.object(audit.subprocess, "check_output", return_value=b"a.html\x00"):
                result = audit.scan_repository(root)
        self.assertEqual(result["external_references"][0]["origin"], "https://second.example")

    def test_total_bound_fails_without_partial_result(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            for name in ("a.html", "b.html"):
                (root / name).write_text('<style>url(https://x.example/a)</style>', encoding="utf-8")
            with mock.patch.object(audit.subprocess, "check_output", return_value=b"a.html\x00b.html\x00"):
                with mock.patch.object(audit, "MAX_TOTAL_REFERENCES", 1):
                    with self.assertRaises(audit.AuditError) as error:
                        audit.scan_repository(root)
        self.assertEqual(error.exception.status, "total_reference_limit_exceeded")

    def test_cli_json_is_ascii_and_round_trips(self):
        result = {"external_inline_css_references": 1, "external_references": [{"url": "https://xn--bcher-kva.example/a"}], "skipped_files": []}
        output = io.StringIO()
        with mock.patch.object(audit, "scan_repository", return_value=result):
            with contextlib.redirect_stdout(output):
                self.assertEqual(audit.main(["--root", "/virtual"]), 0)
        self.assertTrue(output.getvalue().isascii())
        self.assertEqual(json.loads(output.getvalue()), result)

    def test_seeded_malformed_css_corpus_never_leaks_query_or_credentials(self):
        rng = random.Random(20261228)
        alphabet = " abcdef0123\\\"\'()/*@url:;\t\r\n"
        for _ in range(300):
            fragment = "x{a:url(\"https://user:secret@cdn.example/" + "".join(
                rng.choice(alphabet) for _ in range(rng.randrange(0, 50))
            ) + "?token=private#frag\")}"
            rows = audit.scan_css(fragment, "fuzz.html")
            for row in rows:
                self.assertNotIn("secret", str(row))
                self.assertNotIn("private", str(row))
                self.assertNotIn("frag", str(row))
                self.assertEqual(row["origin"], "https://cdn.example")

    def test_cli_failure_emits_stable_status(self):
        stderr = io.StringIO()
        with mock.patch.object(audit, "scan_repository", side_effect=audit.AuditError("git_index_unavailable", "raw detail")):
            with contextlib.redirect_stderr(stderr):
                self.assertEqual(audit.main(["--root", "/virtual"]), 2)
        self.assertEqual(stderr.getvalue().strip(), "inline CSS resource inventory failed: git_index_unavailable")


if __name__ == "__main__":
    unittest.main()
