// `fsd check step` (docs/spec/check/flavor.md): the rules that refuse a commit that weakens a test. Pure: the diff comes
// in as text, the refusals go out as lines.
//
// Ported from `check_commit.py` of the `tlc-spec-driven` skill (agent-skills, Tech Leads Club, by Felipe Rodrigues,
// github.com/felipfr), licensed CC-BY-4.0 (https://creativecommons.org/licenses/by/4.0/). Changes: TypeScript instead
// of Python; only the test checks are kept (the message format is each project's own convention); `nook/` is skipped
// instead of `.specs/`; each refusal names the line it was added on.

/** One line a commit adds, with its line number in the new file. */
export interface AddedLine {
  line: number;
  text: string;
}

/** One file a commit changes: git's status letter (`A`, `M`, `D`, …), the lines it adds and the lines it removes. */
export interface FileChange {
  path: string;
  status: string;
  added: AddedLine[];
  removed: string[];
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
const DELETED_OK = /^\s*Test deleted:\s*`?([^`\s]+)`?\s+-\s+\S/gm;

const snippet = (text: string): string => text.trim().slice(0, 60);

const assertions = (lines: readonly string[]): number =>
  lines.reduce((sum, line) => sum + (line.match(ASSERT)?.length ?? 0), 0);

/**
 * The files of a commit, read from `git diff --name-status --no-renames` and `git diff -U0 --no-renames --no-color` of
 * the same range. An added line keeps its number in the new file (from the `@@ … +<n>` hunk header).
 *
 * @param status The `--name-status` output: one `<letter>\t<path>` per file.
 * @param patch The `-U0` patch of the same files.
 * @returns One change per file of `status`, in its order; files of `patch` that `status` does not name are ignored.
 */
export function parseDiff(status: string, patch: string): FileChange[] {
  const files = new Map<string, FileChange>();
  for (const line of status.split('\n')) {
    const [letter, path] = line.split('\t');
    if (letter && path) {
      files.set(path, { path, status: letter.charAt(0), added: [], removed: [] });
    }
  }
  let current: FileChange | undefined;
  let next = 0;
  let inHunk = false;
  for (const line of patch.split('\n')) {
    const header = /^diff --git a\/.+ b\/(.+)$/.exec(line);
    if (header) {
      current = files.get(header[1] ?? '');
      inHunk = false;
      continue;
    }
    const hunk = /^@@ -\d+(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(line);
    if (hunk) {
      next = Number(hunk[1]);
      inHunk = true;
      continue;
    }
    // Before the first hunk, `+++ b/x` and `--- a/x` are headers; inside one they are lines that start with `++`.
    if (current === undefined || !inHunk) {
      continue;
    }
    if (line.startsWith('+')) {
      current.added.push({ line: next++, text: line.slice(1) });
    } else if (line.startsWith('-')) {
      current.removed.push(line.slice(1));
    }
  }
  return [...files.values()];
}

/**
 * A file the commit would add that git does not track yet: every line is added.
 *
 * @param path The path as `git ls-files --others` prints it.
 * @param text The file's content.
 * @returns The change, with status `A`.
 */
export function untrackedChange(path: string, text: string): FileChange {
  const lines = text.split('\n');
  if (lines.at(-1) === '') {
    lines.pop();
  }
  return { path, status: 'A', added: lines.map((line, index) => ({ line: index + 1, text: line })), removed: [] };
}

/**
 * The reasons to refuse a commit, one line each (`<file>[:<line>]: <reason>`), empty when the commit keeps every test:
 * a test file deleted (unless the message has `Test deleted: <path> - <why>`), a skip or only marker added to a test, a
 * suppression added anywhere with no issue or link on its line, and fewer assertions added than removed across the
 * test files (so a test moved between files is fine).
 *
 * @param changes The files of the commit.
 * @param message The commit message; only its `Test deleted:` lines are read.
 * @param skip A path prefix to ignore, the project's `nook/` (the chain documents are not code).
 * @returns The refusals, in path order, the assertion count last.
 * @example
 * stepProblems([{ path: 'a.test.ts', status: 'M', added: [{ line: 3, text: 'it.only("x")' }], removed: [] }], '');
 * // ['a.test.ts:3: test skipped or isolated: it.only("x")']
 */
export function stepProblems(changes: readonly FileChange[], message: string, skip = 'nook/'): string[] {
  const allowed = new Set([...message.matchAll(DELETED_OK)].map((match) => match[1]));
  const problems: string[] = [];
  let removedAsserts = 0;
  let addedAsserts = 0;
  for (const change of [...changes].sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))) {
    if (change.path.startsWith(skip)) {
      continue;
    }
    const test = TEST_PATH.test(change.path);
    const deletedOk = change.status === 'D' && allowed.has(change.path);
    if (test && change.status === 'D' && !deletedOk) {
      problems.push(`${change.path}: test file deleted (write "Test deleted: ${change.path} - <why>" in the message)`);
    }
    for (const added of change.added) {
      if (test && SKIP.test(added.text)) {
        problems.push(`${change.path}:${added.line}: test skipped or isolated: ${snippet(added.text)}`);
      }
      if (SUPPRESS.test(added.text) && !JUSTIFIED.test(added.text)) {
        problems.push(`${change.path}:${added.line}: suppression without an issue or link: ${snippet(added.text)}`);
      }
    }
    if (test && !deletedOk) {
      removedAsserts += assertions(change.removed);
      addedAsserts += assertions(change.added.map((added) => added.text));
    }
  }
  if (removedAsserts > addedAsserts) {
    problems.push(`test files: assertions dropped: ${removedAsserts} removed, ${addedAsserts} added`);
  }
  return problems;
}
