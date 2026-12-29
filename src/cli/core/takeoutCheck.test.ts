import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { approvedLine, placeApproval } from './approval.js';
import { takeoutProblems, type TakeoutCode, type TakeoutFiles } from './takeoutCheck.js';

// The rules of `fsd check takeout` (docs/spec/check-takeout/flavor.md). Each test name starts with the acceptance item it
// proves.

const ID = 'abc123def456';

// The Flavor and the Prep approved by `fsd approve`: the line carries the sha of the file.
const approved = (text: string): string => placeApproval(text, approvedLine('2026-12-20')).text;

const FILES: TakeoutFiles = {
  flavor: approved(
    '# F\n\n## Acceptance\n\n### A1 One\n\nWHEN x THEN it SHALL exit 0.\n\n### A2 Two\n\nIF y THEN it SHALL exit 1.\n',
  ),
  plan: approved('---\ntitle: X\n---\n\n# X\n'),
  proofs:
    '# x proofs\n\n**Code**: abc123def456\n**Result**: 2 pass, 0 fail\n**Shell**: /bin/sh\n\n' +
    '| Item | Proof | Result |\n| --- | --- | --- |\n| A1 | `run unit / A1` | pass |\n| A2 | `run unit / A2` | pass |\n\n' +
    '## Output\n\n`npm test` - exit 0\n\n```\n| A3 | x | fail |\n```\n',
  taste:
    '# Taste\n\n## Checked\n\n`proofs.md` with `Code` abc123def456.\n\n## Findings\n\nNone - probed an empty report.\n',
};

const CODE: TakeoutCode = { id: ID, hasTest: (name) => name === 'A2 refuses first' };

const messages = (files: Partial<TakeoutFiles> = {}, code: Partial<TakeoutCode> = {}): string[] =>
  takeoutProblems('x', { ...FILES, ...files }, { ...CODE, ...code }).map((problem) =>
    [problem.file, problem.line, problem.message].filter((part) => part !== undefined).join(':'),
  );

const findings = (row: string): string =>
  `# Taste\n\n## Checked\n\n${ID}\n\n## Findings\n\n| Finding | Probe | Fix | Closed |\n| --- | --- | --- | --- |\n${row}\n`;

describe('fsd check takeout rules', () => {
  it('A1 a finished delivery has no problem, and a fenced row in the outputs does not count', () => {
    assert.deepEqual(messages(), []);
  });

  it('A2 a Flavor or a Prep with no approval is refused', () => {
    assert.deepEqual(messages({ flavor: FILES.flavor.replace(/\*\*Approved\*\*.*\n/, '') }), [
      'flavor.md:not closed (call the skill fsd-flavor, then fsd approve flavor x)',
    ]);
    assert.deepEqual(messages({ plan: FILES.plan.replace('2026-12-20', 'ok') }), [
      'prep.md:not closed (call the skill fsd-prep, then fsd approve prep x)',
    ]);
  });

  it('A3 proofs of another code, or with no code id, are refused', () => {
    const old = ['proofs.md:the code changed after the proofs (call the skill fsd-taste, then fsd check taste x)'];
    assert.deepEqual(messages({}, { id: '9f9f9f9aaaab' }), old);
    assert.deepEqual(messages({ proofs: FILES.proofs.replace(ID, 'none') }), [
      ...old,
      'taste.md:it does not cite the Code of proofs.md (call the skill fsd-taste)',
    ]);
    assert.deepEqual(messages({ proofs: FILES.proofs.replace('**Code**', '**HEAD**') }), old);
  });

  it('A4 a row that is not pass, and a Flavor item with no row are refused', () => {
    const red = FILES.proofs.replace(
      '| A2 | `run unit / A2` | pass |',
      '| Build | `npm run lint` | **fail - exit 2** |',
    );
    assert.deepEqual(messages({ proofs: red }), [
      'proofs.md:Build: fail - exit 2 (call the skill fsd-fry)',
      'proofs.md:A2: no row (call the skill fsd-taste, then fsd check taste x)',
    ]);
  });

  it('A5 a finding is closed by a test that exists or by the user who accepts it, never by anything else', () => {
    assert.deepEqual(
      messages({ taste: findings('| leaves a file | ran it | refuse first | `fixed - A2 refuses first` |') }),
      [],
    );
    assert.deepEqual(
      messages({ taste: findings('| leaves a file | ran it | refuse first | user: "known limit" |') }),
      [],
    );
    assert.deepEqual(
      messages({ taste: findings('| leaves a file | ran it | refuse first | accepted - known limit |') }),
      [],
    );
    assert.deepEqual(messages({ taste: findings('| leaves a file | ran it | refuse first |  |') }), [
      'taste.md:11:finding not closed: leaves a file',
    ]);
    assert.deepEqual(messages({ taste: findings('| leaves a file | ran it | refuse first | later |') }), [
      'taste.md:11:closed by neither a fix with its test nor `accepted - <why>`',
    ]);
    assert.deepEqual(
      messages({ taste: findings('| leaves a file | ran it | refuse first | fixed - A2 not there |') }),
      ['taste.md:11:closed by neither a fix with its test nor `accepted - <why>`'],
    );
  });

  it('A5 Findings must exist and hold rows or None with the probes', () => {
    assert.deepEqual(messages({ taste: '# Taste\n\n## Checked\n\nabc123def456\n\n## Failures\n\nNone.\n' }), [
      'taste.md:missing section: ## Findings',
    ]);
    assert.deepEqual(messages({ taste: '# Taste\n\n## Checked\n\nabc123def456\n\n## Findings\n\nNone.\n' }), [
      'taste.md:7:## Findings: no rows and no None - <the probes run>',
    ]);
  });
});
