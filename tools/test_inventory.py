"""Unit tests for the offline repository inventory."""
import os
import pathlib
import tempfile
import unittest
from unittest.mock import patch

import tools.inventory as inventory_module
from tools.inventory import MAX_SETUP_PY_BYTES, inventory, is_dependency_lockfile, is_notice_file

HAS_SAFE_DIR_FD_OPEN = (
    os.open in getattr(os, 'supports_dir_fd', ())
    and hasattr(os, 'O_DIRECTORY') and hasattr(os, 'O_NOFOLLOW')
)


class InventoryTests(unittest.TestCase):
    def test_classifies_manifests_licenses_and_root_license_without_network(self):
        tracked = [
            'LICENSE',
            'README.md',
            'requirements-dev.txt',
            'SoftwareSuites/aurora/LICENSE',
            'SoftwareSuites/helix-pro/package.json',
            'SoftwareSuites/forge/LICENSE-APACHE',
            'SoftwareSuites/forge/NOTICE.txt',
            'SoftwareSuites/OMEGA_AGI_FORGE/THIRD_PARTY_NOTICES.md',
            'SoftwareSuites/forge/Cargo.toml',
            'SoftwareSuites/forge/Cargo.lock',
            'SoftwareSuites/aurora/go.sum',
            'SoftwareSuites/helix-pro/package-lock.json',
        ]
        with patch('tools.inventory.subprocess.check_output', return_value=('\0'.join(tracked) + '\0').encode()) as run_git:
            result = inventory(pathlib.Path('/fixture/repo'))

        run_git.assert_called_once_with(['git', '-C', '/fixture/repo', 'ls-files', '-z'])
        self.assertEqual(result['tracked_file_count'], len(tracked))
        self.assertEqual(result['dependency_manifests'], [
            'requirements-dev.txt',
            'SoftwareSuites/helix-pro/package.json',
            'SoftwareSuites/forge/Cargo.toml',
            'SoftwareSuites/forge/Cargo.lock',
            'SoftwareSuites/aurora/go.sum',
            'SoftwareSuites/helix-pro/package-lock.json',
        ])
        self.assertEqual(result['dependency_lockfiles'], [
            'SoftwareSuites/forge/Cargo.lock',
            'SoftwareSuites/aurora/go.sum',
            'SoftwareSuites/helix-pro/package-lock.json',
        ])
        self.assertEqual(result['license_files'], [
            'LICENSE',
            'SoftwareSuites/aurora/LICENSE',
            'SoftwareSuites/forge/LICENSE-APACHE',
        ])
        self.assertEqual(result['notice_files'], [
            'SoftwareSuites/forge/NOTICE.txt',
            'SoftwareSuites/OMEGA_AGI_FORGE/THIRD_PARTY_NOTICES.md',
        ])
        self.assertTrue(result['root_license_present'])

    def test_notice_names_cover_third_party_variants_without_broad_notes_match(self):
        for name in (
            'THIRD_PARTY_NOTICES.md',
            'THIRD_PARTY_NOTICE.md',
            'third-party-notice.txt',
            'THIRDPARTY-NOTICES.rst',
            'NOTICE-SECURITY.md',
            'NOTICE.rst',
            'NOTICE.txt',
        ):
            with self.subTest(name=name):
                self.assertTrue(is_notice_file(name))

        for name in (
            'THIRD_PARTY_NOTES.md',
            'THIRD_PARTY_NOTICEBOARD.md',
            'thirdparty-noticeboard.md',
            'noticeboard.md',
            'announcement.md',
        ):
            with self.subTest(name=name):
                self.assertFalse(is_notice_file(name))

    def test_lockfile_detection_uses_bounded_common_names(self):
        for name in (
            'Cargo.lock', 'package-lock.json', 'pnpm-lock.yaml', 'BUN.LOCKB',
            'go.sum', 'deno.lock', 'requirements.lock', 'flake.lock',
        ):
            with self.subTest(name=name):
                self.assertTrue(is_dependency_lockfile(name))

        for name in ('Cargo.lock.backup', 'lock-files.md', 'package.json'):
            with self.subTest(name=name):
                self.assertFalse(is_dependency_lockfile(name))

    def test_does_not_infer_root_license_from_nested_license(self):
        with patch('tools.inventory.subprocess.check_output', return_value=b'SoftwareSuites/example/LICENSE\0'):
            result = inventory('/fixture/repo')
        self.assertFalse(result['root_license_present'])
        self.assertEqual(result['license_files'], ['SoftwareSuites/example/LICENSE'])
        self.assertEqual(result['dependency_lockfiles'], [])

    def test_setup_py_is_a_manifest_only_when_it_calls_a_packaging_api(self):
        with tempfile.TemporaryDirectory() as directory:
            root = pathlib.Path(directory)
            script = root / 'setup.py'
            with patch('tools.inventory.subprocess.check_output', return_value=b'setup.py\0'):
                script.write_text('import http.server\n')
                self.assertEqual(inventory(root)['dependency_manifests'], [])
                script.write_text('from setuptools import setup\nsetup(name="sample", install_requires=[])\n')
                result = inventory(root)
                self.assertEqual(result['dependency_manifests'], ['setup.py'])
                self.assertEqual(result['setup_py_scan_skips'], [])

    def test_setup_py_scan_is_bounded_and_reports_oversized_file(self):
        with tempfile.TemporaryDirectory() as directory:
            root = pathlib.Path(directory)
            script = root / 'setup.py'
            valid_prefix = 'from setuptools import setup\nsetup(name="sample")\n#'
            script.write_text(valid_prefix + ('x' * (MAX_SETUP_PY_BYTES + 1 - len(valid_prefix))))
            read_sizes = []
            real_fdopen = os.fdopen

            class RecordingStream:
                def __init__(self, stream):
                    self.stream = stream

                def __enter__(self):
                    self.stream.__enter__()
                    return self

                def __exit__(self, *args):
                    return self.stream.__exit__(*args)

                def fileno(self):
                    return self.stream.fileno()

                def read(self, size=-1):
                    read_sizes.append(size)
                    return self.stream.read(size)

            def recording_fdopen(descriptor, mode):
                return RecordingStream(real_fdopen(descriptor, mode))

            with patch('tools.inventory.subprocess.check_output', return_value=b'setup.py\0'), \
                 patch.object(inventory_module.os, 'fdopen', side_effect=recording_fdopen):
                result = inventory(root)
            self.assertEqual(read_sizes, [MAX_SETUP_PY_BYTES + 1])
        self.assertEqual(result['dependency_manifests'], [])
        self.assertEqual(result['setup_py_scan_skips'], [
            {'path': 'setup.py', 'reason': 'size_limit_exceeded'},
        ])

    def test_setup_py_growth_after_open_is_bounded_and_reported(self):
        with tempfile.TemporaryDirectory() as directory:
            root = pathlib.Path(directory)
            script = root / 'setup.py'
            script.write_text('from setuptools import setup\nsetup(name=\"sample\")\n')
            real_fdopen = os.fdopen
            read_sizes = []

            class RecordingStream:
                def __init__(self, stream):
                    self.stream = stream

                def __enter__(self):
                    self.stream.__enter__()
                    return self

                def __exit__(self, *args):
                    return self.stream.__exit__(*args)

                def fileno(self):
                    return self.stream.fileno()

                def read(self, size=-1):
                    read_sizes.append(size)
                    return self.stream.read(size)

            def grow_then_fdopen(descriptor, mode):
                with script.open('ab') as changed:
                    changed.write(b'x' * (MAX_SETUP_PY_BYTES + 1))
                return RecordingStream(real_fdopen(descriptor, mode))

            with patch('tools.inventory.subprocess.check_output', return_value=b'setup.py\0'), \
                 patch.object(inventory_module.os, 'fdopen', side_effect=grow_then_fdopen):
                result = inventory(root)
            self.assertEqual(read_sizes, [MAX_SETUP_PY_BYTES + 1])
        self.assertEqual(result['dependency_manifests'], [])
        self.assertEqual(result['setup_py_scan_skips'], [
            {'path': 'setup.py', 'reason': 'size_limit_exceeded'},
        ])

    def test_setup_py_at_the_limit_is_still_scanned(self):
        with tempfile.TemporaryDirectory() as directory:
            root = pathlib.Path(directory)
            script = root / 'setup.py'
            prefix = 'from setuptools import setup\nsetup(name=\"sample\")\n#'
            script.write_text(prefix + ('x' * (MAX_SETUP_PY_BYTES - len(prefix))))
            self.assertEqual(script.stat().st_size, MAX_SETUP_PY_BYTES)
            with patch('tools.inventory.subprocess.check_output', return_value=b'setup.py\0'):
                result = inventory(root)
        self.assertEqual(result['dependency_manifests'], ['setup.py'])
        self.assertEqual(result['setup_py_scan_skips'], [])

    def test_setup_py_invalid_utf8_is_reported(self):
        with tempfile.TemporaryDirectory() as directory:
            root = pathlib.Path(directory)
            (root / 'setup.py').write_bytes(b'\xff')
            with patch('tools.inventory.subprocess.check_output', return_value=b'setup.py\0'):
                result = inventory(root)
        self.assertEqual(result['setup_py_scan_skips'], [
            {'path': 'setup.py', 'reason': 'invalid_utf8'},
        ])

    @unittest.skipUnless(hasattr(os, 'mkfifo') and hasattr(os, 'O_NONBLOCK'), 'requires POSIX FIFO support')
    def test_setup_py_fifo_is_reported_without_blocking(self):
        with tempfile.TemporaryDirectory() as directory:
            root = pathlib.Path(directory)
            os.mkfifo(root / 'setup.py')
            with patch('tools.inventory.subprocess.check_output', return_value=b'setup.py\0'):
                result = inventory(root)
        self.assertEqual(result['dependency_manifests'], [])
        self.assertEqual(result['setup_py_scan_skips'], [
            {'path': 'setup.py', 'reason': 'not_regular_file'},
        ])

    @unittest.skipUnless(HAS_SAFE_DIR_FD_OPEN, 'requires dir_fd and no-follow directory support')
    def test_setup_py_inside_symlinked_parent_is_not_followed(self):
        with tempfile.TemporaryDirectory() as directory, tempfile.TemporaryDirectory() as outside:
            root = pathlib.Path(directory)
            external = pathlib.Path(outside)
            (external / 'setup.py').write_text('from setuptools import setup\nsetup(name="outside")\n')
            (root / 'external').symlink_to(external, target_is_directory=True)
            with patch('tools.inventory.subprocess.check_output', return_value=b'external/setup.py\0'):
                result = inventory(root)
        self.assertEqual(result['dependency_manifests'], [])
        self.assertEqual(result['setup_py_scan_skips'], [
            {'path': 'external/setup.py', 'reason': 'unreadable'},
        ])

    @unittest.skipUnless(hasattr(os, 'O_NOFOLLOW'), 'requires O_NOFOLLOW support')
    def test_setup_py_symlink_is_not_followed(self):
        with tempfile.TemporaryDirectory() as directory:
            root = pathlib.Path(directory)
            (root / 'real_setup.py').write_text('from setuptools import setup\nsetup(name="sample")\n')
            (root / 'setup.py').symlink_to('real_setup.py')
            with patch('tools.inventory.subprocess.check_output', return_value=b'setup.py\0'):
                result = inventory(root)
        self.assertEqual(result['dependency_manifests'], [])
        self.assertEqual(result['setup_py_scan_skips'], [
            {'path': 'setup.py', 'reason': 'unreadable'},
        ])


if __name__ == '__main__':
    unittest.main()
