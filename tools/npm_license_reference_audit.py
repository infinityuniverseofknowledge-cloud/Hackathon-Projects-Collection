from __future__ import annotations
import argparse
import json
import math
import posixpath
import re
import subprocess
import sys
from pathlib import Path, PurePosixPath
from typing import Callable, Iterable, List, Optional
MAX_MANIFEST_BYTES = 512 * 1024
MAX_JSON_NESTING = 128
MAX_JSON_INTEGER_DIGITS = 4096
REFERENCE_PREFIX = 'SEE LICENSE IN '
class UnsafePathError(ValueError):
    """A manifest path or reference escapes the repository boundary."""
class OversizedManifestError(ValueError):
    """A package.json exceeds the bounded scanner input size."""
class DuplicateJsonKeyError(ValueError):
    """A JSON object contains a repeated key."""
class NonStandardJsonConstantError(ValueError):
    """A manifest contains a non-JSON numeric constant."""
class UnsupportedJsonNumberError(ValueError):
    """A number cannot be safely represented by this runtime."""
def _reject_json_constant(value):
    raise NonStandardJsonConstantError('non-standard JSON constant')
def _finite_json_float(value):
    number = float(value)
    mantissa = value.lower().split('e', 1)[0]
    nonzero = any(char in '123456789' for char in mantissa)
    if not math.isfinite(number) or (number == 0.0 and nonzero):
        raise UnsupportedJsonNumberError('JSON number outside float range')
    return number
def _bounded_json_int(value):
    if len(value.lstrip('-')) > MAX_JSON_INTEGER_DIGITS:
        raise UnsupportedJsonNumberError('JSON integer exceeds digit limit')
    return int(value)
def _exceeds_json_nesting(raw):
    """Bound structural nesting while ignoring delimiters in JSON strings."""
    depth = 0
    in_string = False
    escaped = False
    for char in raw:
        if in_string:
            if escaped:
                escaped = False
            elif char == '\\':
                escaped = True
            elif char == '"':
                in_string = False
        elif char == '"':
            in_string = True
        elif char in '[{':
            depth += 1
            if depth > MAX_JSON_NESTING:
                return True
        elif char in ']}':
            depth -= 1
    return False
