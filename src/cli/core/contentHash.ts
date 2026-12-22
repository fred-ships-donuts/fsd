import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

// The fingerprint of a skill folder, so an update can tell a copy the user edited from the one fsd installed.

function files(dir: string, keep: (path: string) => boolean, prefix = ''): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (!keep(join(dir, entry.name))) {
      return [];
    }
    if (entry.isDirectory()) {
      return files(join(dir, entry.name), keep, rel);
    }
    return entry.isFile() ? [rel] : [];
  });
}

/**
 * The sha256 of every file under `dir`: each relative path (with `/`), its size and its bytes, in path order, with a
 * `\0` between the fields so that no two folders give the same input. Links and empty folders do not count.
 *
 * @param dir The folder to fingerprint.
 * @param keep Which entries count, by path; pass the copy filter so that the catalog folder and its installed copy
 *   (which leaves out what the filter drops) give the same fingerprint. Everything counts by default.
 * @returns `sha256:<hex>`.
 * @throws When `dir` or a file under it cannot be read.
 */
export function contentHash(dir: string, keep: (path: string) => boolean = () => true): string {
  const hash = createHash('sha256');
  for (const rel of files(dir, keep).sort()) {
    const bytes = readFileSync(join(dir, rel));
    hash.update(`${rel}\0${bytes.length}\0`);
    hash.update(bytes);
    hash.update('\0');
  }
  return `sha256:${hash.digest('hex')}`;
}
