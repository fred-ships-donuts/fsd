import { createHash } from 'node:crypto';

// `fsd check fry` (docs/spec/check/flavor.md): the rules that refuse a weakened test. Pure: the files come in as text and
// are compared with the last state the check accepted, the refusals go out as lines.

/** What the check keeps of one file: how many assertions a test has, and the hash of each line that needs a reason. */
export interface FileState {
  assertions: number;
  marks: string[];
}

/** The state of the code the check accepted, by path. Counts and hashes, never the code. */
export type AcceptedFiles = ReadonlyMap<string, FileState>;

/** One file of the code as text. */
export interface SourceFile {
  path: string;
  text: string;
}

/** A test file: a `test/`, `tests/`, `__tests__/` or `e2e/` folder, or a `.test.`, `.spec.`, `_test.` or `test_*.py` name. */
export const TEST_PATH = /(^|\/)(tests?|__tests__|e2e)\/|[._-](test|spec)\.\w+$|_test\.\w+$|(^|\/)test_[^/]+\.py$/;

const SKIP =
  /\.(skip|only)\b(\s*[(`]|\.each\b)|\.skipIf\s*\(|\b(xit|xdescribe|xtest|fit|fdescribe)\s*\(|@pytest\.mark\.(skip|xfail)|@unittest\.skip|\bt\.Skip(Now|f)?\(|@Disabled\b|@Ignore\b|\bpending\s*\(/;
// The pattern line names the markers, so it carries its issue (#395) and passes its own check.
const SUPPRESS =
  /eslint-disable|@ts-ignore|@ts-expect-error|#\s*noqa|#\s*type:\s*ignore|\bnolint\b|@SuppressWarnings|rubocop:disable|biome-ignore|pylint:\s*disable|NOSONAR/; // #395
// An issue or a link on the same line justifies a suppression: a URL, `#123` or `ABC-123`.
const JUSTIFIED = /https?:\/\/|#\d+\b|\b[A-Z][A-Z0-9]+-\d+\b/;
// Each assertion counts, not each line: two on one line are two.
const ASSERT = /\bassert\w*\b|\bexpect\s*\(|\.should\b|\bt\.(Error|Fatal)f?\(|\brequire\.\w+\(|\bassertThat\b/g;
// Files of data or prose: a suppression written there suppresses nothing.
const DATA = /\.(md|txt|jsonl?|log|csv|lock|svg|map)$/i;

const snippet = (text: string): string => text.trim().slice(0, 60);
const markOf = (line: string): string => createHash('sha256').update(line.trim()).digest('hex').slice(0, 12);

/** True when the check looks inside the file: a test, or code where a suppression has an effect. */
export const isChecked = (path: string): boolean => TEST_PATH.test(path) || !DATA.test(path);

// The lines that need a reason: a skip or only marker in a test, a suppression with no issue or link anywhere.
function marksIn({ path, text }: SourceFile): { hash: string; problem: string }[] {
  const test = TEST_PATH.test(path);
  return text.split(/\r?\n/).flatMap((line, index) => {
    const at = `${path}:${index + 1}`;
    const found = [];
    if (test && SKIP.test(line)) {
      found.push({ hash: markOf(line), problem: `${at}: test skipped or isolated: ${snippet(line)}` });
    }
    if (!DATA.test(path) && SUPPRESS.test(line) && !JUSTIFIED.test(line)) {
      found.push({ hash: markOf(line), problem: `${at}: suppression without an issue or link: ${snippet(line)}` });
    }
    return found;
  });
}

/**
 * What the check keeps of the code: every test file, and the other files only when a line needs a reason.
 *
 * @param files The files of the code.
 * @returns The state, in the order of `files`.
 */
export function stateOf(files: readonly SourceFile[]): Map<string, FileState> {
  const state = new Map<string, FileState>();
  for (const file of files) {
    const test = TEST_PATH.test(file.path);
    const marks = marksIn(file).map((mark) => mark.hash);
    if (test || marks.length > 0) {
      state.set(file.path, { assertions: test ? (file.text.match(ASSERT)?.length ?? 0) : 0, marks });
    }
  }
  return state;
}

/**
 * The reasons to refuse the code, one line each (`<file>[:<line>]: <reason>`), empty when every test is kept: a test
 * file deleted with no reason given, a skip or only marker added to a test, a suppression added anywhere with no issue
 * or link on its line, and fewer assertions than before across the test files (so a test moved between files is fine).
 *
 * @param accepted The last state the check accepted.
 * @param files The files of the code now.
 * @param deleted The test files that left with their requirement (`--test-deleted`).
 * @returns The refusals, in path order, the assertion count last.
 */
export function fryProblems(
  accepted: AcceptedFiles,
  files: readonly SourceFile[],
  deleted: ReadonlySet<string> = new Set(),
): string[] {
  const now = stateOf(files);
  const byPath = new Map(files.map((file) => [file.path, file]));
  const problems: string[] = [];
  let removed = 0;
  let added = 0;
  for (const path of [...new Set([...accepted.keys(), ...now.keys()])].sort()) {
    const before = accepted.get(path) ?? { assertions: 0, marks: [] };
    const file = byPath.get(path);
    if (file === undefined && deleted.has(path)) {
      continue;
    }
    if (file === undefined && TEST_PATH.test(path)) {
      problems.push(`${path}: test file deleted (run again with --test-deleted "${path} - <why>")`);
    }
    // Each accepted mark covers one line: a second equal line is a new one.
    const known = [...before.marks];
    for (const mark of file === undefined ? [] : marksIn(file)) {
      const index = known.indexOf(mark.hash);
      if (index >= 0) {
        known.splice(index, 1);
      } else {
        problems.push(mark.problem);
      }
    }
    const change = (now.get(path)?.assertions ?? 0) - before.assertions;
    removed += Math.max(0, -change);
    added += Math.max(0, change);
  }
  if (removed > added) {
    problems.push(`test files: assertions dropped: ${removed} removed, ${added} added`);
  }
  return problems;
}
