import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { tempEnv, type TempEnv, writeProjectFile } from '../engine/testkit.js';
import { checkFlavorCommand } from './check.js';
import type { Io } from './io.js';

// `fsd check flavor` on a Flavor in a temporary project, and the skill and templates that drive it
// (docs/spec/check-flavor/flavor.md). Each test name starts with the acceptance item it proves.

const repo = join(import.meta.dirname, '..', '..', '..');
const shipped = (file: string): string => readFileSync(join(repo, file), 'utf8');

let t: TempEnv;
let out: string[];
let err: string[];
const io: Io = { out: (line) => out.push(line), err: (line) => err.push(line) };

const write = (rel: string, text: string): void => writeProjectFile(t.env.cwd, rel, text);
const check = (name = 'export-report'): number => checkFlavorCommand(name, { io, env: t.env });

beforeEach(() => {
  t = tempEnv();
  out = [];
  err = [];
});
afterEach(() => t.cleanup());

describe('fsd check flavor', () => {
  it('A8 the shipped example passes with flavor check: ok', () => {
    write('bakery/bench/export-report/flavor.md', shipped('src/skills/fsd-flavor/templates/flavor.example.md'));
    assert.equal(check(), 0);
    assert.deepEqual(out, ['flavor check: ok']);
    assert.deepEqual(err, []);
  });

  it('A10 the command reads the cited file from the project root and fails on a value that is not there', () => {
    const example = shipped('src/skills/fsd-flavor/templates/flavor.example.md');
    const external =
      '## External behavior\n\n| Behavior | Verified by | Evidence |\n| --- | --- | --- |\n' +
      '| the timer key is `call.fireMin` | doc | config/timing.json:2 |\n';
    const flavorText = example.replace(/## External behavior\n[\s\S]*?(?=\n## )/, external);
    assert.notEqual(flavorText, example);
    write('bakery/bench/export-report/flavor.md', flavorText);
    write('config/timing.json', '{\n  "message.prepMin": 5\n}\n');
    assert.equal(check(), 1);
    assert.match(
      [...out, ...err].join('\n'),
      /flavor\.md:\d+: external behavior: `call\.fireMin` is not at config\/timing\.json:2/,
    );
    out = [];
    write('config/timing.json', '{\n  "call.fireMin": 5\n}\n');
    assert.equal(check(), 0);
    assert.deepEqual(out, ['flavor check: ok']);
  });

  it(
    'A10 a link out of the project is outside it, and a FIFO is not read',
    { skip: process.platform === 'win32' },
    () => {
      const example = shipped('src/skills/fsd-flavor/templates/flavor.example.md');
      const withRow = (row: string): string =>
        example.replace(
          /## External behavior\n[\s\S]*?(?=\n## )/,
          `## External behavior\n\n| Behavior | Verified by | Evidence |\n| --- | --- | --- |\n${row}\n`,
        );
      const outside = join(t.env.home, 'outside.txt');
      writeFileSync(outside, 'secret-token-abc\n');
      mkdirSync(join(t.env.cwd, 'sub'), { recursive: true });
      symlinkSync(outside, join(t.env.cwd, 'sub', 'link.txt'));
      write('bakery/bench/export-report/flavor.md', withRow('| token `secret-token-abc` | doc | sub/link.txt:1 |'));
      assert.equal(check(), 1);
      assert.match([...out, ...err].join('\n'), /external behavior: sub\/link\.txt is outside the project/);
      out = [];
      err = [];
      execFileSync('mkfifo', [join(t.env.cwd, 'sub', 'pipe.txt')]);
      write('bakery/bench/export-report/flavor.md', withRow('| x | doc | sub/pipe.txt:1 |'));
      assert.equal(check(), 1);
      assert.match([...out, ...err].join('\n'), /external behavior: sub\/pipe\.txt not found/);
    },
  );

  it('A8 the skill runs fsd check flavor before presenting, and docs/templates holds the same Flavor templates', () => {
    const skill = shipped('src/skills/fsd-flavor/SKILL.md');
    assert.match(skill, /Run `fsd check flavor <donut>`/);
    assert.ok(skill.indexOf('fsd check flavor <donut>') < skill.indexOf('Present and stop for approval'));
    assert.equal(shipped('docs/templates/flavor.md'), shipped('src/skills/fsd-flavor/templates/flavor.md'));
    assert.equal(
      shipped('docs/templates/examples/flavor.md'),
      shipped('src/skills/fsd-flavor/templates/flavor.example.md'),
    );
  });

  it('A1 prints one line per problem and the count; exit 1', () => {
    write('bakery/bench/export-report/flavor.md', '# Flavor: x\n\n## Acceptance\n\n### A1 x\n\nIt works.\n');
    assert.equal(check(), 1);
    assert.deepEqual(out, []);
    assert.ok(err.includes('flavor.md: missing section: ## Behavior'));
    assert.ok(err.includes('flavor.md:5: A1: no SHALL in the criterion'));
    assert.equal(err.at(-1), `flavor check: ${err.length - 1} problem(s)`);
  });

  it('A3 warnings alone keep exit 0 and still print', () => {
    const text = shipped('src/skills/fsd-flavor/templates/flavor.example.md').replace(
      'WHEN the analyst runs `report export sales` THEN the CLI SHALL',
      'Running `report export sales` SHALL',
    );
    write('bakery/bench/export-report/flavor.md', text);
    assert.equal(check(), 0);
    assert.equal(err.length, 1);
    assert.match(err[0]!, /^warning: flavor\.md:\d+: A1: no EARS keyword$/);
    assert.deepEqual(out, ['flavor check: ok']);
  });

  it('A9 a name that is not a slug, or a missing Flavor, exits 1 with the message', () => {
    assert.equal(check('Bad_Name'), 1);
    assert.deepEqual(err, ['invalid donut name: Bad_Name']);
    err = [];
    write('bakery/bench/export-report/donut.yaml', 'title: Export report\nstatus: planning\n');
    assert.equal(check(), 1);
    assert.deepEqual(err, ['no Flavor at bakery/bench/export-report/flavor.md (run: write the Flavor first)']);
  });
});