def _unique_json_object(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            raise DuplicateJsonKeyError('duplicate JSON key')
        result[key] = value
    return result
def _safe_repo_path(value: str) -> bool:
    if not isinstance(value, str) or not value or '\x00' in value or '\\' in value:
        return False
    if value.startswith('/') or re.match(r'^[A-Za-z]:', value):
        return False
    return all(part not in ('', '.', '..') for part in value.split('/'))
def _license_target(manifest_path: str, reference: str):
    if not isinstance(reference, str) or reference == '':
        return None
    if '\x00' in reference or '\\' in reference or reference.startswith('/'):
        return None
    if re.match(r'^[A-Za-z]:', reference):
        return None
    target = posixpath.normpath(posixpath.join(posixpath.dirname(manifest_path), reference))
    if target in ('', '.', '..') or target.startswith('../') or target.startswith('/'):
        return None
    if re.match(r'^[A-Za-z]:', target):
        return None
    return target
def scan_package_json_license_references(
        tracked_paths: Iterable[str], read_manifest: Callable[[str], str],
        inspect_target: Optional[Callable[[str], str]] = None) -> List[dict]:
    """Report tracked npm license-file references without interpreting licenses.

    When supplied, `inspect_target` adds a worktree-status field only for
    Git-tracked target paths; it must not read license contents. The field
    distinguishes regular files, in-repository symlinks, external symlinks,
    missing/broken paths, non-files, and paths that could not be resolved.

    `read_manifest` is injected for filesystem-free testing. The CLI reader
    enforces repository-path, symlink, and size boundaries.
    """
    paths = tuple(tracked_paths)
    tracked = set(path for path in paths if _safe_repo_path(path))
    manifests = sorted(set(path for path in paths
                           if isinstance(path, str) and PurePosixPath(path).name == 'package.json'))
    records = []
    for manifest in manifests:
        record = {'manifest': manifest}
        if not _safe_repo_path(manifest):
            record['status'] = 'unsafe_manifest_path'
            records.append(record)
            continue
        try:
            raw = read_manifest(manifest)
        except UnsafePathError:
            record['status'] = 'unsafe_manifest_path'
            records.append(record)
            continue
        except OversizedManifestError:
            record['status'] = 'oversized_manifest'
            records.append(record)
            continue
        except (OSError, UnicodeError):
            record['status'] = 'unreadable_manifest'
            records.append(record)
            continue
        if not isinstance(raw, str):
            record['status'] = 'unreadable_manifest'
            records.append(record)
            continue
        try:
            byte_length = len(raw.encode('utf-8'))
        except UnicodeError:
            record['status'] = 'unreadable_manifest'
            records.append(record)
            continue
        if byte_length > MAX_MANIFEST_BYTES:
            record['status'] = 'oversized_manifest'
            records.append(record)
            continue
        if _exceeds_json_nesting(raw):
            record['status'] = 'excessive_json_nesting'
            records.append(record)
            continue
        try:
            metadata = json.loads(raw, object_pairs_hook=_unique_json_object,
                                  parse_constant=_reject_json_constant,
                                  parse_float=_finite_json_float,
                                  parse_int=_bounded_json_int)
        except DuplicateJsonKeyError:
            record['status'] = 'duplicate_json_key'
            records.append(record)
            continue
        except (json.JSONDecodeError, UnicodeError, NonStandardJsonConstantError):
            record['status'] = 'invalid_json'
            records.append(record)
            continue
        except RecursionError:
            record['status'] = 'excessive_json_nesting'
            records.append(record)
            continue
        except ValueError:
            # Includes runtime integer conversion limits and non-finite floats.
            record['status'] = 'unsupported_json_number'
            records.append(record)
            continue
        if not isinstance(metadata, dict):
            record['status'] = 'invalid_manifest_shape'
            records.append(record)
            continue
        if 'license' not in metadata:
            if 'licenses' in metadata:
                record['status'] = 'legacy_licenses_only'
                record['legacy_licenses'] = metadata['licenses']
            else:
                record['status'] = 'missing_license_field'
            records.append(record)
            continue
        license_value = metadata['license']
        if not isinstance(license_value, str):
            record['status'] = 'unsupported_license_field'
            record['license_value_type'] = type(license_value).__name__
            records.append(record)
            continue
        record['license_value'] = license_value
        if not license_value.strip():
            record['status'] = 'empty_license_field'
            records.append(record)
            continue
        # Preserve the scanner's prior tolerance for whitespace before the
        # declaration, but never trim the filename after its exact prefix.
        declaration = license_value.lstrip()
        if not declaration.startswith(REFERENCE_PREFIX):
            record['status'] = 'non_path_license_declaration'
            records.append(record)
            continue
        target = _license_target(manifest, declaration[len(REFERENCE_PREFIX):])
        if target is None:
            record['status'] = 'unsafe_license_reference'
            records.append(record)
            continue
        record['license_file_path'] = target
        record['license_file_tracked'] = target in tracked
        record['status'] = 'tracked_reference' if target in tracked else 'untracked_reference'
        if inspect_target is not None and target in tracked:
            record['license_file_worktree_status'] = inspect_target(target)
        records.append(record)
    return records
def _inspect_license_target(root: Path, relative_path: str) -> str:
    """Classify a tracked license target in the current worktree, without reading it."""
    if not _safe_repo_path(relative_path):
        return 'unsafe_path'
    try:
        root = Path(root).resolve()
    except (OSError, RuntimeError):
        return 'unresolvable'
    candidate = root.joinpath(*PurePosixPath(relative_path).parts)
    has_symlink_component = False
    current = root
    try:
        for part in PurePosixPath(relative_path).parts:
            current = current / part
            if current.is_symlink():
                has_symlink_component = True
        resolved = candidate.resolve(strict=True)
    except FileNotFoundError:
        return 'missing_or_broken'
    except (OSError, RuntimeError):
        return 'unresolvable'
    try:
        resolved.relative_to(root)
    except ValueError:
        return 'outside_repository'
    try:
        is_regular_file = resolved.is_file()
    except (OSError, RuntimeError):
        return 'unresolvable'
    if not is_regular_file:
        return 'not_regular_file'
    if has_symlink_component:
        return 'symlink_within_repository'
    return 'regular_file'

def _read_tracked_manifest(root: Path, relative_path: str) -> str:
    if not _safe_repo_path(relative_path):
        raise UnsafePathError('unsafe manifest path')
    candidate = root
    for part in PurePosixPath(relative_path).parts:
        candidate = candidate / part
        if candidate.is_symlink():
            raise UnsafePathError('symlink in manifest path')
    try:
        resolved = candidate.resolve(strict=True)
    except (OSError, RuntimeError) as error:
        raise OSError('manifest path cannot be resolved') from error
    try:
        resolved.relative_to(root)
    except ValueError as error:
        raise UnsafePathError('manifest path escapes repository') from error
    if not resolved.is_file():
        raise OSError('manifest is not a regular file')
    if resolved.stat().st_size > MAX_MANIFEST_BYTES:
        raise OversizedManifestError('manifest exceeds size limit')
    with resolved.open('rb') as manifest_file:
        raw = manifest_file.read(MAX_MANIFEST_BYTES + 1)
    if len(raw) > MAX_MANIFEST_BYTES:
        raise OversizedManifestError('manifest exceeds size limit')
    return raw.decode('utf-8')
def audit_repository(root: Path):
    root = Path(root).resolve()
    raw_paths = subprocess.check_output(['git', '-C', str(root), 'ls-files', '-z'])
    tracked_paths = [
        item.decode('utf-8', errors='surrogateescape')
        for item in raw_paths.split(b'\x00')
        if item
    ]
    return scan_package_json_license_references(
        tracked_paths,
        lambda relative: _read_tracked_manifest(root, relative),
        lambda relative: _inspect_license_target(root, relative))
def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description='Offline inventory of tracked npm package.json license-file references.')
    parser.add_argument('--root', default='.', help='Git checkout root (default: current directory)')
    args = parser.parse_args(argv)
    try:
        result = audit_repository(Path(args.root))
    except (OSError, UnicodeError, subprocess.CalledProcessError) as error:
        print('npm license reference audit failed: ' + str(error), file=sys.stderr)
        return 2
    print(json.dumps({'npm_license_references': result}, indent=2, ensure_ascii=True))
    return 0
if __name__ == '__main__':
    raise SystemExit(main())
