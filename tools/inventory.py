#!/usr/bin/env python3
"""Inventory tracked paths, dependency manifests and license notices; no network or dependencies."""
import ast
import collections
import json
import pathlib
import posixpath
import re
import subprocess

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


def is_python_setup_manifest(root, relative_path):
    """Avoid treating arbitrary application scripts named setup.py as package manifests."""
    try:
        tree = ast.parse((pathlib.Path(root) / relative_path).read_text(encoding='utf-8'))
    except (OSError, UnicodeError, SyntaxError):
        return False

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

    return any(
        isinstance(node, ast.Call) and dotted_name(node.func) in setup_call_names
        for node in ast.walk(tree)
    )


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


def _cargo_license_file_path(manifest, declared_path):
    """Resolve a Cargo license-file relative to its manifest without leaving the tree."""
    if not declared_path or "\x00" in declared_path or "\\" in declared_path:
        return None
    candidate = pathlib.PurePosixPath(declared_path)
    if candidate.is_absolute():
        return None
    combined = pathlib.PurePosixPath(manifest).parent / candidate
    normalized = pathlib.PurePosixPath(posixpath.normpath(combined.as_posix()))
    if normalized == pathlib.PurePosixPath('.') or '..' in normalized.parts:
        return None
    return normalized.as_posix()


def cargo_license_metadata(root, tracked_paths):
    """Report plain Cargo package/workspace license fields from tracked manifests.

    This bounded text scan recognizes single-line, unescaped quoted strings only; it
    does not parse or validate TOML, resolve inherited fields, or interpret SPDX.
    """
    root = pathlib.Path(root)
    resolved_root = root.resolve()
    tracked = set(tracked_paths)
    declarations = []
    field_pattern = re.compile(
        r"""^\s*(?P<key>license(?:-file)?)\s*=\s*(?:"(?P<double>[^"\\]*)"|'(?P<single>[^'\\]*)')\s*(?:#.*)?$"""
    )
    inheritance_pattern = re.compile(
        r"""^\s*(?P<key>license(?:-file)?)\.workspace\s*=\s*true\s*(?:#.*)?$"""
    )

    for relative_path in tracked_paths:
        manifest = pathlib.PurePosixPath(relative_path)
        if manifest.name.lower() != 'cargo.toml':
            continue
        try:
            candidate_path = root / relative_path
            resolved_path = candidate_path.resolve(strict=True)
            resolved_path.relative_to(resolved_root)
            if candidate_path.is_symlink() or not resolved_path.is_file():
                continue
            source = resolved_path.read_text(encoding='utf-8')
        except (OSError, UnicodeError, ValueError):
            continue

        sections = {}
        section = None
        for line in source.splitlines():
            stripped = line.strip()
            if stripped.startswith('['):
                if stripped.startswith('[[') or not stripped.endswith(']'):
                    section = None
                else:
                    section = stripped[1:-1].strip()
                continue
            if section not in {'package', 'workspace.package'}:
                continue
            match = field_pattern.fullmatch(line)
            if match:
                value = (
                    match.group('double')
                    if match.group('double') is not None
                    else match.group('single')
                )
                sections.setdefault(section, {}).setdefault(match.group('key'), value)
                continue
            inherited = inheritance_pattern.fullmatch(line)
            if inherited and section == 'package':
                fields = sections.setdefault(section, {})
                fields.setdefault('workspace_inheritance', set()).add(inherited.group('key'))

        for section_name in ('package', 'workspace.package'):
            fields = sections.get(section_name)
            if not fields:
                continue
            entry = {'manifest': relative_path, 'section': section_name}
            if 'license' in fields:
                entry['license'] = fields['license']
            if 'license-file' in fields:
                declared = fields['license-file']
                resolved = _cargo_license_file_path(relative_path, declared)
                entry.update({
                    'license_file': declared,
                    'license_file_path': resolved,
                    'license_file_tracked': resolved in tracked if resolved else False,
                })
            if fields.get('workspace_inheritance'):
                entry['workspace_inheritance'] = sorted(fields['workspace_inheritance'])
            declarations.append(entry)
    return declarations


def inventory(root=ROOT):
    root = pathlib.Path(root)
    raw = subprocess.check_output(['git', '-C', str(root), 'ls-files', '-z'])
    paths = [p.decode('utf-8', errors='surrogateescape') for p in raw.split(b'\0') if p]
    pure_paths = [(p, pathlib.PurePosixPath(p)) for p in paths]
    counts = collections.Counter(path.suffix.lower() or '(no extension)' for _, path in pure_paths)
    manifests = [
        p for p, path in pure_paths
        if is_dependency_manifest(path.name)
        or (path.name.lower() == 'setup.py' and is_python_setup_manifest(root, p))
    ]
    lockfiles = [p for p, path in pure_paths if is_dependency_lockfile(path.name)]
    licenses = [p for p, path in pure_paths if is_license_file(path.name)]
    notices = [p for p, path in pure_paths if is_notice_file(path.name)]
    cargo_licenses = cargo_license_metadata(root, paths)
    root_licenses = [p for p, path in pure_paths if path.parent == pathlib.PurePosixPath('.') and is_license_file(path.name)]
    return {
        'tracked_file_count': len(paths),
        'extensions': dict(sorted(counts.items())),
        'dependency_manifests': manifests,
        'dependency_lockfiles': lockfiles,
        'license_files': licenses,
        'notice_files': notices,
        'cargo_license_metadata': cargo_licenses,
        'root_license_present': bool(root_licenses),
        'tracked_files': paths,
    }


if __name__ == '__main__':
    print(json.dumps(inventory(), ensure_ascii=True, indent=2))
