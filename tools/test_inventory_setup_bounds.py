"""Tests for bounded setup.py inventory reads."""
import os
import pathlib
import tempfile
import unittest
from unittest.mock import patch

import tools.inventory as inventory_module
from tools.inventory import MAX_SETUP_PY_BYTES, inventory

class InventorySetupBoundsTests(unittest.TestCase):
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
