"""Unit tests for the offline repository inventory."""
import pathlib
import tempfile
import unittest
from unittest.mock import patch

from tools.inventory import inventory, is_dependency_lockfile, is_notice_file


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
                self.assertEqual(inventory(root)['dependency_manifests'], ['setup.py'])

    def test_cargo_license_metadata_reads_only_package_sections_and_tracked_files(self):
        with tempfile.TemporaryDirectory() as directory:
            root = pathlib.Path(directory)
            workspace = root / 'workspace'
            crate = workspace / 'crate'
            crate.mkdir(parents=True)
            (workspace / 'Cargo.toml').write_text(
                '[workspace.package]\nlicense = "MIT OR Apache-2.0" # expression\n'
                'license-file = "WORKSPACE_LICENSE.txt"\n'
                '[workspace.dependencies]\nlicense = "ignored"\n', encoding='utf-8'
            )
            workspace_license = workspace / 'WORKSPACE_LICENSE.txt'
            workspace_license.write_text('Existing but not tracked.\n', encoding='utf-8')
            (crate / 'Cargo.toml').write_text(
                '[package]\nlicense = \'MIT\'\nlicense-file = "licenses/LICENSE-MIT.txt"\n'
                '[dependencies.example]\nlicense = "ignored"\nlicense.workspace = true\n', encoding='utf-8'
            )
            license_file = crate / 'licenses' / 'LICENSE-MIT.txt'
            license_file.parent.mkdir()
            license_file.write_text('Fixture only; not legal text.\n', encoding='utf-8')
            tracked = [
                'workspace/Cargo.toml',
                'workspace/crate/Cargo.toml',
                'workspace/crate/licenses/LICENSE-MIT.txt',
            ]
            with patch('tools.inventory.subprocess.check_output', return_value=('\0'.join(tracked) + '\0').encode()):
                result = inventory(root)

        self.assertEqual(result['cargo_license_metadata'], [
            {
                'manifest': 'workspace/Cargo.toml', 'section': 'workspace.package',
                'license': 'MIT OR Apache-2.0', 'license_file': 'WORKSPACE_LICENSE.txt',
                'license_file_path': 'workspace/WORKSPACE_LICENSE.txt', 'license_file_tracked': False,
            },
            {
                'manifest': 'workspace/crate/Cargo.toml', 'section': 'package',
                'license': 'MIT', 'license_file': 'licenses/LICENSE-MIT.txt',
                'license_file_path': 'workspace/crate/licenses/LICENSE-MIT.txt',
                'license_file_tracked': True,
            },
        ])

    def test_cargo_license_file_refuses_paths_outside_repository_and_skips_inheritance(self):
        with tempfile.TemporaryDirectory() as directory:
            root = pathlib.Path(directory)
            crate = root / 'crate'
            crate.mkdir()
            (crate / 'Cargo.toml').write_text(
                '[package]\nlicense.workspace = true\nlicense-file = "../../outside/LICENSE.txt"\n'
                '[[bin]]\nname = "example"\nlicense = "should-not-inherit"\n', encoding='utf-8'
            )
            with patch('tools.inventory.subprocess.check_output', return_value=b'crate/Cargo.toml\0'):
                result = inventory(root)

        self.assertEqual(result['cargo_license_metadata'], [{
            'manifest': 'crate/Cargo.toml', 'section': 'package',
            'workspace_inheritance': ['license'],
            'license_file': '../../outside/LICENSE.txt',
            'license_file_path': None, 'license_file_tracked': False,
        }])

    def test_cargo_manifest_symlink_outside_root_is_not_read(self):
        with tempfile.TemporaryDirectory() as directory:
            base = pathlib.Path(directory)
            root = base / 'repo'
            manifest_dir = root / 'crate'
            manifest_dir.mkdir(parents=True)
            outside_manifest = base / 'outside-Cargo.toml'
            outside_manifest.write_text('[package]\nlicense = "MIT"\n', encoding='utf-8')
            linked_manifest = manifest_dir / 'Cargo.toml'
            try:
                linked_manifest.symlink_to(outside_manifest)
            except OSError as error:
                self.skipTest(f'symlinks unavailable: {error}')

            with patch('tools.inventory.subprocess.check_output', return_value=b'crate/Cargo.toml\0'):
                result = inventory(root)

        self.assertEqual(result['cargo_license_metadata'], [])


if __name__ == '__main__':
    unittest.main()
