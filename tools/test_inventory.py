"""Unit tests for the offline repository inventory."""
import pathlib
import tempfile
import unittest
from unittest.mock import patch

from tools.inventory import inventory, is_notice_file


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
        ]
        with patch('tools.inventory.subprocess.check_output', return_value=('\0'.join(tracked) + '\0').encode()) as run_git:
            result = inventory(pathlib.Path('/fixture/repo'))

        run_git.assert_called_once_with(['git', '-C', '/fixture/repo', 'ls-files', '-z'])
        self.assertEqual(result['tracked_file_count'], len(tracked))
        self.assertEqual(result['dependency_manifests'], [
            'requirements-dev.txt',
            'SoftwareSuites/helix-pro/package.json',
            'SoftwareSuites/forge/Cargo.toml',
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

    def test_does_not_infer_root_license_from_nested_license(self):
        with patch('tools.inventory.subprocess.check_output', return_value=b'SoftwareSuites/example/LICENSE\0'):
            result = inventory('/fixture/repo')
        self.assertFalse(result['root_license_present'])
        self.assertEqual(result['license_files'], ['SoftwareSuites/example/LICENSE'])

    def test_setup_py_is_a_manifest_only_when_it_calls_a_packaging_api(self):
        with tempfile.TemporaryDirectory() as directory:
            root = pathlib.Path(directory)
            script = root / 'setup.py'
            with patch('tools.inventory.subprocess.check_output', return_value=b'setup.py\0'):
                script.write_text('import http.server\n')
                self.assertEqual(inventory(root)['dependency_manifests'], [])
                script.write_text('from setuptools import setup\nsetup(name="sample", install_requires=[])\n')
                self.assertEqual(inventory(root)['dependency_manifests'], ['setup.py'])


if __name__ == '__main__':
    unittest.main()
