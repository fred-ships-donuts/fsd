import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { flavorProblems } from './flavorCheck.js';

// The rules of `fsd check flavor` (docs/spec/check-flavor/flavor.md). Each test name starts with the acceptance item
// it proves.

const SECTIONS = {
  behavior: '## Behavior\n\nIt exports.\n',
  inputs: '## Inputs\n\nNone\n',
  outputs: '## Outputs and messages\n\n`ok`, exit 0.\n',
  never: '## Must never\n\n| # | Must never | Criterion |\n| --- | --- | --- |\n| N1 | an empty file | A1 |\n',
  external: '## External behavior\n\nNone - local only.\n',
  assumptions:
    '## Assumptions\n\n| Assumption | Chosen default | Rationale | Confirmed? |\n| --- | --- | --- | --- |\n' +
    '| overwrite | yes | delegated | y - Q1 delegated |\n\n**Open questions:** none - all resolved.\n',
  answers: '## Answers\n\n- Q1 overwrite: "you decide" - Assumptions\n',
  acceptance: '## Acceptance\n\n### A1 Export works\n\nWHEN the user exports THEN the CLI SHALL exit 0.\n',
};
type Part = keyof typeof SECTIONS;

const flavor = (over: Partial<Record<Part, string>> = {}, head = ''): string =>
  `# Flavor: x\n\n- Source: craving.md#expected-result — x\n${head}\n` +
  (Object.keys(SECTIONS) as Part[]).map((part) => over[part] ?? SECTIONS[part]).join('\n');

const errors = (text: string): string[] =>
  flavorProblems(text)
    .filter((problem) => !problem.warning)
    .map((problem) => problem.message);
const warnings = (text: string): string[] =>
  flavorProblems(text)
    .filter((problem) => problem.warning)
    .map((problem) => problem.message);

