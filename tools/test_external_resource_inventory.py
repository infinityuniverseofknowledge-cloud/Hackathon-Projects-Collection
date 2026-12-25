import contextlib
import io
import json
import tempfile
import unittest
from pathlib import Path
from unittest import mock
import external_resource_inventory as audit

class ExternalResourceInventoryTests(unittest.TestCase):
    def parse(self, source): return audit.parse_html_document(source, "fixture.html")
    def test_script_sanitizes_query_fragment_and_keeps_sri_presence(self):
        row=self.parse('<script integrity="sha256-x" src="https://CDN.example/lib.js?v=2#top"></script>')[0]
        self.assertEqual(row["url"],"https://cdn.example/lib.js"); self.assertEqual(row["origin"],"https://cdn.example"); self.assertTrue(row["integrity_attribute_present"])
    def test_empty_integrity_attribute_is_still_present(self):
        self.assertTrue(self.parse('<script src="https://x.test/a.js" integrity></script>')[0]["integrity_attribute_present"])
    def test_source_order_and_columns_are_stable(self):
        rows=self.parse('<SCRIPT defer SRC=https://cdn.example/a.js></SCRIPT>' "<script src='//cdn.example/b.js'></script>")
        self.assertEqual([r["url"] for r in rows],["https://cdn.example/a.js","//cdn.example/b.js"]); self.assertLess(rows[0]["column"],rows[1]["column"])
    def test_stylesheet_modulepreload_and_preloads(self):
        source=('<LINK href="https://a.test/x.css" rel="alternate stylesheet">' '<link rel="modulepreload" href="https://a.test/m.js">' '<link as="script" rel="preload" href="https://a.test/p.js">' '<link as="style" rel="preload" href="https://a.test/p.css">' '<link as="font" rel="preload" href="https://a.test/font.woff2">' '<link rel="canonical" href="https://a.test/page">')
        self.assertEqual([r["kind"] for r in self.parse(source)],["stylesheet","modulepreload","preload_script","preload_style"])
    def test_prefetch_limited_to_script_style(self):
        rows=self.parse('<link rel="prefetch" as="script" href="https://x.test/a.js"><link rel="prefetch" as="image" href="https://x.test/a.png">')
        self.assertEqual([r["kind"] for r in rows],["prefetch_script"])
    def test_external_base_separate_and_relative_not_resolved(self):
        rows=self.parse('<base href="https://cdn.example/app/"><script src="./bundle.js"></script>')
        self.assertEqual([r["kind"] for r in rows],["base_href"])
    def test_local_nonnetwork_and_anchor_ignored(self):
        source=('<script src="local.js"></script><script src="/root.js"></script>' '<script src="#frag"></script><script src="data:x"></script>' '<script src="javascript:alert(1)"></script><script src="ftp://x/a.js"></script>' '<a href="https://example.com/link">link</a>')
        self.assertEqual(self.parse(source),[])
    def test_protocol_relative_credentials_and_query_removed(self):
        row=self.parse('<script src="//user:secret@CDN.example:8443/x.js?token=secret"></script>')[0]
        self.assertEqual(row["url"],"//cdn.example:8443/x.js"); self.assertEqual(row["origin"],"//cdn.example:8443"); self.assertNotIn("secret",row["url"])
    def test_ports_ipv6_and_idna(self):
        rows=self.parse('<script src="https://EXAMPLE.test:443/a.js"></script><script src="http://[2001:db8::1]:8080/a.js"></script><script src="https://bücher.example/a.js"></script>')
        self.assertEqual(rows[0]["origin"],"https://example.test"); self.assertEqual(rows[1]["origin"],"http://[2001:db8::1]:8080"); self.assertEqual(rows[2]["origin"],"https://xn--bcher-kva.example")
    def test_entities_decoded(self):
        row=self.parse('<script src="https://cdn.example/a&amp;b.js?x=1&amp;y=2"></script>')[0]
        self.assertEqual(row["url"],"https://cdn.example/a&b.js")
    def test_comment_and_inline_script_not_scanned(self):
        source=('<!-- <script src="https://comment.test/x.js"></script> -->' "<script>const fake = '<script src=\"https://inline.test/y.js\">';</script>")
        self.assertEqual(self.parse(source),[])
    def test_duplicates_preserved_and_malformed_markup_tolerated(self):
        rows=self.parse('<script src="https://x.test/a.js"></script><script src="https://x.test/a.js"></script><div><link rel=stylesheet href=https://css.test/a.css>')
        self.assertEqual(len(rows),3); self.assertEqual({r["origin"] for r in rows},{"https://x.test","https://css.test"})
    def test_duplicate_attributes_keep_first(self):
        rows=self.parse('<script src="https://first.test/a.js" src="https://second.test/b.js"></script>')
        self.assertEqual(len(rows),1); self.assertEqual(rows[0]["origin"],"https://first.test")
    def test_browser_ignored_ascii_whitespace_removed_before_url_parse(self):
        source=('<script src="https://cdn.example/a\n.js"></script>'
                '<script src="ht\ntps://cdn.example/b.js"></script>'
                '<script src="https://cdn.example/c\r.js"></script>'
                '<script src="//cdn.example/d\t.js"></script>')
        self.assertEqual([row["url"] for row in self.parse(source)], [
            "https://cdn.example/a.js", "https://cdn.example/b.js",
            "https://cdn.example/c.js", "//cdn.example/d.js",
        ])

    def test_invalid_urls_rejected(self):
        source=('<script src="https://x.test/a b.js"></script>' '<script src="https://[bad/a.js"></script><script src="https://x.test:bad/a.js"></script>')
        self.assertEqual(self.parse(source),[])
    def test_repo_path_guard(self):
        for path in ("","/abs.html","../x","a/../x","a\\b","a\x00b","./a.html"): self.assertFalse(audit._safe_repo_path(path))
        self.assertTrue(audit._safe_repo_path("dir/name with space.html")); self.assertTrue(audit._safe_repo_path("line\nbreak.html"))
    def test_symlink_and_out_of_root_rejected(self):
        with tempfile.TemporaryDirectory() as d:
            root=Path(d)/"repo"; root.mkdir(); outside=Path(d)/"outside.html"; outside.write_text("x",encoding="utf-8"); (root/"link.html").symlink_to(outside)
            inside=root/"inside.html"; inside.write_text("x",encoding="utf-8"); (root/"inside-link.html").symlink_to(inside)
            with self.assertRaises(audit.AuditError) as internal_error: audit._read_tracked_html(root,"inside-link.html")
            self.assertEqual(internal_error.exception.status,"symlink_path")
            linked=Path(d)/"outside-dir"; linked.mkdir(); (linked/"child.html").write_text("x",encoding="utf-8"); (root/"linked-dir").symlink_to(linked,target_is_directory=True)
            for path in ("link.html","linked-dir/child.html","../outside.html","/etc/passwd"):
                with self.assertRaises(audit.AuditError): audit._read_tracked_html(root,path)
    def test_reader_byte_limit(self):
        with tempfile.TemporaryDirectory() as d:
            root=Path(d); (root/"a.html").write_bytes(b"123")
            with mock.patch.object(audit,"MAX_HTML_BYTES",3):
                self.assertEqual(audit._read_tracked_html(root,"a.html"),b"123"); (root/"a.html").write_bytes(b"1234")
                with self.assertRaises(audit.AuditError) as e: audit._read_tracked_html(root,"a.html")
                self.assertEqual(e.exception.status,"oversized_html")
    def test_per_file_reference_limit(self):
        source='<script src="https://x.test/a.js"></script><script src="https://x.test/b.js"></script>'
        with mock.patch.object(audit,"MAX_REFERENCES_PER_FILE",1):
            with self.assertRaises(audit.AuditError) as e: self.parse(source)
        self.assertEqual(e.exception.status,"reference_limit_exceeded")
    def test_index_nul_paths_invalid_utf8_and_skips(self):
        with tempfile.TemporaryDirectory() as d:
            root=Path(d); (root/"line\nbreak.html").write_text('<script src="https://cdn.test/a.js"></script>',encoding="utf-8"); (root/"bad.html").write_bytes(b"\xff")
            paths=b"line\nbreak.html\x00bad.html\x00notes.txt\x00"
            with mock.patch.object(audit.subprocess,"check_output",return_value=paths) as run: result=audit.scan_repository(root)
            self.assertEqual(run.call_args.args[0][-2:],["ls-files","-z"]); self.assertEqual((result["tracked_html_files"],result["scanned_html_files"],result["external_resource_references"]),(2,1,1))
            self.assertEqual(result["skipped_files"],[{"path":"bad.html","status":"invalid_utf8"}])
    def test_summary_repeatable_distinguishes_counts(self):
        with tempfile.TemporaryDirectory() as d:
            root=Path(d); (root/"a.html").write_text('<script src="https://x.test/a.js"></script><script src="https://x.test/a.js"></script>',encoding="utf-8")
            with mock.patch.object(audit.subprocess,"check_output",return_value=b"a.html\x00"): first=audit.scan_repository(root); second=audit.scan_repository(root)
        self.assertEqual(first,second); self.assertEqual((first["external_resource_references"],first["files_with_external_resources"],first["unique_external_resource_urls"],first["unique_external_origins"]),(2,1,1,1))
    def test_total_limit_aborts_not_partial(self):
        with tempfile.TemporaryDirectory() as d:
            root=Path(d); (root/"a.html").write_text('<script src="https://x.test/a.js"></script><script src="https://x.test/b.js"></script>',encoding="utf-8")
            with mock.patch.object(audit.subprocess,"check_output",return_value=b"a.html\x00"):
                with mock.patch.object(audit,"MAX_TOTAL_REFERENCES",1):
                    with self.assertRaises(audit.AuditError) as e: audit.scan_repository(root)
        self.assertEqual(e.exception.status,"total_reference_limit_exceeded")
    def test_git_and_root_failures_explicit(self):
        with tempfile.TemporaryDirectory() as d:
            with mock.patch.object(audit.subprocess,"check_output",side_effect=FileNotFoundError("git")):
                with self.assertRaises(audit.AuditError) as e: audit.scan_repository(Path(d))
            self.assertEqual(e.exception.status,"git_index_unavailable")
            with self.assertRaises(audit.AuditError): audit.scan_repository(Path(d)/"missing")
    def test_cli_ascii_json(self):
        expected={"tracked_html_files":1,"external_references":[],"skipped_files":[]}; output=io.StringIO()
        with mock.patch.object(audit,"scan_repository",return_value=expected):
            with contextlib.redirect_stdout(output): self.assertEqual(audit.main(["--root","/virtual"]),0)
        self.assertTrue(output.getvalue().isascii()); self.assertEqual(json.loads(output.getvalue()),expected)

if __name__ == "__main__": unittest.main()
