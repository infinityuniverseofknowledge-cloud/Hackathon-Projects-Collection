#!/usr/bin/env python3
"""Inventory tracked paths, dependency manifests and license notices; no network or dependencies."""
import ast
import collections
import json
import os
import pathlib
import stat
import subprocess

MAX_SETUP_PY_BYTES = 1_048_576

ROOT = pathlib.Path(__file__).resolve().parent.parent
MANIFEST_NAMES = {
    'package.json', 'npm-shrinkwrap.json', 'package-lock.json', 'pnpm-lock.yaml',
    'yarn.lock', 'bun.lock', 'bun.lockb',
    'requirements.txt', 'requirements.lock', 'pyproject.toml', 'pipfile',
    'pipfile.lock', 'poetry.lock', 'pdm.lock', 'uv.lock',
    'setup.cfg', 'cargo.toml', 'cargo.lock', 'go.mod', 'go.sum',
    'pom.xml', 'build.gradle', 'build.gradle.kts', 'gradle.lockfile',
    'composer.json', 'composer.lock', 'gemfile', 'gemfile.lock', 'mix.exs',
    'mix.lock', 'deno.json', 'deno.jsonc', 'deno.lock', 'flake.lock',
}
LOCKFILE_NAMES = {
    'bun.lock', 'bun.lockb', 'cargo.lock', 'composer.lock', 'deno.lock',
    'flake.lock', 'gemfile.lock', 'go.sum', 'gradle.lockfile', 'mix.lock',
    'npm-shrinkwrap.json', 'package-lock.json', 'pdm.lock', 'pipfile.lock',
    'pnpm-lock.yaml', 'poetry.lock', 'requirements.lock', 'uv.lock', 'yarn.lock',
}
LICENSE_NAMES = {
    'license', 'license.md', 'license.txt', 'licence', 'licence.md', 'licence.txt',
    'copying', 'copying.md', 'copying.txt',
}
NOTICE_NAMES = {
    'notice',
    'third-party-notice', 'third-party-notices',
    'thirdparty-notice', 'thirdparty-notices',
}


def is_dependency_manifest(name):
    lowered = name.lower()
    return lowered in MANIFEST_NAMES or (lowered.startswith('requirements-') and lowered.endswith('.txt'))


def is_dependency_lockfile(name):
    """Recognize a bounded set of common dependency lock/checksum filenames."""
    return name.lower() in LOCKFILE_NAMES


class NonRegularFileError(OSError):
    pass


def open_tracked_file(root, relative_path, flags):
    """Open a tracked relative path while refusing symlinked path components where supported."""
    relative = pathlib.PurePosixPath(relative_path)
    windows_relative = pathlib.PureWindowsPath(relative_path)
    if (relative.is_absolute() or windows_relative.is_absolute() or windows_relative.drive
            or '\\' in relative_path or not relative.parts or '..' in relative.parts):
        raise OSError('path is not a safe repository-relative path')

    directory_flags = os.O_RDONLY | getattr(os, 'O_CLOEXEC', 0)
    directory_flags |= getattr(os, 'O_DIRECTORY', 0) | getattr(os, 'O_NOFOLLOW', 0)
    if (os.open in getattr(os, 'supports_dir_fd', ())
            and hasattr(os, 'O_DIRECTORY') and hasattr(os, 'O_NOFOLLOW')):
        directory_fd = os.open(str(root), directory_flags)
        try:
            for component in relative.parts[:-1]:
                next_fd = None
                try:
                    next_fd = os.open(component, directory_flags, dir_fd=directory_fd)
                    if not stat.S_ISDIR(os.fstat(next_fd).st_mode):
                        raise OSError('path component is not a directory')
                    previous_fd = directory_fd
                    directory_fd = next_fd
                    next_fd = None
                    os.close(previous_fd)
                finally:
                    if next_fd is not None:
                        os.close(next_fd)
            return os.open(relative.parts[-1], flags, dir_fd=directory_fd)
        finally:
            os.close(directory_fd)

    path = pathlib.Path(root)
    for component in relative.parts[:-1]:
        path = path / component
        info = path.lstat()
        if not stat.S_ISDIR(info.st_mode):
            raise OSError('path component is not a directory')
    final_path = path / relative.parts[-1]
    final_info = final_path.lstat()
    if stat.S_ISLNK(final_info.st_mode):
        raise OSError('final path is a symlink')
    if not stat.S_ISREG(final_info.st_mode):
        raise NonRegularFileError('path is not a regular file')
    return os.open(str(final_path), flags)


