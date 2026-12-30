import contextlib
import io
import json
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest import mock
from npm_license_reference_audit import (MAX_MANIFEST_BYTES, OversizedManifestError,
    UnsafePathError, _read_tracked_manifest, audit_repository, main,
    scan_package_json_license_references)
class NpmLicenseReferenceAuditTests(unittest.TestCase):
    def run_scan(self, paths, documents):
        reads = []
        def read(path):
            reads.append(path)
            value = documents[path]
            if isinstance(value, Exception):
                raise value
            return value
        return scan_package_json_license_references(paths, read), reads
    def test_resolves_both_observed_workspace_license_references(self):
        helix = 'SoftwareSuites/helix-pro/package.json'
        voltaic = 'SoftwareSuites/voltaic/package.json'
        records, _ = self.run_scan([helix, 'SoftwareSuites/helix-pro/LICENSE', voltaic,
                                    'SoftwareSuites/voltaic/LICENSE'],
            {helix: json.dumps({'license': 'SEE LICENSE IN LICENSE'}),
             voltaic: json.dumps({'license': 'SEE LICENSE IN LICENSE'})})
        self.assertEqual([item['status'] for item in records], ['tracked_reference', 'tracked_reference'])
        self.assertEqual([item['license_file_path'] for item in records],
            ['SoftwareSuites/helix-pro/LICENSE', 'SoftwareSuites/voltaic/LICENSE'])
    def test_parent_reference_is_allowed_only_when_it_stays_inside_repo(self):
        manifest = 'SoftwareSuites/demo/package.json'
        records, _ = self.run_scan([manifest, 'LICENSE'],
            {manifest: json.dumps({'license': 'SEE LICENSE IN ../../LICENSE'})})
        self.assertEqual(records[0]['status'], 'tracked_reference')
        self.assertEqual(records[0]['license_file_path'], 'LICENSE')
    def test_untracked_target_is_not_treated_as_present(self):
        manifest = 'apps/demo/package.json'
        records, _ = self.run_scan([manifest],
            {manifest: json.dumps({'license': 'SEE LICENSE IN LICENSE'})})
        self.assertEqual(records[0]['status'], 'untracked_reference')
        self.assertFalse(records[0]['license_file_tracked'])
    def test_outside_repository_reference_is_rejected(self):
        manifest = 'apps/demo/package.json'
        records, _ = self.run_scan([manifest],
            {manifest: json.dumps({'license': 'SEE LICENSE IN ../../../LICENSE'})})
        self.assertEqual(records[0]['status'], 'unsafe_license_reference')
        self.assertNotIn('license_file_path', records[0])
    def test_windows_and_absolute_references_are_rejected(self):
        for ref in (r'C:\license.txt', '/etc/license'):
            with self.subTest(ref=ref):
                manifest = 'apps/demo/package.json'
                records, _ = self.run_scan([manifest],
                    {manifest: json.dumps({'license': 'SEE LICENSE IN ' + ref})})
                self.assertEqual(records[0]['status'], 'unsafe_license_reference')
    def test_spdx_text_is_not_interpreted_or_validated(self):
        manifest = 'apps/demo/package.json'
        records, _ = self.run_scan([manifest],
            {manifest: json.dumps({'license': 'MIT OR Apache-2.0'})})
        self.assertEqual(records[0]['status'], 'non_path_license_declaration')
        self.assertEqual(records[0]['license_value'], 'MIT OR Apache-2.0')
    def test_missing_and_legacy_fields_are_distinguished(self):
        missing, legacy = 'apps/missing/package.json', 'apps/legacy/package.json'
        records, _ = self.run_scan([missing, legacy],
            {missing: '{}', legacy: json.dumps({'licenses': [{'type': 'MIT'}]})})
        self.assertEqual([item['status'] for item in records],
                         ['legacy_licenses_only', 'missing_license_field'])
        self.assertEqual(records[0]['legacy_licenses'], [{'type': 'MIT'}])
    def test_invalid_json_and_non_object_json_are_reported(self):
        malformed, scalar = 'apps/bad/package.json', 'apps/scalar/package.json'
        records, _ = self.run_scan([malformed, scalar], {malformed: '{', scalar: '[]'})
        self.assertEqual([item['status'] for item in records],
                         ['invalid_json', 'invalid_manifest_shape'])
    def test_duplicate_json_keys_are_rejected(self):
        manifest = 'apps/duplicate/package.json'
        raw = '{"license":"SEE LICENSE IN LICENSE","license":"MIT"}'
        records, _ = self.run_scan([manifest], {manifest: raw})
        self.assertEqual(records[0]['status'], 'duplicate_json_key')
    def test_non_string_license_shape_is_not_coerced(self):
        manifest = 'apps/object/package.json'
        records, _ = self.run_scan([manifest],
            {manifest: json.dumps({'license': {'type': 'MIT'}})})
        self.assertEqual(records[0]['status'], 'unsupported_license_field')
        self.assertEqual(records[0]['license_value_type'], 'dict')
    def test_empty_license_field_is_distinguished(self):
        manifest = 'apps/empty/package.json'
        records, _ = self.run_scan([manifest], {manifest: json.dumps({'license': '  '})})
        self.assertEqual(records[0]['status'], 'empty_license_field')
    def test_input_size_is_bounded(self):
        manifest = 'apps/large/package.json'
        records, _ = self.run_scan([manifest],
            {manifest: ' ' * (MAX_MANIFEST_BYTES + 1)})
        self.assertEqual(records[0]['status'], 'oversized_manifest')
    def test_unsafe_manifest_path_is_not_read(self):
        manifest = '../outside/package.json'
        records, reads = self.run_scan([manifest], {})
        self.assertEqual(records[0]['status'], 'unsafe_manifest_path')
        self.assertEqual(reads, [])
    def test_reader_errors_are_reported(self):
        manifest = 'apps/missing/package.json'
        records, _ = self.run_scan([manifest], {manifest: OSError('not found')})
        self.assertEqual(records[0]['status'], 'unreadable_manifest')
    def test_one_shot_iterable_is_supported_and_duplicates_deduplicated(self):
        manifest = 'apps/demo/package.json'
        records, reads = self.run_scan(iter([manifest, manifest]),
            {manifest: json.dumps({'license': 'MIT'})})
        self.assertEqual(len(records), 1)
        self.assertEqual(reads, [manifest])
    def test_reader_accepts_contained_regular_file(self):
        root = Path('/virtual/repo')
        content = '{"license":"SEE LICENSE IN LICENSE"}'
        with mock.patch.object(Path, 'is_symlink', new=lambda self: False), \
             mock.patch.object(Path, 'resolve', new=lambda self, strict=False: self), \
             mock.patch.object(Path, 'is_file', new=lambda self: True), \
             mock.patch.object(Path, 'stat', new=lambda self: SimpleNamespace(st_size=len(content))), \
             mock.patch.object(Path, 'open', return_value=io.BytesIO(content.encode('utf-8'))):
            self.assertEqual(_read_tracked_manifest(root, 'apps/demo/package.json'), content)
    def test_reader_rejects_symlink_component(self):
        root = Path('/virtual/repo')
        with mock.patch.object(Path, 'is_symlink', new=lambda self: str(self) == '/virtual/repo/apps'):
            with self.assertRaises(UnsafePathError):
                _read_tracked_manifest(root, 'apps/demo/package.json')
    def test_reader_rejects_resolved_path_outside_root(self):
        root = Path('/virtual/repo')
        with mock.patch.object(Path, 'is_symlink', new=lambda self: False), \
             mock.patch.object(Path, 'resolve', new=lambda self, strict=False: Path('/outside/package.json')):
            with self.assertRaises(UnsafePathError):
                _read_tracked_manifest(root, 'apps/demo/package.json')
    def test_reader_checks_size_before_read(self):
        root = Path('/virtual/repo')
        with mock.patch.object(Path, 'is_symlink', new=lambda self: False), \
             mock.patch.object(Path, 'resolve', new=lambda self, strict=False: self), \
             mock.patch.object(Path, 'is_file', new=lambda self: True), \
             mock.patch.object(Path, 'stat', new=lambda self: SimpleNamespace(st_size=MAX_MANIFEST_BYTES + 1)), \
             mock.patch.object(Path, 'open') as open_file:
            with self.assertRaises(OversizedManifestError):
                _read_tracked_manifest(root, 'apps/demo/package.json')
            open_file.assert_not_called()
    def test_reader_caps_actual_read_if_file_grows_after_stat(self):
        root = Path('/virtual/repo')
        source = mock.MagicMock()
        source.__enter__.return_value = source
        payload = b'x' * (MAX_MANIFEST_BYTES + 1024)
        source.read.side_effect = lambda limit: payload[:limit]
        source.__exit__.return_value = False
        with mock.patch.object(Path, 'is_symlink', new=lambda self: False), \
             mock.patch.object(Path, 'resolve', new=lambda self, strict=False: self), \
             mock.patch.object(Path, 'is_file', new=lambda self: True), \
             mock.patch.object(Path, 'stat', new=lambda self: SimpleNamespace(st_size=0)), \
             mock.patch.object(Path, 'open', return_value=source) as open_file:
            with self.assertRaises(OversizedManifestError):
                _read_tracked_manifest(root, 'apps/demo/package.json')
        open_file.assert_called_once_with('rb')
        source.read.assert_called_once_with(MAX_MANIFEST_BYTES + 1)
    def test_reader_rejects_real_file_growth_after_stat(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            manifest = root / 'apps/demo/package.json'
            manifest.parent.mkdir(parents=True)
            manifest.write_bytes(b'{"license":"MIT"}')
            original_open = Path.open
            def grow_on_open(self, mode='r', *args, **kwargs):
                handle = original_open(self, mode, *args, **kwargs)
                if self == manifest and mode == 'rb':
                    with original_open(self, 'ab') as append_handle:
                        append_handle.write(b' ' * (MAX_MANIFEST_BYTES + 1))
                return handle
            with mock.patch.object(Path, 'open', new=grow_on_open):
                with self.assertRaises(OversizedManifestError):
                    _read_tracked_manifest(root, 'apps/demo/package.json')
            self.assertGreater(manifest.stat().st_size, MAX_MANIFEST_BYTES)
    def test_audit_reads_only_git_index_manifest_paths(self):
        root = Path('/virtual/repo')
        raw = b'apps/demo/package.json\x00apps/demo/LICENSE\x00'
        with mock.patch.object(Path, 'resolve', new=lambda self, strict=False: self), \
             mock.patch('npm_license_reference_audit.subprocess.check_output', return_value=raw) as ls_files, \
             mock.patch('npm_license_reference_audit._read_tracked_manifest',
                        side_effect=lambda root, path: '{"license":"SEE LICENSE IN LICENSE"}'):
            records = audit_repository(root)
        self.assertEqual(ls_files.call_args.args[0], ['git', '-C', '/virtual/repo', 'ls-files', '-z'])
        self.assertEqual(records[0]['status'], 'tracked_reference')
    def test_cli_escapes_every_unpaired_surrogate_in_json_output(self):
        expected = [{'manifest': 'apps/demo/package.json',
                     'status': 'non_path_license_declaration',
                     'license_value': chr(codepoint)}
                    for codepoint in range(0xD800, 0xE000)]
        expected.append({'manifest': 'apps/unicode/package.json',
                         'status': 'non_path_license_declaration',
                         'license_value': 'café — 東京 — 🚀'})
        output = io.StringIO()
        with mock.patch('npm_license_reference_audit.audit_repository', return_value=expected), \
             contextlib.redirect_stdout(output):
            code = main(['--root', '/virtual/repo'])
        self.assertEqual(code, 0)
        rendered = output.getvalue()
        self.assertTrue(rendered.isascii())
        rendered.encode('utf-8')
        self.assertEqual(json.loads(rendered), {'npm_license_references': expected})

    def test_cli_emits_json_and_success_code(self):
        expected = [{'manifest': 'apps/demo/package.json', 'status': 'missing_license_field'}]
        output = io.StringIO()
        with mock.patch('npm_license_reference_audit.audit_repository', return_value=expected), \
             contextlib.redirect_stdout(output):
            code = main(['--root', '/virtual/repo'])
        self.assertEqual(code, 0)
        self.assertEqual(json.loads(output.getvalue()), {'npm_license_references': expected})
if __name__ == '__main__':
    unittest.main()