describe('fsd check flavor rules', () => {
  it('A1 a complete Flavor passes, and each missing section is named', () => {
    assert.deepEqual(flavorProblems(flavor()), []);
    assert.deepEqual(errors(flavor({ inputs: '', never: '' })), [
      'missing section: ## Inputs',
      'missing section: ## Must never',
    ]);
  });

  it('A1 a section inside a fenced block does not count', () => {
    assert.deepEqual(errors(flavor({ inputs: '```\n## Inputs\n```\n' })), ['missing section: ## Inputs']);
  });

  it('A2 an item whose first paragraph has no SHALL is refused, with its line', () => {
    const text = flavor({ acceptance: '## Acceptance\n\n### A1 Export works\n\nThe export works.\n' });
    const [problem] = flavorProblems(text);
    assert.equal(problem?.message, 'A1: no SHALL in the criterion');
    assert.equal(text.split('\n')[(problem?.line ?? 0) - 1], '### A1 Export works');
  });

  it('A2 SHALL only in an example line does not count, and a duplicate id is refused', () => {
    const late = '## Acceptance\n\n### A1 Export works\n\nIt works.\n- WHEN x THEN it SHALL exit 0\n';
    assert.deepEqual(errors(flavor({ acceptance: late })), ['A1: no SHALL in the criterion']);
    const twice = `${SECTIONS.acceptance}\n### A1 Again\n\nWHEN y THEN the CLI SHALL exit 1.\n`;
    assert.deepEqual(errors(flavor({ acceptance: twice })), ['A1: duplicate id']);
  });

  it('A2 a Flavor with no acceptance item is refused', () => {
    const none = '## Acceptance\n\nNone\n';
    assert.ok(errors(flavor({ acceptance: none })).includes('no acceptance items'));
  });

  it('A3 a criterion with SHALL but no EARS keyword is only a warning', () => {
    const text = flavor({ acceptance: '## Acceptance\n\n### A1 Export works\n\nExporting SHALL exit 0.\n' });
    assert.deepEqual(errors(text), []);
    assert.deepEqual(warnings(text), ['A1: no EARS keyword']);
    for (const lead of ['WHILE x the CLI', 'WHERE x the CLI', 'IF x THEN the CLI', 'The CLI']) {
      const ok = flavor({ acceptance: `## Acceptance\n\n### A1 Works\n\n${lead} SHALL exit 0.\n` });
      assert.deepEqual(flavorProblems(ok), [], lead);
    }
  });

  it('A4 a Must never row that names no acceptance item of the Flavor is refused', () => {
    const never = '## Must never\n\n| # | Must never | Criterion |\n| --- | --- | --- |\n| N1 | harm | A9 |\n';
    assert.deepEqual(errors(flavor({ never })), ['N1: names no acceptance item']);
  });

  it('A4 Must never needs rows or None with the user quoted', () => {
    assert.deepEqual(errors(flavor({ never: '## Must never\n\nNone\n' })), [
      '## Must never: no rows and no None - user: "…"',
    ]);
    assert.deepEqual(errors(flavor({ never: '## Must never\n\nNone - user: "nothing can go wrong"\n' })), []);
  });

  it('A5 an External behavior row must say how it is known, with evidence', () => {
    const table = (row: string): string =>
      `## External behavior\n\n| Behavior | Verified by | Evidence |\n| --- | --- | --- |\n${row}\n`;
    assert.deepEqual(errors(flavor({ external: table('| sends mail | guess | x |') })), [
      'external behavior: unknown verified by "guess"',
    ]);
    assert.deepEqual(errors(flavor({ external: table('| sends mail | doc |  |') })), [
      'external behavior: no evidence',
    ]);
    assert.deepEqual(errors(flavor({ external: table('| sends mail | sandbox | 2026-12-20, saw the mail |') })), []);
    assert.deepEqual(errors(flavor({ external: '## External behavior\n\nNone\n' })), [
      '## External behavior: no rows and no None - <why>',
    ]);
  });

  it('A5 an assumed External behavior needs a blocks open question', () => {
    const external =
      '## External behavior\n\n| Behavior | Verified by | Evidence |\n| --- | --- | --- |\n| retries | assumed | Q2 |\n';
    assert.deepEqual(errors(flavor({ external })), ['external behavior: assumed with no blocks question']);
    const blocked = SECTIONS.assumptions.replace('none - all resolved.', 'Q2 does the API retry? blocks');
    assert.deepEqual(errors(flavor({ external, assumptions: blocked })), []);
  });

  it('A6 an assumption needs a default and a rationale, and n cannot sit beside open questions none', () => {
    const table = (row: string): string =>
      '## Assumptions\n\n| Assumption | Chosen default | Rationale | Confirmed? |\n| --- | --- | --- | --- |\n' +
      `${row}\n\n**Open questions:** none - all resolved.\n`;
    assert.deepEqual(errors(flavor({ assumptions: table('| a |  | why | y |') })), ['assumption "a": empty default']);
    assert.deepEqual(errors(flavor({ assumptions: table('| a | b |  | y |') })), ['assumption "a": empty rationale']);
    assert.deepEqual(errors(flavor({ assumptions: table('| a | b | why | n |') })), [
      'assumption not confirmed but open questions reads none',
    ]);
  });

  it('A6 a confirmed assumption needs a quoted reply, and each answer quotes and names what carries it', () => {
    const silent = '## Answers\n\nnone - no question was asked\n';
    assert.deepEqual(errors(flavor({ answers: silent })), [
      'assumption "overwrite": confirmed with no quoted reply under ## Answers',
    ]);
    assert.deepEqual(errors(flavor({ answers: '## Answers\n\n- Q1 overwrite: you decide - Assumptions\n' })), [
      'assumption "overwrite": confirmed with no quoted reply under ## Answers',
      'answer has no quoted reply',
    ]);
    assert.deepEqual(errors(flavor({ answers: '## Answers\n\n- Q1 overwrite: "use A1" - nothing\n' })), [
      'answer names nothing that carries it',
    ]);
    assert.deepEqual(errors(flavor({ answers: '## Answers\n\n' })), [
      'assumption "overwrite": confirmed with no quoted reply under ## Answers',
      '## Answers: no lines and no none - no question was asked',
    ]);
  });

  it('A6 a missing Open questions line is only a warning', () => {
    const text = flavor({ assumptions: SECTIONS.assumptions.replace(/\n\*\*Open questions:\*\*.*\n/, '\n') });
    assert.deepEqual(errors(text), []);
    assert.deepEqual(warnings(text), ['no **Open questions:** line']);
  });

  it('A7 a malformed approval is refused and a missing one is not', () => {
    assert.deepEqual(errors(flavor({}, '\n**Approved**: 2026-12-20 - user: "go ahead"\n')), []);
    assert.deepEqual(errors(flavor({}, '\n**Approved**: yes\n')), ['malformed **Approved** line']);
    assert.deepEqual(errors(flavor({}, '\n**Approved**: 2026-12-20 - looks good\n')), ['malformed **Approved** line']);
    assert.deepEqual(errors(flavor()), []);
  });
});