def inspect_python_setup_manifest(root, relative_path):
    """Classify setup.py without following symlinks or reading unbounded content."""
    flags = os.O_RDONLY | getattr(os, 'O_NOFOLLOW', 0) | getattr(os, 'O_NONBLOCK', 0)
    flags |= getattr(os, 'O_CLOEXEC', 0)
    descriptor = None
    try:
        descriptor = open_tracked_file(root, relative_path, flags)
        with os.fdopen(descriptor, 'rb') as source:
            descriptor = None
            if not stat.S_ISREG(os.fstat(source.fileno()).st_mode):
                return False, 'not_regular_file'
            content = source.read(MAX_SETUP_PY_BYTES + 1)
    except NonRegularFileError:
        return False, 'not_regular_file'
    except (OSError, ValueError):
        return False, 'unreadable'
    finally:
        if descriptor is not None:
            os.close(descriptor)

    if len(content) > MAX_SETUP_PY_BYTES:
        return False, 'size_limit_exceeded'
    try:
        tree = ast.parse(content.decode('utf-8'))
    except UnicodeError:
        return False, 'invalid_utf8'
    except SyntaxError:
        return False, 'syntax_error'

    setup_call_names = set()
    for node in ast.walk(tree):
        if isinstance(node, ast.ImportFrom) and node.module in {'setuptools', 'distutils.core'}:
            setup_call_names.update(alias.asname or alias.name for alias in node.names if alias.name == 'setup')
        elif isinstance(node, ast.Import):
            for alias in node.names:
                if alias.name == 'setuptools':
                    setup_call_names.add(f"{alias.asname or 'setuptools'}.setup")
                elif alias.name == 'distutils.core':
                    setup_call_names.add(f"{alias.asname or 'distutils.core'}.setup")

    def dotted_name(node):
        if isinstance(node, ast.Name):
            return node.id
        if isinstance(node, ast.Attribute):
            parent = dotted_name(node.value)
            return f'{parent}.{node.attr}' if parent else None
        return None

    is_manifest = any(
        isinstance(node, ast.Call) and dotted_name(node.func) in setup_call_names
        for node in ast.walk(tree)
    )
    return is_manifest, None


def is_python_setup_manifest(root, relative_path):
    """Compatibility predicate; skipped or invalid files are not classified."""
    return inspect_python_setup_manifest(root, relative_path)[0]


def is_license_file(name):
    lowered = name.lower()
    return lowered in LICENSE_NAMES or lowered.startswith(('license-', 'licence-', 'copying.'))


def is_notice_file(name):
    # Normalize separators and compare filename stems, not loose prefixes.
    normalized = name.lower().replace('_', '-')
    stem = pathlib.PurePosixPath(normalized).stem
    third_party_variants = (item for item in NOTICE_NAMES if item.startswith('third'))
    return (
        stem in NOTICE_NAMES
        or stem.startswith('notice-')
        or any(stem.startswith(f'{prefix}-') for prefix in third_party_variants)
    )


def inventory(root=ROOT):
    root = pathlib.Path(root)
    raw = subprocess.check_output(['git', '-C', str(root), 'ls-files', '-z'])
    paths = [p.decode('utf-8', errors='surrogateescape') for p in raw.split(b'\0') if p]
    pure_paths = [(p, pathlib.PurePosixPath(p)) for p in paths]
    counts = collections.Counter(path.suffix.lower() or '(no extension)' for _, path in pure_paths)
    manifests = []
    setup_py_scan_skips = []
    for relative_path, path in pure_paths:
        if is_dependency_manifest(path.name):
            manifests.append(relative_path)
        elif path.name.lower() == 'setup.py':
            is_manifest, reason = inspect_python_setup_manifest(root, relative_path)
            if is_manifest:
                manifests.append(relative_path)
            elif reason:
                setup_py_scan_skips.append({'path': relative_path, 'reason': reason})
    lockfiles = [p for p, path in pure_paths if is_dependency_lockfile(path.name)]
    licenses = [p for p, path in pure_paths if is_license_file(path.name)]
    notices = [p for p, path in pure_paths if is_notice_file(path.name)]
    root_licenses = [p for p, path in pure_paths if path.parent == pathlib.PurePosixPath('.') and is_license_file(path.name)]
    return {
        'tracked_file_count': len(paths),
        'extensions': dict(sorted(counts.items())),
        'dependency_manifests': manifests,
        'setup_py_scan_skips': setup_py_scan_skips,
        'dependency_lockfiles': lockfiles,
        'license_files': licenses,
        'notice_files': notices,
        'root_license_present': bool(root_licenses),
        'tracked_files': paths,
    }


if __name__ == '__main__':
    print(json.dumps(inventory(), ensure_ascii=True, indent=2))
