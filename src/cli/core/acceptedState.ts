import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { codeFiles, sourceText } from './codeFiles.js';
import { acceptedHash, DONUT_FILE, setAcceptedHash } from './donutFiles.js';
import { readTextOrNull, updateTextFile, writeTextAtomic } from './fs.js';
import { isChecked, stateOf, type FileState, type SourceFile } from './fryCheck.js';

// The last state of the code that `fsd check fry` accepted, in the donut's folder (docs/spec/check/flavor.md). Its hash
// is in `donut.yaml`: without it, deleting the file would make a weakened test the new starting point.

/** The file of the accepted state, at the root of the donut's folder. */
export const ACCEPTED_FILE = 'accepted.json';
const SCHEMA = 1;

/** The accepted state cannot be used: it never existed, it was changed by hand, or a newer fsd wrote it. */
export class AcceptedStateError extends Error {}

const hashOf = (text: string): string => createHash('sha256').update(text).digest('hex').slice(0, 12);
const LOST = (slug: string): string =>
  `the starting point of ${slug} is missing or was changed by hand (put ${ACCEPTED_FILE} back)`;

// The hash is of the data, so a formatter that only moves white space changes nothing.
function parsed(text: string | null, slug: string): { hash: string; data: unknown } {
  try {
    const data: unknown = JSON.parse(text ?? '');
    return { hash: hashOf(JSON.stringify(data)), data };
  } catch {
    throw new AcceptedStateError(LOST(slug));
  }
}

/**
 * The files of the code that the check looks inside, as text. Links, binary files and files above 10 MB are left out.
 *
 * @param root The project root.
 * @returns The files, sorted by path.
 */
export function sourceFiles(root: string): SourceFile[] {
  return codeFiles(root)
    .filter((file) => !file.link && isChecked(file.path))
    .flatMap(({ path }) => {
      const text = sourceText(root, path);
      return text === undefined ? [] : [{ path, text }];
    });
}

/**
 * Reads the accepted state of a donut.
 *
 * @param folder The donut's folder.
 * @param slug The donut's slug, for the messages.
 * @returns The state by path, or null when the donut never had one.
 * @throws {AcceptedStateError} When the file is missing or is not the one `donut.yaml` names.
 */
export function readAccepted(folder: string, slug: string): Map<string, FileState> | null {
  const hash = acceptedHash(readFileSync(join(folder, DONUT_FILE), 'utf8'));
  if (hash === undefined) {
    return null;
  }
  const found = parsed(readTextOrNull(join(folder, ACCEPTED_FILE)), slug);
  if (found.hash !== hash) {
    throw new AcceptedStateError(LOST(slug));
  }
  const data = found.data as { schema: number; files: Record<string, FileState> };
  if (data.schema !== SCHEMA) {
    throw new AcceptedStateError(`${ACCEPTED_FILE} of ${slug} was written by another version (run: fsd update)`);
  }
  return new Map(Object.entries(data.files));
}

const nameAccepted = (folder: string, hash: string): void => {
  updateTextFile(join(folder, DONUT_FILE), (current) => setAcceptedHash(current ?? '', hash));
};

/**
 * Writes the accepted state and its hash in `donut.yaml`. The caller holds the project lock.
 *
 * @param folder The donut's folder.
 * @param files The files of the code that were accepted.
 */
export function writeAccepted(folder: string, files: readonly SourceFile[]): void {
  const data = { schema: SCHEMA, files: Object.fromEntries(stateOf(files)) };
  writeTextAtomic(join(folder, ACCEPTED_FILE), `${JSON.stringify(data, null, 1)}\n`);
  nameAccepted(folder, hashOf(JSON.stringify(data)));
}

/**
 * Records the starting point of a donut the first time, and never again: a state that is there, even with its hash gone
 * from `donut.yaml`, is kept. The caller holds the project lock.
 *
 * @param root The project root.
 * @param folder The donut's folder.
 * @param slug The donut's slug, for the messages.
 * @throws {AcceptedStateError} When there was one and it is missing or changed.
 */
export function startAccepted(root: string, folder: string, slug: string): void {
  if (readAccepted(folder, slug) !== null) {
    return;
  }
  const text = readTextOrNull(join(folder, ACCEPTED_FILE));
  if (text === null) {
    writeAccepted(folder, sourceFiles(root));
  } else {
    nameAccepted(folder, parsed(text, slug).hash);
  }
}
