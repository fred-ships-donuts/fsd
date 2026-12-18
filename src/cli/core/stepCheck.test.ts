import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { parseDiff, stepProblems, untrackedChange, type FileChange } from './stepCheck.js';

// `fsd check step` rules (docs/spec/check/flavor.md, A6 and A7). Each test name starts with the acceptance item it proves.

// Markers built from parts, so this file does not carry the markers `fsd check step` refuses.
const ONLY = 'it.' + 'only';
const IGNORE = '@ts-' + 'ignore';

const change = (path: string, status: string, added: string[] = [], removed: string[] = []): FileChange => ({
  path,
  status,
  added: added.map((text, index) => ({ line: index + 1, text })),
  removed,
});

describe('stepProblems', () => {
  it('A6 refuses a deleted test file', () => {
    assert.deepEqual(stepProblems([change('src/a.test.ts', 'D')], ''), [
      'src/a.test.ts: test file deleted (write "Test deleted: src/a.test.ts - <why>" in the message)',
    ]);
  });
  it('A6 accepts a deleted test file named in a "Test deleted:" line, and does not count its assertions', () => {
    const deleted = change('src/a.test.ts', 'D', [], ['assert.equal(1, 1);']);
    assert.deepEqual(stepProblems([deleted], 'feat: x\n\nTest deleted: src/a.test.ts - the command is gone'), []);
  });
  it('A6 refuses a skip or only marker added to a test, with its line', () => {
    const problems = stepProblems([change('test/x.mjs', 'M', ['ok', `${ONLY}('runs alone', () => {`])], '');
    assert.deepEqual(problems, [`test/x.mjs:2: test skipped or isolated: ${ONLY}('runs alone', () => {`]);
  });
  it('A6 ignores a skip marker outside a test file', () => {
    assert.deepEqual(stepProblems([change('src/a.ts', 'M', ['list.' + 'skip(1)'])], ''), []);
  });
  it('A6 refuses a suppression with no issue or link, in any file', () => {
    assert.deepEqual(stepProblems([change('src/a.ts', 'M', [`// ${IGNORE}`])], ''), [
      `src/a.ts:1: suppression without an issue or link: // ${IGNORE}`,
    ]);
  });
  it('A6 accepts a suppression with an issue or a link on its line', () => {
    const lines = [`// ${IGNORE} #395`, '// eslint-' + 'disable-next-line FSD-12', '# no' + 'qa https://x.dev/1'];
    assert.deepEqual(stepProblems([change('src/a.ts', 'M', lines)], ''), []);
  });
  it('A6 refuses fewer assertions added than removed across the test files', () => {
    const weaker = change('src/a.test.ts', 'M', ['assert.ok(x);'], ['assert.equal(x, 1); expect(y).toBe(2);']);
    assert.deepEqual(stepProblems([weaker], ''), ['test files: assertions dropped: 2 removed, 1 added']);
  });
  it('A7 accepts a test that moves to another file', () => {
    const from = change('src/a.test.ts', 'M', [], ["it('x', () => assert.equal(f(), 1));"]);
    const to = change('src/b.test.ts', 'A', ["it('x', () => assert.equal(f(), 1));"]);
    assert.deepEqual(stepProblems([from, to], ''), []);
  });
  it('A7 ignores the nook/ prefix it is given', () => {
    assert.deepEqual(stepProblems([change('app/nook/bench/t/x.test.md', 'D')], '', 'app/nook/'), []);
  });
});

describe('parseDiff', () => {
  it('A6 reads the status, the added lines with their numbers and the removed lines', () => {
    const status = 'M\tsrc/a.test.ts\nD\tsrc/b.test.ts\n';
    const patch = [
      'diff --git a/src/a.test.ts b/src/a.test.ts',
      '--- a/src/a.test.ts',
      '+++ b/src/a.test.ts',
      '@@ -3,1 +3,2 @@',
      '-old',
      '+new',
      '+++ starts with two plus signs',
      'diff --git a/src/b.test.ts b/src/b.test.ts',
      '--- a/src/b.test.ts',
      '+++ /dev/null',
      '@@ -1 +0,0 @@',
      '-gone',
    ].join('\n');
    assert.deepEqual(parseDiff(status, patch), [
      {
        path: 'src/a.test.ts',
        status: 'M',
        added: [
          { line: 3, text: 'new' },
          { line: 4, text: '++ starts with two plus signs' },
        ],
        removed: ['old'],
      },
      { path: 'src/b.test.ts', status: 'D', added: [], removed: ['gone'] },
    ]);
  });
  it('A6 numbers every line of an untracked file', () => {
    assert.deepEqual(untrackedChange('t/x.test.ts', 'a\nb\n').added, [
      { line: 1, text: 'a' },
      { line: 2, text: 'b' },
    ]);
  });
});
