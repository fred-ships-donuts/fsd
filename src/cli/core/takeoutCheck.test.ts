import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { approvedLine, placeApproval } from './approval.js';
import { takeoutProblems, type TakeoutFiles, type TakeoutGit } from './takeoutCheck.js';

// The rules of `fsd check takeout` (docs/spec/check-takeout/flavor.md). Each test name starts with the acceptance item it
// proves.

const SHA = 'abc1234def5678abc1234def5678abc1234def56';
const FIX = '9f9f9f9aaaabbbbccccddddeeeeffff00001111';

// The Flavor and the Prep approved by `fsd approve`: the line carries the sha of the file.
const approved = (text: string, words: string): string => placeApproval(text, approvedLine('2026-12-20', words)).text;

const FILES: TakeoutFiles = {
  flavor: approved(
    '# F\n\n## Acceptance\n\n### A1 One\n\nWHEN x THEN it SHALL exit 0.\n\n### A2 Two\n\nIF y THEN it SHALL exit 1.\n',
    'go ahead',
  ),
  plan: approved('---\ntitle: X\n---\n\n# X\n', 'ok, build it'),
  proofs:
    '# x proofs\n\n**HEAD**: abc1234\n**Tree**: clean\n**Result**: 2 pass, 0 fail\n**Shell**: /bin/sh\n\n' +
    '| Item | Proof | Result |\n| --- | --- | --- |\n| A1 | `run unit / A1` | pass |\n| A2 | `run unit / A2` | pass |\n\n' +
    '## Output\n\n`npm test` - exit 0\n\n```\n| A3 | x | fail |\n```\n',
  taste: '# Taste\n\n## Findings\n\nNone - probed an empty report.\n',
};

const GIT: TakeoutGit = {
  lastCode: SHA,
  dirty: [],
  resolve: (ref) => (SHA.startsWith(ref) ? SHA : FIX.startsWith(ref) ? FIX : null),
};

const messages = (files: Partial<TakeoutFiles> = {}, git: Partial<TakeoutGit> = {}): string[] =>
  takeoutProblems('x', { ...FILES, ...files }, { ...GIT, ...git }).map((problem) =>
    [problem.file, problem.line, problem.message].filter((part) => part !== undefined).join(':'),
  );

const findings = (row: string): string =>
  `# Taste\n\n## Findings\n\n| Finding | Probe | Fix | Closed |\n| --- | --- | --- | --- |\n${row}\n`;

describe('fsd check takeout rules', () => {
  it('A1 a finished delivery has no problem, and a fenced row in the outputs does not count', () => {
    assert.deepEqual(messages(), []);
  });

  it('A2 a Flavor or a Prep with no approval is refused', () => {
    assert.deepEqual(messages({ flavor: FILES.flavor.replace(/\*\*Approved\*\*.*\n/, '') }), [
      "flavor.md:the Flavor is not approved (run: present the Flavor and write **Approved** with the user's words)",
    ]);
    assert.deepEqual(messages({ plan: FILES.plan.replace('user: "ok, build it"', 'ok') }), [
      "prep.md:the Prep is not approved (run: present the Prep and write **Approved** with the user's words)",
    ]);
  });

  it('A3 proofs written before the last code commit are refused', () => {
    assert.deepEqual(messages({}, { lastCode: FIX }), [
      'proofs.md:written at abc1234, code changed since at 9f9f9f9 (run: fsd check taste x)',
    ]);
    assert.deepEqual(messages({ proofs: FILES.proofs.replace('abc1234', 'none') }), [
      'proofs.md:no HEAD (run: commit, then fsd check taste x)',
    ]);
  });

  it('A4 a row that is not pass, a Flavor item with no row and a dirty tree are refused', () => {
    const red = FILES.proofs.replace(
      '| A2 | `run unit / A2` | pass |',
      '| Build | `npm run lint` | **fail - exit 2** |',
    );
    assert.deepEqual(messages({ proofs: red.replace('**Tree**: clean', '**Tree**: dirty - src/a.ts') }), [
      'proofs.md:the tree was dirty',
      'proofs.md:Build: fail - exit 2',
      'proofs.md:A2: no row (run: fsd check taste x)',
    ]);
    assert.deepEqual(messages({}, { dirty: ['src/a.ts'] }), [
      'tree dirty: src/a.ts (run: commit, then fsd check taste x)',
    ]);
  });

  it('A5 a finding is closed by a commit git knows or by the user quoted, never by anything else', () => {
    assert.deepEqual(messages({ taste: findings('| leaves a file | ran it | refuse first | `9f9f9f9` |') }), []);
    assert.deepEqual(
      messages({ taste: findings('| leaves a file | ran it | refuse first | user: "known limit" |') }),
      [],
    );
    assert.deepEqual(messages({ taste: findings('| leaves a file | ran it | refuse first |  |') }), [
      'taste.md:7:finding not closed: leaves a file',
    ]);
    assert.deepEqual(messages({ taste: findings('| leaves a file | ran it | refuse first | later |') }), [
      "taste.md:7:closed by neither a commit nor the user's words",
    ]);
    assert.deepEqual(messages({ taste: findings('| leaves a file | ran it | refuse first | 1234567 |') }), [
      "taste.md:7:closed by neither a commit nor the user's words",
    ]);
  });

  it('A5 Findings must exist and hold rows or None with the probes', () => {
    assert.deepEqual(messages({ taste: '# Taste\n\n## Failures\n\nNone.\n' }), [
      'taste.md:missing section: ## Findings',
    ]);
    assert.deepEqual(messages({ taste: '# Taste\n\n## Findings\n\nNone.\n' }), [
      'taste.md:3:## Findings: no rows and no None - <the probes run>',
    ]);
  });
});
