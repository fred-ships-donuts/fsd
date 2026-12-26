import { createHash } from 'node:crypto';
import {
  accessSync,
  closeSync,
  constants,
  existsSync,
  openSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  readSync,
  statSync,
} from 'node:fs';
import { join } from 'node:path';
import { exists } from './fs.js';

// What fsd takes as the code of a project (docs/spec/check/flavor.md): the files whose change makes the proofs old.

// Never code, at any depth: what a package manager or an interpreter writes.
const GENERATED = new Set(['node_modules', 'venv', '__pycache__']);
// Build output only at the root or beside a manifest: a `src/build/` written by hand is code.
const OUTPUT = new Set(['dist', 'build', 'out', 'target', 'coverage', 'vendor']);
const MANIFESTS = [
  'package.json',
  'pyproject.toml',
  'Cargo.toml',
  'go.mod',
  'pom.xml',
  'build.gradle',
  'composer.json',
  'Gemfile',
];

/** One file of the code: its path from the project root, with `/`, and whether it is a symbolic link. */
export interface CodeFile {
  path: string;
  link: boolean;
}

function readable(path: string): boolean {
  try {
    accessSync(path, constants.R_OK);
    return true;
  } catch {
    return false;
  }
}

/**
 * The files of the code of a project, sorted by the bytes of their path. A folder whose name starts with a dot, the
 * `bakery/` of the root and the generated folders are left out. A link is listed and never followed. What
 * cannot be read counts as not there: a sandbox covers names such as `.bash_profile` with files nobody can open, and
 * a test made unreadable is refused as a deleted one.
 *
 * @param root The project root.
 * @returns The files.
 */
export function codeFiles(root: string): CodeFile[] {
  const files: CodeFile[] = [];
  const walk = (rel: string): void => {
    const dir = join(root, rel);
    const output = rel === '' || MANIFESTS.some((name) => existsSync(join(dir, name)));
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = rel === '' ? entry.name : `${rel}/${entry.name}`;
      if (entry.isSymbolicLink()) {
        files.push({ path, link: true });
      } else if (!readable(join(root, path))) {
        continue;
      } else if (entry.isFile()) {
        // The folder lists a device mounted over a name as the file below it: only the entry itself tells.
        if (exists(join(root, path))?.isFile() !== true) {
          continue;
        }
        files.push({ path, link: false });
      } else if (
        entry.isDirectory() &&
        !entry.name.startsWith('.') &&
        !GENERATED.has(entry.name) &&
        !(output && OUTPUT.has(entry.name)) &&
        path !== 'bakery'
      ) {
        walk(path);
      }
    }
  };
  walk('');
  return files.sort((a, b) => Buffer.compare(Buffer.from(a.path), Buffer.from(b.path)));
}

const sha256 = (data: string): string => createHash('sha256').update(data).digest('hex');

// By pieces: a model or a database dump does not fit in one buffer.
function hashFile(file: string): string {
  const hash = createHash('sha256');
  const piece = Buffer.alloc(1 << 20);
  const fd = openSync(file, 'r');
  try {
    for (let size = readSync(fd, piece); size > 0; size = readSync(fd, piece)) {
      hash.update(piece.subarray(0, size));
    }
  } finally {
    closeSync(fd);
  }
  return hash.digest('hex');
}

// What `read` returns, or undefined for a file that left after the folder was listed.
function ifThere<T>(read: () => T): T | undefined {
  try {
    return read();
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return undefined;
    }
    throw error;
  }
}

// No source file written by hand gets here; a test that does counts as deleted, and is refused.
const SOURCE_LIMIT = 10 * 1024 * 1024;

/**
 * The text of a file of the code.
 *
 * @param root The project root.
 * @param path The path of the file, from the root.
 * @returns The text, or undefined for a binary file, one above 10 MB or one that left meanwhile.
 */
export function sourceText(root: string, path: string): string | undefined {
  return ifThere(() => {
    const file = join(root, path);
    if (statSync(file).size > SOURCE_LIMIT) {
      return undefined;
    }
    const data = readFileSync(file);
    return data.subarray(0, 8000).includes(0) ? undefined : data.toString('utf8');
  });
}

/**
 * The SHA-256 of each file of the code; of a link, the text of its target.
 *
 * @param root The project root.
 * @returns The hash by path, in the order of {@link codeFiles}.
 */
export function codeHashes(root: string): Map<string, string> {
  return new Map(
    codeFiles(root).flatMap(({ path, link }): Array<[string, string]> => {
      const file = join(root, path);
      const hash = ifThere(() => (link ? sha256(readlinkSync(file)) : hashFile(file)));
      return hash === undefined ? [] : [[path, hash]];
    }),
  );
}

/**
 * The code id: the first 12 hex characters of the SHA-256 over `<path>\0<hash>\n` of each file. The format is fixed: an
 * id written in `proofs.md` by one version is compared by another.
 *
 * @param hashes What {@link codeHashes} returned.
 * @returns The id.
 */
export const codeId = (hashes: ReadonlyMap<string, string>): string =>
  sha256([...hashes].map(([path, hash]) => `${path}\0${hash}\n`).join('')).slice(0, 12);

/**
 * The files that were there before and are different, or gone, after.
 *
 * @param before The hashes before.
 * @param after The hashes after.
 * @returns Their paths, in order.
 */
export const changedFiles = (before: ReadonlyMap<string, string>, after: ReadonlyMap<string, string>): string[] =>
  [...before].filter(([path, hash]) => after.get(path) !== hash).map(([path]) => path);
