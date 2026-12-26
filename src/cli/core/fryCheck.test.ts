import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { fryProblems, isChecked, stateOf, type SourceFile } from './fryCheck.js';

// `fsd check fry` rules (docs/spec/check/flavor.md, A6 and A7). Each test name starts with the acceptance item it proves.

// Markers built from parts, so this file does not carry the markers `fsd check fry` refuses.
const ONLY = 'it.' + 'only';
const IGNORE = '@ts-' + 'ignore';

const file = (path: string, ...lines: string[]): SourceFile => ({ path, text: lines.join('\n') });
const problems = (before: SourceFile[], now: SourceFile[], deleted: string[] = []): string[] =>
  fryProblems(stateOf(before), now, new Set(deleted));

describe('fryProblems', () => {
  it('A6 refuses a deleted test file, with the command that justifies it', () => {
    assert.deepEqual(problems([file('src/a.test.ts', '')], []), [
      'src/a.test.ts: test file deleted (run again with --test-deleted "src/a.test.ts - <why>")',
    ]);
  });
  it('A6 accepts a deleted test file that is justified, and does not count its assertions', () => {
    const before = [file('src/a.test.ts', 'assert.equal(1, 1);')];
    assert.deepEqual(problems(before, [], ['src/a.test.ts']), []);
    assert.equal(problems(before, [], ['src/b.test.ts']).length, 2, 'another path justifies nothing');
    assert.deepEqual(
      problems(before, [file('src/a.test.ts', '')], ['src/a.test.ts']),
      ['test files: assertions dropped: 1 removed, 0 added'],
      'a file that is still there was not deleted',
    );
  });
  it('A6 refuses a skip or only marker added to a test, with its line', () => {
    assert.deepEqual(problems([], [file('test/x.mjs', 'ok', `${ONLY}('runs alone', () => {`)]), [
      `test/x.mjs:2: test skipped or isolated: ${ONLY}('runs alone', () => {`,
    ]);
  });
  it('A6 ignores a skip marker outside a test file', () => {
    assert.deepEqual(problems([], [file('src/a.ts', 'list.' + 'skip(1)')]), []);
  });
  it('A6 refuses a suppression with no issue or link, in any code', () => {
    assert.deepEqual(problems([], [file('src/a.ts', `// ${IGNORE}`)]), [
      `src/a.ts:1: suppression without an issue or link: // ${IGNORE}`,
    ]);
    assert.equal(isChecked('run.log'), false);
    assert.deepEqual(problems([], [file('notes.md', IGNORE)]), [], 'prose suppresses nothing');
  });
  it('A6 accepts a suppression with an issue or a link on its line', () => {
    const lines = [`// ${IGNORE} #395`, '// eslint-' + 'disable-next-line FSD-12', '# no' + 'qa https://x.dev/1'];
    assert.deepEqual(problems([], [file('src/a.ts', ...lines)]), []);
  });
  it('A6 a mark already accepted stays accepted when it moves or is indented, and a second equal line is new', () => {
    const before = [file('src/a.ts', `// ${IGNORE}`, 'x')];
    assert.deepEqual(problems(before, [file('src/a.ts', 'y', `    // ${IGNORE}`)]), []);
    assert.deepEqual(problems(before, [file('src/a.ts', `// ${IGNORE}`, 'x', `// ${IGNORE}`)]), [
      `src/a.ts:3: suppression without an issue or link: // ${IGNORE}`,
    ]);
  });
  it('A6 refuses fewer assertions than before across the test files', () => {
    assert.deepEqual(
      problems(
        [file('src/a.test.ts', 'assert.equal(x, 1); expect(y).toBe(2);'), file('src/b.test.ts', '')],
        [file('src/a.test.ts', ''), file('src/b.test.ts', 'assert.ok(x);')],
      ),
      ['test files: assertions dropped: 2 removed, 1 added'],
    );
  });
  it('A7 accepts a test that moves to another file', () => {
    const test = "it('x', () => assert.equal(f(), 1));";
    assert.deepEqual(
      problems([file('src/a.test.ts', test)], [file('src/a.test.ts', ''), file('src/b.test.ts', test)]),
      [],
    );
  });
  it('A7 the state holds counts and hashes, never the code', () => {
    const state = stateOf([file('src/a.test.ts', "assert.equal(token, 'secret');"), file('src/b.ts', `// ${IGNORE}`)]);
    assert.deepEqual(state.get('src/a.test.ts'), { assertions: 1, marks: [] });
    assert.match(JSON.stringify(state.get('src/b.ts')), /^\{"assertions":0,"marks":\["[0-9a-f]{12}"\]\}$/);
  });
});
