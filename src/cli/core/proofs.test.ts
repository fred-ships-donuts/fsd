import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  commandsToRun,
  judgeProofs,
  parseItems,
  parseProofs,
  renderProofs,
  sees,
  type CommandResult,
} from './proofs.js';

// `fsd check taste` rules (docs/spec/check/flavor.md, A1 to A3). Each test name starts with the acceptance item it proves.

const flavor = [
  '# Login',
  '## Acceptance',
  '### A1 rejects an empty title',
  '### A2 keeps CRLF',
  '```',
  '### A9 an example inside a fence',
  '```',
].join('\n');

const plan = (proofs: string): string => `# Login\n\n## Proofs\n\n${proofs}\n\n## Out of scope\n\nA3: not a proof\n`;

const judge = (proofs: string, results: Record<string, CommandResult>) => {
  const section = parseProofs(plan(proofs));
  return judgeProofs(parseItems(flavor), section, new Map(Object.entries(results)));
};

const green = (output: string): CommandResult => ({ code: 0, output });

describe('parseItems and parseProofs', () => {
  it('A1 reads the A<n> headings of the Flavor outside fences, and the Proofs section only', () => {
    assert.deepEqual(parseItems(flavor), ['A1', 'A2']);
    const section = parseProofs(plan('Run unit: `npm test`\n- A1: run unit | ✔ A1\nA2: `./e2e.sh`'));
    assert.deepEqual([...section.runs], [['unit', 'npm test']]);
    assert.deepEqual(section.proofs, [
      { item: 'A1', proof: 'run unit | ✔ A1' },
      { item: 'A2', proof: '`./e2e.sh`' },
    ]);
  });
  it('A1 runs each command once, only for the Flavor items', () => {
    const section = parseProofs(
      plan('Run unit: `npm test`\nA1: run unit | x\nA2: run unit | y\nA2: `./e2e.sh`\nA7: `rm -rf x`'),
    );
    assert.deepEqual(commandsToRun(section, ['A1', 'A2']), ['npm test', './e2e.sh']);
  });
});

describe('sees', () => {
  it('A1 finds the words in order on one line, with anything between them', () => {
    assert.equal(sees('ok\n✔ A1 rejects an empty title (2ms)', '✔ A1 rejects'), true);
    assert.equal(sees('✔ A1\nrejects', '✔ A1 rejects'), false);
    assert.equal(sees('rejects ✔ A1', '✔ A1 rejects'), false);
    assert.equal(sees('anything', '   '), false);
  });
});

describe('judgeProofs', () => {
  it('A1 passes an item when the expected line is in the output of a green run', () => {
    const rows = judge('Run unit: `npm test`\nA1: run unit | ✔ A1\nA2: run unit | ✔ A2', {
      'npm test': green('✔ A1 rejects\n✔ A2 keeps'),
    });
    assert.deepEqual(
      rows.map((row) => row.result),
      ['pass', 'pass'],
    );
  });
  it('A2 a green run without the line is "no test ran"; a red one is "fail" plus a row for the run', () => {
    const rows = judge('Run unit: `npm test`\nA1: run unit | ✔ A1\nA2: run unit | ✔ A2', {
      'npm test': { code: 1, output: '✔ A1 rejects\n✖ A2 keeps' },
    });
    assert.deepEqual(rows, [
      { item: 'A1', proof: 'run unit | ✔ A1', result: 'pass' },
      { item: 'A2', proof: 'run unit | ✔ A2', result: 'fail' },
      { item: 'Run unit', proof: 'npm test', result: 'fail - exit 1' },
    ]);
    const quiet = judge('Run unit: `npm test -- --test-name-pattern=zzz`\nA1: run unit | ✔ A1\nA2: run unit | ✔ A2', {
      'npm test -- --test-name-pattern=zzz': green('tests 0'),
    });
    assert.deepEqual(
      quiet.map((row) => row.result),
      ['no test ran', 'no test ran'],
    );
  });
  it('A2 a lone command passes only with exit 0', () => {
    const rows = judge('A1: `./ok.sh`\nA2: `./bad.sh`', { './ok.sh': green(''), './bad.sh': { code: 2, output: '' } });
    assert.deepEqual(
      rows.map((row) => row.result),
      ['pass', 'fail'],
    );
  });
  it('A3 reports "no proof", "unknown item" and "no such run"', () => {
    const rows = judge('A1: run e2e | ✔ A1\nA5: `./x.sh`', {});
    assert.deepEqual(rows, [
      { item: 'A1', proof: 'run e2e | ✔ A1', result: 'no such run' },
      { item: 'A2', proof: '(none)', result: 'no proof' },
      { item: 'A5', proof: '`./x.sh`', result: 'unknown item' },
    ]);
  });
});

describe('renderProofs', () => {
  it('A1 writes HEAD, the tree, the result, one row per proof and the output tail', () => {
    const text = renderProofs({
      donut: 'login',
      head: 'abc1234',
      dirty: [],
      rows: [{ item: 'A1', proof: 'run unit | ✔ A1', result: 'pass' }],
      outputs: [{ command: 'npm test', result: green('```\n✔ A1') }],
    });
    assert.match(
      text,
      /^# login proofs\n\n\*\*HEAD\*\*: abc1234\n\*\*Tree\*\*: clean\n\*\*Result\*\*: 1 pass, 0 fail\n/,
    );
    assert.match(text, /\| A1 \| `run unit \/ ✔ A1` \| pass \|/);
    assert.match(text, /`npm test` - exit 0\n\n```\n'''\n✔ A1\n```\n$/);
  });
});
