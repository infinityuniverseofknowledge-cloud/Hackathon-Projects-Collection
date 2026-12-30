import json
import tempfile
import unittest
from pathlib import Path
from unittest import mock

import compare_release_state as preflight
from compare_remote_file import git_blob_sha


class CompareReleaseStateTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.local = Path(self.temp.name) / "candidate.html"
        self.local.write_bytes(b"candidate")
        self.candidate = b"candidate"
        self.baseline = b"old-main"
        self.page = b"old-main"

    def tearDown(self):
        self.temp.cleanup()

    def api(self, owner, repo, ref, path, opener):
        data = self.candidate if ref == "candidate" else self.baseline
        return data, git_blob_sha(data)

    def pages(self, owner, repo, url, opener):
        return self.page, git_blob_sha(self.page)

    def run_check(self):
        return preflight.compare_release_state(
            str(self.local), "owner", "repo", "dir/index.html", "candidate",
            "https://owner.github.io/repo/dir/", "main", self.api, self.pages,
        )

    def test_identifies_baseline_still_published(self):
        result = self.run_check()
        self.assertEqual(result["status"], "PAGE_BYTES_MATCH_BASELINE_ONLY")
        self.assertFalse(result["all_bytes_match_target"])
        self.assertTrue(result["local"]["matches_target"])
        self.assertTrue(result["published"]["matches_baseline"])
        self.assertFalse(result["published"]["matches_target"])

    def test_ready_only_when_local_and_pages_match_target(self):
        self.page = self.candidate
        result = self.run_check()
        self.assertEqual(result["status"], "PAGE_BYTES_MATCH_TARGET")
        self.assertTrue(result["all_bytes_match_target"])

    def test_unknown_live_body_is_not_mislabeled_as_baseline(self):
        self.page = b"third-version"
        result = self.run_check()
        self.assertEqual(result["status"], "PAGE_BYTES_MATCH_NEITHER")
        self.assertFalse(result["published"]["matches_baseline"])
        self.assertFalse(result["published"]["matches_target"])

    def test_local_mismatch_prevents_ready_even_if_pages_match_target(self):
        self.local.write_bytes(b"wrong-local")
        self.page = self.candidate
        result = self.run_check()
        self.assertEqual(result["status"], "PAGE_BYTES_MATCH_TARGET")
        self.assertFalse(result["all_bytes_match_target"])
        self.assertFalse(result["local"]["matches_target"])
        self.assertTrue(result["published"]["matches_target"])

    def test_inconsistent_reported_sha_fails_closed(self):
        def bad_api(owner, repo, ref, path, opener):
            return self.candidate, "0" * 40
        with self.assertRaises(preflight.PreflightError):
            preflight.compare_release_state(
                str(self.local), "owner", "repo", "x", "candidate",
                "https://owner.github.io/repo/x", api_fetcher=bad_api, pages_fetcher=self.pages,
            )

    def test_remote_fetch_error_is_propagated(self):
        def broken(*args):
            raise preflight.ApiCompareError("blocked")
        with self.assertRaises(preflight.ApiCompareError):
            preflight.compare_release_state(
                str(self.local), "owner", "repo", "x", "candidate",
                "https://owner.github.io/repo/x", api_fetcher=broken, pages_fetcher=self.pages,
            )

    def test_oversized_local_fails_before_any_network(self):
        self.local.write_bytes(b"four")
        api = mock.Mock(side_effect=AssertionError("network must not be called"))
        pages = mock.Mock(side_effect=AssertionError("network must not be called"))
        with mock.patch.object(preflight, "MAX_FILE_BYTES", 3):
            with self.assertRaises(preflight.PreflightError):
                preflight.compare_release_state(
                    str(self.local), "owner", "repo", "x", "candidate",
                    "https://owner.github.io/repo/x", api_fetcher=api, pages_fetcher=pages,
                )
        api.assert_not_called(); pages.assert_not_called()

    def test_remote_artifact_size_limit_is_enforced(self):
        def oversized(*args):
            return b"four", git_blob_sha(b"four")
        with mock.patch.object(preflight, "MAX_FILE_BYTES", 3):
            with self.assertRaises(preflight.PreflightError):
                preflight.compare_release_state(
                    str(self.local), "owner", "repo", "x", "candidate",
                    "https://owner.github.io/repo/x", api_fetcher=oversized, pages_fetcher=self.pages,
                )

    def test_cli_emits_machine_readable_json_and_mismatch_exit(self):
        args=["--local",str(self.local),"--owner","owner","--repo","repo","--path","x",
              "--target-ref","candidate","--pages-url","https://owner.github.io/repo/x"]
        def pages_with_metadata(owner, repo, url, opener, *, response_metadata):
            response_metadata.update({"age": "105", "x_cache": "HIT"})
            return self.pages(owner, repo, url, opener)
        with mock.patch.object(preflight, "fetch_remote_file", side_effect=self.api), \
             mock.patch.object(preflight, "fetch_published_page", side_effect=pages_with_metadata), \
             mock.patch("sys.stdout") as out:
            status=preflight.main(args)
        self.assertEqual(status, 1)
        rendered="".join(call.args[0] for call in out.write.call_args_list)
        payload=json.loads(rendered)
        self.assertEqual(payload["status"], "PAGE_BYTES_MATCH_BASELINE_ONLY")
        self.assertEqual(payload["published"]["cache_headers"], {"age": "105", "x_cache": "HIT"})
        self.assertIn("cache headers are diagnostic only", payload["verification_scope"])

    def test_cli_returns_zero_on_full_match(self):
        self.page=self.candidate
        args=["--local",str(self.local),"--owner","owner","--repo","repo","--path","x",
              "--target-ref","candidate","--pages-url","https://owner.github.io/repo/x"]
        def pages_with_metadata(owner, repo, url, opener, *, response_metadata):
            response_metadata.update({"x_cache": "MISS"})
            return self.pages(owner, repo, url, opener)
        with mock.patch.object(preflight, "fetch_remote_file", side_effect=self.api), \
             mock.patch.object(preflight, "fetch_published_page", side_effect=pages_with_metadata):
            self.assertEqual(preflight.main(args), 0)

    def test_equal_target_and_baseline_is_reported_as_content_ambiguous(self):
        self.baseline = self.candidate
        self.page = self.candidate
        result = self.run_check()
        self.assertEqual(result["status"], "PAGE_BYTES_MATCH_TARGET_AND_BASELINE")
        self.assertTrue(result["target_matches_baseline"])
        self.assertTrue(result["all_bytes_match_target"])
        self.assertIn("no deployment-ref provenance", result["verification_scope"])

    def test_malformed_fetcher_return_fails_closed(self):
        for bad_result in (None, (), (b"x",), (b"x", "sha", "extra")):
            with self.subTest(bad_result=bad_result):
                with self.assertRaises(preflight.PreflightError):
                    preflight.compare_release_state(
                        str(self.local), "owner", "repo", "x", "candidate",
                        "https://owner.github.io/repo/x",
                        api_fetcher=lambda *args, result=bad_result: result,
                        pages_fetcher=self.pages,
                    )

    def test_falsey_callable_fetchers_are_still_used(self):
        calls=[]
        class FalseyFetcher:
            def __init__(self, fn): self.fn=fn
            def __bool__(self): return False
            def __call__(self, *args): calls.append(args); return self.fn(*args)
        api=FalseyFetcher(self.api); pages=FalseyFetcher(self.pages)
        result=preflight.compare_release_state(
            str(self.local), "owner", "repo", "x", "candidate",
            "https://owner.github.io/repo/x", api_fetcher=api, pages_fetcher=pages,
        )
        self.assertFalse(result["all_bytes_match_target"])
        self.assertEqual(len(calls), 3)

    def test_fetch_arguments_and_order_are_exact(self):
        seen=[]
        def api(*args): seen.append(("api",args)); return self.api(*args)
        def pages(*args): seen.append(("pages",args)); return self.pages(*args)
        self.run_check_with(api,pages)
        self.assertEqual(seen,[
            ("api",("owner","repo","candidate","dir/index.html",None)),
            ("api",("owner","repo","main","dir/index.html",None)),
            ("pages",("owner","repo","https://owner.github.io/repo/dir/",None)),
        ])

    def run_check_with(self, api, pages):
        return preflight.compare_release_state(
            str(self.local), "owner", "repo", "dir/index.html", "candidate",
            "https://owner.github.io/repo/dir/", "main", api, pages,
        )

    def test_cli_maps_fetcher_type_errors_to_exit_2(self):
        import contextlib, io
        args=["--local",str(self.local),"--owner","owner","--repo","repo","--path","x",
              "--target-ref","candidate","--pages-url","https://owner.github.io/repo/x"]
        stderr=io.StringIO()
        with mock.patch.object(preflight,"fetch_remote_file",side_effect=TypeError("bad result")), \
             contextlib.redirect_stderr(stderr):
            self.assertEqual(preflight.main(args),2)
        self.assertIn("ERROR:",stderr.getvalue())
        self.assertNotIn("Traceback",stderr.getvalue())

    def test_exact_size_limit_is_accepted(self):
        payload=b"123"
        self.local.write_bytes(payload)
        def both(*args): return payload,git_blob_sha(payload)
        with mock.patch.object(preflight,"MAX_FILE_BYTES",3):
            result=preflight.compare_release_state(
                str(self.local),"owner","repo","x","candidate",
                "https://owner.github.io/repo/x",api_fetcher=both,pages_fetcher=both)
        self.assertTrue(result["all_bytes_match_target"])

    def test_non_regular_local_path_fails_before_network(self):
        import os
        if not hasattr(os, "mkfifo"):
            self.skipTest("FIFO creation is unavailable on this platform")
        fifo=self.local.with_name("not-a-file.fifo")
        os.mkfifo(fifo)
        calls=[]
        try:
            with self.assertRaises(preflight.PreflightError):
                preflight.compare_release_state(
                    str(fifo), "owner", "repo", "x", "candidate",
                    "https://owner.github.io/repo/x",
                    api_fetcher=lambda *args: calls.append(args),
                    pages_fetcher=lambda *args: calls.append(args),
                )
        finally:
            fifo.unlink(missing_ok=True)
        self.assertEqual(calls, [])


if __name__ == "__main__":
    unittest.main()
