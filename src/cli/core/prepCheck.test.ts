import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { FLAVOR_NOT_APPROVED, prepProblems } from './prepCheck.js';

// The rules of `fsd check prep` (docs/spec/check-prep/flavor.md). Each test name starts with the acceptance item it
// proves.

const FLAVOR =
  '# Flavor: x\n\n**Approved**: 2026-12-20 - user: "go ahead"\n\n## Acceptance\n\n' +
  '### A1 One\n\nWHEN x THEN the CLI SHALL exit 0.\n\n### A2 Two\n\nIF y THEN the CLI SHALL exit 1.\n';

const PARTS = {
  order: '## Delivery order\n\n### 1 First\n\nCloses: A1\nDo it.\n\n### 2 Second\n\nCloses: A2\nDo more.\n',
  proofs:
    '## Proofs\n\nRun unit: `npm test`\nBuild: `npm run build`; `npm test`\n\n' +
    'A1: run unit | ✔ A1 one\nA2: run unit | ✔ A2 two\n',
  files: '## Files touched\n\n- `src/x.ts` — new.\n',
  out: '## Out of scope\n\nNone\n',
};
type Part = keyof typeof PARTS;

const plan = (over: Partial<Record<Part, string>> = {}, head = ''): string =>
  `---\ntitle: X\nstatus: in_progress\n---\n\n# X\n${head}\n` +
  (Object.keys(PARTS) as Part[]).map((part) => over[part] ?? PARTS[part]).join('\n');

const messages = (text: string, flavor = FLAVOR): string[] =>
  prepProblems(text, flavor).map((problem) => problem.message);

describe('fsd check prep rules', () => {
  it('A1 a complete Prep passes, and each missing section is named', () => {
    assert.deepEqual(prepProblems(plan(), FLAVOR), []);
    assert.deepEqual(messages(plan({ files: '', out: '' })), [
      'missing section: ## Files touched',
      'missing section: ## Out of scope',
    ]);
  });

  it('A2 a Flavor with no approval, or a malformed one, stops the check with one problem', () => {
    const unapproved = FLAVOR.replace(/\*\*Approved\*\*.*\n/, '');
    assert.deepEqual(messages(plan({ files: '' }), unapproved), [FLAVOR_NOT_APPROVED]);
    assert.deepEqual(messages(plan(), FLAVOR.replace('user: "go ahead"', 'yes')), [FLAVOR_NOT_APPROVED]);
    const fenced = FLAVOR.replace(/(\*\*Approved\*\*.*\n)/, '```\n$1```\n');
    assert.deepEqual(messages(plan(), fenced), [FLAVOR_NOT_APPROVED]);
  });

  it('A3 a delivery item with no Closes line, an unknown id or a repeated number is refused with its line', () => {
    const order = '## Delivery order\n\n### 1 First\n\nDo it.\n\n### 1 Again\n\nCloses: A1, A2, A9\n';
    const text = plan({ order });
    const problems = prepProblems(text, FLAVOR);
    assert.deepEqual(
      problems.map((problem) => problem.message),
      ['1: no Closes line', '1: duplicate number', '1: closes A9, not in the Flavor'],
    );
    assert.equal(text.split('\n')[(problems[0]?.line ?? 0) - 1], '### 1 First');
    assert.equal(text.split('\n')[(problems[2]?.line ?? 0) - 1], 'Closes: A1, A2, A9');
  });

  it('A3 a Delivery order with no item is refused', () => {
    assert.ok(messages(plan({ order: '## Delivery order\n\nNone\n' })).includes('no delivery items'));
  });

  it('A4 a Flavor item no delivery item closes is refused', () => {
    const order = '## Delivery order\n\n### 1 First\n\nCloses: A1\nDo it.\n';
    assert.deepEqual(messages(plan({ order })), ['A2: closed by no delivery item']);
  });

  it('A5 Proofs need a Run line, a Build line and one proof per item', () => {
    assert.deepEqual(messages(plan({ proofs: '## Proofs\n\nA1: `true`\nA2: `true`\n' })), [
      'no Run line in ## Proofs',
      'no Build line in ## Proofs',
    ]);
    const missing = '## Proofs\n\nRun unit: `npm test`\nBuild: none - no build step\n\nA1: run unit | A1\n';
    assert.deepEqual(messages(plan({ proofs: missing })), ['A2: no proof in ## Proofs']);
  });

  it('A5 a proof of an unknown item or of a run that does not exist is refused', () => {
    const proofs =
      '## Proofs\n\nRun unit: `npm test`\nBuild: none - no build step\n\n' +
      'A1: run unit | A1\nA2: run e2e | A2\nA7: run unit | A7\n';
    assert.deepEqual(messages(plan({ proofs })), ['A2: no such run e2e', 'A7: proof of an item the Flavor lacks']);
  });

  it('A6 a malformed Prep approval is refused and a missing one is not', () => {
    assert.deepEqual(messages(plan({}, '\n**Approved**: 2026-12-20 - user: "ok, build it"\n')), []);
    assert.deepEqual(messages(plan({}, '\n**Approved**: ok\n')), ['malformed **Approved** line']);
  });
});
