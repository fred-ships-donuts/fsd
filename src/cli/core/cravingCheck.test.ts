import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { cravingProblems, NO_VERDICT } from './cravingCheck.js';

// The rules of `fsd check craving` (docs/spec/check-craving/flavor.md). Each test name starts with the acceptance item
// it proves.

const VERDICT = '**Verdict**: build - worth it - user: "go ahead"\n';

const PARTS = {
  problem: '## Problem\n\nIt hurts.\n',
  who: '## Who\n\nAnalysts.\n',
  evidence: '## Evidence\n\n- 14 summaries a week - source: the team lead\n',
  expected: '## Expected result\n\nA CSV with one command.\n',
  success: '## Success\n\nWorked if: 0 summaries by hand 4 weeks after the release.\n',
  out: '## Out of scope\n\nPDF.\n',
};
type Part = keyof typeof PARTS;

const craving = (over: Partial<Record<Part, string>> = {}, verdict = VERDICT): string =>
  `# Craving: x\n\n- Source: none (start of the chain)\n\n${verdict}\n` +
  (Object.keys(PARTS) as Part[]).map((part) => over[part] ?? PARTS[part]).join('\n');

const messages = (text: string): string[] =>
  cravingProblems(text).map((problem) => `${problem.warning ? 'warning: ' : ''}${problem.message}`);

describe('fsd check craving rules', () => {
  it('A1 a complete Craving passes, and each missing section is named', () => {
    assert.deepEqual(cravingProblems(craving()), []);
    assert.deepEqual(messages(craving({ evidence: '', success: '' })), [
      'missing section: ## Evidence',
      'missing section: ## Success',
    ]);
  });

  it('A1 a section inside a fenced block does not count', () => {
    assert.deepEqual(messages(craving({ out: '```\n## Out of scope\n```\n' })), ['missing section: ## Out of scope']);
  });

  it('A2 each Evidence line needs a number and a source; Unmeasured - … stands for none', () => {
    const bad = '## Evidence\n\n- many summaries - source: the lead\n- 14 summaries a week\n- 3 tickets - source:\n';
    const problems = cravingProblems(craving({ evidence: bad }));
    assert.deepEqual(
      problems.map((problem) => [problem.line, problem.message]),
      [
        [17, 'evidence: no number and source'],
        [18, 'evidence: no number and source'],
        [19, 'evidence: no number and source'],
      ],
    );
    assert.deepEqual(messages(craving({ evidence: '## Evidence\n\nUnmeasured - nobody counts them\n' })), []);
    assert.deepEqual(messages(craving({ evidence: '## Evidence\n\nNone\n' })), [
      '## Evidence: no number and no Unmeasured - <what people said instead>',
    ]);
  });

  it('A3 Success needs a Worked if line with a number', () => {
    assert.deepEqual(messages(craving({ success: '## Success\n\nAnalysts are happier.\n' })), [
      '## Success: no Worked if line',
    ]);
    assert.deepEqual(messages(craving({ success: '## Success\n\nWorked if: analysts are happier.\n' })), [
      '## Success: Worked if has no number',
    ]);
    assert.deepEqual(messages(craving({ success: '## Success\n\n- Worked if: 2 hours saved a week by March.\n' })), []);
  });

  it('A3 a declined verdict takes None - <why> under Success, and a build verdict does not', () => {
    const none = { success: '## Success\n\nNone - declined\n' };
    for (const verdict of ['not now', 'do not build']) {
      assert.deepEqual(
        messages(craving(none, `**Verdict**: ${verdict} - after the API - user: "later"\n`)),
        [],
        verdict,
      );
    }
    assert.deepEqual(messages(craving(none)), ['## Success: no Worked if line']);
  });

  it('A4 a malformed verdict is refused, and a missing one only warns', () => {
    for (const verdict of [
      '**Verdict**: build\n',
      '**Verdict**: maybe - unsure - user: "hm, ok"\n',
      '**Verdict**: build - worth it - I decided\n',
      '**Verdict**: smaller - only CSV - user: ""\n',
    ]) {
      assert.deepEqual(messages(craving({}, verdict)), ['malformed **Verdict** line'], verdict);
    }
    assert.deepEqual(messages(craving({}, '**Verdict**: smaller - CSV only - user: "only the CSV"\n')), []);
    assert.deepEqual(messages(craving({}, '')), [`warning: ${NO_VERDICT}`]);
  });
});
