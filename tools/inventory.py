#!/usr/bin/env python3
"""Inventory tracked files in a Git checkout; no network or dependencies."""
import collections
import json
import pathlib
import subprocess

ROOT = pathlib.Path(__file__).resolve().parent.parent

def inventory():
    raw = subprocess.check_output(['git', '-C', str(ROOT), 'ls-files', '-z'])
    paths = [p.decode('utf-8', errors='surrogateescape') for p in raw.split(b'\0') if p]
    counts = collections.Counter(pathlib.PurePosixPath(p).suffix.lower() or '(no extension)' for p in paths)
    names = {'package.json', 'package-lock.json', 'pnpm-lock.yaml', 'yarn.lock', 'requirements.txt', 'pyproject.toml', 'Cargo.toml', 'Cargo.lock', 'go.mod', 'go.sum'}
    return {'tracked_file_count': len(paths), 'extensions': dict(sorted(counts.items())), 'dependency_manifests': [p for p in paths if pathlib.PurePosixPath(p).name in names], 'tracked_files': paths}

if __name__ == '__main__':
    print(json.dumps(inventory(), ensure_ascii=True, indent=2))
