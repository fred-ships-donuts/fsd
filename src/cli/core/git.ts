import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseDiff, untrackedChange, type FileChange } from './fryCheck.js';

// The git reads of `fsd check` (docs/spec/check/flavor.md): read-only, run in a given folder, never through a shell.

/**
 * Runs `git <args>` in `cwd` and returns its standard output, or null when git is missing or exits non-zero.
 *
 * @param cwd The folder git runs in.
 * @param args The git arguments, passed as they are (no shell).
 * @returns The output, or null on any failure.
 */
export function git(cwd: string, args: readonly string[]): string | null {
  try {
    return execFileSync('git', args, {
      cwd,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
      maxBuffer: 256 * 1024 * 1024,
    });
  } catch {
    return null;
  }
}

/**
 * Where the repository that holds `cwd` starts, and where `cwd` sits inside it.
 *
 * @param cwd The project folder.
 * @returns `top` (the repository root) and `prefix` (`cwd` relative to it, empty or ending in `/`), or null outside a
 * repository.
 */
export function gitRoot(cwd: string): { top: string; prefix: string } | null {
  const top = git(cwd, ['rev-parse', '--show-toplevel'])?.trim();
  const prefix = git(cwd, ['rev-parse', '--show-prefix']);
  return top && prefix !== null ? { top, prefix: prefix.trim() } : null;
}

/**
 * The short id of HEAD.
 *
 * @param top The repository root.
 * @returns The short sha, or null when the repository has no commit yet.
 */
export const gitHead = (top: string): string | null => git(top, ['rev-parse', '--short', 'HEAD'])?.trim() || null;

/**
 * The paths with uncommitted changes (modified, staged, deleted or untracked), relative to the repository root.
 *
 * @param top The repository root.
 * @param skip A path prefix to leave out (the project's `bakery/`).
 * @returns The paths, in git's order.
 */
export function dirtyPaths(top: string, skip: string): string[] {
  const out = git(top, ['status', '--porcelain', '-z', '--untracked-files=all']) ?? '';
  const fields = out.split('\0');
  const paths: string[] = [];
  for (let i = 0; i < fields.length; i++) {
    const field = fields[i] ?? '';
    if (field.length < 4) {
      continue;
    }
    // A rename or a copy is followed by its old path, in the next field.
    if (field[0] === 'R' || field[0] === 'C') {
      i++;
    }
    const path = field.slice(3);
    if (!path.startsWith(skip)) {
      paths.push(path);
    }
  }
  return paths;
}

/**
 * What `git commit` would take, against HEAD: with `staged`, only the index (what a `pre-commit` hook sees); without,
 * also the tracked changes not yet staged and the untracked files.
 *
 * @param top The repository root.
 * @param staged Read only the index.
 * @returns The changed files, or null when there is no HEAD to compare with.
 */
export function commitChanges(top: string, staged: boolean): FileChange[] | null {
  if (gitHead(top) === null) {
    return null;
  }
  const against = staged ? ['--cached'] : [];
  const status = git(top, ['diff', 'HEAD', ...against, '--name-status', '--no-renames']) ?? '';
  const patch = git(top, ['diff', 'HEAD', ...against, '-U0', '--no-renames', '--no-color']) ?? '';
  const changes = parseDiff(status, patch);
  if (!staged) {
    const untracked = git(top, ['ls-files', '--others', '--exclude-standard', '-z']) ?? '';
    for (const path of untracked.split('\0').filter(Boolean)) {
      try {
        changes.push(untrackedChange(path, readFileSync(join(top, path), 'utf8')));
      } catch {
        // A file that went away or cannot be read adds nothing to check.
      }
    }
  }
  return changes;
}
