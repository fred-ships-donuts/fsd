import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { riseProblems } from './riseCheck.js';
import { FLAVOR_NOT_APPROVED } from './trayCheck.js';

// The rules of `fsd check rise` (docs/spec/check-rise/flavor.md). Each test name starts with the acceptance item it
// proves.

const FLAVOR =
  '# Flavor: x\n\n**Approved**: 2026-12-20 - user: "go ahead"\n\n## Must never\n\n' +
  '| # | Must never | Criterion |\n| --- | --- | --- |\n| N1 | a file is left behind | A1 |\n| N2 | data is lost | A1 |\n\n' +
  '## Acceptance\n\n### A1 One\n\nWHEN x THEN the CLI SHALL exit 0.\n';

const PARTS = {
  feasible: '## Feasible\n\nYes: nothing new.\n',
  risks: '## Risks\n\n- A big file: stream it.\n',
  mustNever:
    '## Must never\n\n| # | Mechanism |\n| --- | --- |\n| N1 | count before open (`x.ts`) |\n| N2 | atomic rename (`fs.ts`) |\n',
  landing:
    '## Landing\n\n| Decision | Why it is one-way | How it lands |\n| --- | --- | --- |\n| column order | read by position | header row |\n',
  discarded: '## Discarded alternatives\n\nNone - one way only.\n',
  coldRead:
    '## Cold read\n\n| Finding | Evidence | Resolution |\n| --- | --- | --- |\n| no folder check | flavor.md#inputs | fixed - A1 covers it |\n',
  open: '## Open questions\n\nNone.\n',
};
type Part = keyof typeof PARTS;

const rise = (over: Partial<Record<Part, string>> = {}): string =>
  '# Rise: x\n\n- Source: flavor.md#acceptance — x\n\n' +
  (Object.keys(PARTS) as Part[]).map((part) => over[part] ?? PARTS[part]).join('\n');

const messages = (text: string, flavor = FLAVOR): string[] =>
  riseProblems(text, flavor).map((problem) => `${problem.warning ? 'warning: ' : ''}${problem.message}`);

describe('fsd check rise rules', () => {
  it('A1 a complete Rise passes, and each missing section is named', () => {
    assert.deepEqual(riseProblems(rise(), FLAVOR), []);
    assert.deepEqual(messages(rise({ landing: '', coldRead: '' })), [
      'missing section: ## Landing',
      'missing section: ## Cold read',
    ]);
  });

  it('A1 a section inside a fenced block does not count', () => {
    assert.deepEqual(messages(rise({ open: '```\n## Open questions\n```\n' })), ['missing section: ## Open questions']);
  });

  it('A2 a Flavor with no approval, or a malformed one, stops the check with one problem', () => {
    const unapproved = FLAVOR.replace(/\*\*Approved\*\*.*\n/, '');
    assert.deepEqual(messages(rise({ landing: '' }), unapproved), [FLAVOR_NOT_APPROVED]);
    const malformed = FLAVOR.replace('user: "go ahead"', 'ok');
    assert.deepEqual(messages(rise(), malformed), [FLAVOR_NOT_APPROVED]);
  });

  it('A3 Feasible starts with Yes, Yes with changes or No', () => {
    for (const verdict of ['Yes: fine.', 'Yes with changes: sort the rows.', 'No - the API has no such call.', 'no.']) {
      assert.deepEqual(messages(rise({ feasible: `## Feasible\n\n${verdict}\n` })), [], verdict);
    }
    const problems = riseProblems(rise({ feasible: '## Feasible\n\nMaybe, it depends.\n' }), FLAVOR);
    assert.deepEqual(
      problems.map((problem) => problem.message),
      ['## Feasible: does not start with Yes, Yes with changes or No'],
    );
    assert.equal(problems[0]!.line, 7);
    assert.deepEqual(messages(rise({ feasible: '## Feasible\n\n' })), [
      '## Feasible: does not start with Yes, Yes with changes or No',
    ]);
  });

  it('A4 each Flavor N<k> needs a mechanism, and a row the Flavor lacks is refused', () => {
    const missing = '## Must never\n\n| # | Mechanism |\n| --- | --- |\n| N1 | count before open |\n';
    assert.deepEqual(messages(rise({ mustNever: missing })), ['N2: no mechanism']);
    const empty =
      '## Must never\n\n| # | Mechanism |\n| --- | --- |\n| N1 |  |\n| N2 | <what prevents it, and where> |\n| N3 | x |\n';
    assert.deepEqual(messages(rise({ mustNever: empty })), [
      'N1: no mechanism',
      'N2: no mechanism',
      'N3: not in the Flavor',
    ]);
  });

  it('A4 a Flavor with no Must never rows takes None - <why>, and an empty section is refused', () => {
    const none = FLAVOR.replace(/\| # \|[\s\S]*?\| N2 .*\n/, 'None - user: "nothing can break"\n');
    assert.deepEqual(messages(rise({ mustNever: '## Must never\n\nNone - the Flavor has no Must never\n' }), none), []);
    assert.deepEqual(messages(rise({ mustNever: '## Must never\n\nNone\n' }), none), [
      '## Must never: no rows and no None - <why>',
    ]);
  });

  it('A5 a Landing row with an empty cell, or no rows and no None - <why>, is refused', () => {
    const gap =
      '## Landing\n\n| Decision | Why it is one-way | How it lands |\n| --- | --- | --- |\n| column order |  |  |\n';
    assert.deepEqual(messages(rise({ landing: gap })), [
      'landing "column order": Why it is one-way is empty',
      'landing "column order": How it lands is empty',
    ]);
    assert.deepEqual(messages(rise({ landing: '## Landing\n\nNone - nothing ships outside the repo\n' })), []);
    assert.deepEqual(messages(rise({ landing: '## Landing\n\nNone\n' })), ['## Landing: no rows and no None - <why>']);
  });

  it('A6 a cold-read finding with no evidence or no resolution is refused', () => {
    const open =
      '## Cold read\n\n| Finding | Evidence | Resolution |\n| --- | --- | --- |\n' +
      '| a | x.ts:3 |  |\n| b |  | contested - x.ts:9 |\n| c | y.md | escalated - user: "keep it" |\n' +
      '| d | z.ts:1 | escalated - I decided |\n| e | z.ts:2 | wontfix |\n';
    assert.deepEqual(messages(rise({ coldRead: open })), [
      'cold read "a": open',
      'cold read "b": no evidence',
      'cold read "d": open',
      'cold read "e": open',
    ]);
  });

  it('A6 None - <probed> passes, not run - <why> warns, and an empty section is refused', () => {
    assert.deepEqual(messages(rise({ coldRead: '## Cold read\n\nNone - probed the export path\n' })), []);
    const notRun = riseProblems(rise({ coldRead: '## Cold read\n\nnot run - no sub-agent\n' }), FLAVOR);
    assert.deepEqual(notRun, [{ line: 32, message: 'the cold read did not run: no sub-agent', warning: true }]);
    assert.deepEqual(messages(rise({ coldRead: '## Cold read\n\nNone\n' })), [
      '## Cold read: no rows, no None - <what the reader probed>, no not run - <why>',
    ]);
  });
});
