"""Tests for safe setup.py inventory path handling."""
import os
import pathlib
import tempfile
import unittest
from unittest.mock import patch

import tools.inventory as inventory_module
from tools.inventory import inventory

HAS_SAFE_DIR_FD_OPEN = (
    os.open in getattr(os, 'supports_dir_fd', ())
    and hasattr(os, 'O_DIRECTORY') and hasattr(os, 'O_NOFOLLOW')
)

class InventorySetupSafetyTests(unittest.TestCase):
    def test_setup_py_syntax_error_is_reported(self):
        with tempfile.TemporaryDirectory() as directory:
            root = pathlib.Path(directory)
            (root / 'setup.py').write_text('from setuptools import setup\nsetup(name=\"sample\"\n')
            with patch('tools.inventory.subprocess.check_output', return_value=b'setup.py\0'):
                result = inventory(root)
        self.assertEqual(result['dependency_manifests'], [])
        self.assertEqual(result['setup_py_scan_skips'], [
            {'path': 'setup.py', 'reason': 'syntax_error'},
        ])

    def test_setup_py_open_failure_is_reported(self):
        with tempfile.TemporaryDirectory() as directory:
            root = pathlib.Path(directory)
            (root / 'setup.py').write_text('from setuptools import setup\nsetup(name=\"sample\")\n')
            with patch('tools.inventory.subprocess.check_output', return_value=b'setup.py\0'), \
                 patch.object(inventory_module.os, 'open', side_effect=PermissionError('denied')):
                result = inventory(root)
        self.assertEqual(result['dependency_manifests'], [])
        self.assertEqual(result['setup_py_scan_skips'], [
            {'path': 'setup.py', 'reason': 'unreadable'},
        ])

    def test_setup_py_unsafe_paths_are_reported_without_opening(self):
        unsafe_paths = ['../outside/setup.py', 'C:/outside/setup.py', '//server/share/setup.py']
        for unsafe_path in unsafe_paths:
            with self.subTest(path=unsafe_path), tempfile.TemporaryDirectory() as directory:
                root = pathlib.Path(directory)
                with patch('tools.inventory.subprocess.check_output', return_value=unsafe_path.encode() + b'\0'), \
                     patch.object(inventory_module.os, 'open', side_effect=AssertionError('must reject path first')):
                    result = inventory(root)
            self.assertEqual(result['dependency_manifests'], [])
            self.assertEqual(result['setup_py_scan_skips'], [
                {'path': unsafe_path, 'reason': 'unreadable'},
            ])

    def test_open_tracked_file_rejects_windows_separators(self):
        with tempfile.TemporaryDirectory() as directory:
            unsafe_paths = ['..\\outside\\setup.py', 'C:\\outside\\setup.py', '\\\\server\\share\\setup.py']
            for unsafe_path in unsafe_paths:
                with self.subTest(path=unsafe_path), patch.object(
                    inventory_module.os, 'open', side_effect=AssertionError('must reject path first')
                ):
                    with self.assertRaises(OSError):
                        inventory_module.open_tracked_file(directory, unsafe_path, os.O_RDONLY)

    def test_setup_py_invalid_utf8_is_reported(self):
        with tempfile.TemporaryDirectory() as directory:
            root = pathlib.Path(directory)
            (root / 'setup.py').write_bytes(b'\xff')
            with patch('tools.inventory.subprocess.check_output', return_value=b'setup.py\0'):
                result = inventory(root)
        self.assertEqual(result['setup_py_scan_skips'], [
            {'path': 'setup.py', 'reason': 'invalid_utf8'},
        ])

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

    @unittest.skipUnless(hasattr(os, 'symlink'), 'requires symlink support')
    def test_setup_py_lstat_fallback_rejects_symlinked_paths(self):
        with tempfile.TemporaryDirectory() as directory, tempfile.TemporaryDirectory() as outside:
            root = pathlib.Path(directory)
            external = pathlib.Path(outside)
            (root / 'candidate').mkdir()
            (root / 'candidate' / 'setup.py').write_text(
                'from setuptools import setup\nsetup(name="safe")\n'
            )
            (root / 'alias').symlink_to(external, target_is_directory=True)
            (external / 'setup.py').write_text(
                'from setuptools import setup\nsetup(name="outside")\n'
            )
            (root / 'linked').mkdir()
            (root / 'linked' / 'setup.py').symlink_to(external / 'setup.py')
            tracked = b'candidate/setup.py\0alias/setup.py\0linked/setup.py\0'
            with patch('tools.inventory.subprocess.check_output', return_value=tracked), patch.object(inventory_module.os, 'supports_dir_fd', set()):
                result = inventory(root)
        self.assertEqual(result['dependency_manifests'], ['candidate/setup.py'])
        self.assertEqual(result['setup_py_scan_skips'], [
            {'path': 'alias/setup.py', 'reason': 'unreadable'},
            {'path': 'linked/setup.py', 'reason': 'unreadable'},
        ])
