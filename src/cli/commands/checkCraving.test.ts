import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { tempEnv, type TempEnv, writeProjectFile } from '../engine/testkit.js';
import { VERDICTS } from '../core/approval.js';
import { checkCravingCommand } from './check.js';
import type { Io } from './io.js';

// `fsd check craving` on a donut in a temporary project, and the skill and templates that drive it
// (docs/spec/check-craving/flavor.md). Each test name starts with the acceptance item it proves.

const repo = join(import.meta.dirname, '..', '..', '..');
const shipped = (file: string): string => readFileSync(join(repo, file), 'utf8');

let t: TempEnv;
let out: string[];
let err: string[];
const io: Io = { out: (line) => out.push(line), err: (line) => err.push(line) };

const write = (rel: string, text: string): void => writeProjectFile(t.env.cwd, rel, text);

const EXAMPLE = (): string => shipped('src/skills/fsd-craving/templates/craving.example.md');
const check = (name = 'export-report'): number => checkCravingCommand(name, { io, env: t.env });
const donut = (text = EXAMPLE()): void => write('bakery/bench/export-report/craving.md', text);

beforeEach(() => {
  t = tempEnv();
  out = [];
  err = [];
});
afterEach(() => t.cleanup());

describe('fsd check craving', () => {
  it('A5 the shipped Craving example passes', () => {
    donut();
    assert.equal(check(), 0);
    assert.deepEqual(out, ['craving check: ok']);
    assert.deepEqual(err, []);
  });

  it('A5 the skill runs fsd check craving before the verdict, and docs/templates holds the same templates', () => {
    const skill = shipped('src/skills/fsd-craving/SKILL.md');
    assert.match(skill, /Run `fsd check craving <donut>`/);
    assert.ok(skill.indexOf('fsd check craving <donut>') < skill.indexOf('### Step 6: State the verdict and stop'));
    assert.equal(shipped('docs/templates/craving.md'), shipped('src/skills/fsd-craving/templates/craving.md'));
    assert.equal(shipped('docs/templates/examples/craving.md'), EXAMPLE());
  });

  it('A11 the template offers the verdicts fsd approve craving takes, and the example uses one', () => {
    const template = shipped('src/skills/fsd-craving/templates/craving.md');
    assert.deepEqual(/--verdict <([^>]+)>/.exec(template)?.[1]?.split(' | '), [...VERDICTS]);
    const used = /^\*\*Verdict\*\*: (.+?) - /m.exec(EXAMPLE())?.[1];
    assert.ok(
      VERDICTS.some((verdict) => verdict === used),
      `the example says ${used}`,
    );
  });

  it('A1 each missing section is one line with the file, then the count, exit 1', () => {
    donut(EXAMPLE().replace(/## Evidence[\s\S]*?(?=## Expected)/, ''));
    assert.equal(check(), 1);
    assert.deepEqual(err, ['craving.md: missing section: ## Evidence', 'craving check: 1 problem(s)']);
    assert.deepEqual(out, []);
  });

  it('A3 a Success with no number is printed with its line', () => {
    donut(EXAMPLE().replace(/Worked if: .*/, 'Worked if: analysts are happier.'));
    assert.equal(check(), 1);
    assert.deepEqual(err, ['craving.md:28: ## Success: Worked if has no number', 'craving check: 1 problem(s)']);
  });

  it('A4 a Craving with no verdict yet warns and still passes', () => {
    donut(EXAMPLE().replace(/\*\*Verdict\*\*.*\n/, ''));
    assert.equal(check(), 0);
    assert.deepEqual(err, [
      'warning: craving.md: no **Verdict** line (run: present the Craving, then fsd approve craving <donut> --verdict <verdict> --why "<why>" --user "<their words>")',
    ]);
    assert.deepEqual(out, ['craving check: ok']);
  });

  it('A6 a bad slug or a missing Craving stops the check', () => {
    assert.equal(check('Bad Name'), 1);
    assert.deepEqual(err, ['invalid donut name: Bad Name']);
    err = [];
    write('bakery/bench/export-report/donut.yaml', 'title: Export report\nstatus: planning\n');
    assert.equal(check(), 1);
    assert.deepEqual(err, ['no Craving at bakery/bench/export-report/craving.md (run: write the Craving first)']);
  });
});
