import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { closeStages, tempEnv, type TempEnv, writeProjectFile } from '../engine/testkit.js';
import { checkRiseCommand } from './check.js';
import type { Io } from './io.js';

// `fsd check rise` on a donut in a temporary project, and the skill and templates that drive it
// (docs/spec/check-rise/flavor.md). Each test name starts with the acceptance item it proves.

const repo = join(import.meta.dirname, '..', '..', '..');
const shipped = (file: string): string => readFileSync(join(repo, file), 'utf8');

let t: TempEnv;
let out: string[];
let err: string[];
const io: Io = { out: (line) => out.push(line), err: (line) => err.push(line) };

const write = (rel: string, text: string): void => writeProjectFile(t.env.cwd, rel, text);

const EXAMPLE_FLAVOR = (): string => shipped('src/skills/fsd-flavor/templates/flavor.example.md');
const EXAMPLE_RISE = (): string => shipped('src/skills/fsd-rise/templates/rise.example.md');

function donut(rise: string | null = EXAMPLE_RISE(), flavor: string | null = EXAMPLE_FLAVOR()): void {
  if (flavor !== null) {
    write('bakery/bench/export-report/flavor.md', flavor);
    closeStages(t.env.cwd, 'export-report', 'craving');
    if (flavor.includes('**Approved**')) {
      closeStages(t.env.cwd, 'export-report', 'flavor');
    }
  }
  if (rise !== null) {
    write('bakery/bench/export-report/rise.md', rise);
  }
}
const check = (name = 'export-report'): number => checkRiseCommand(name, { io, env: t.env });

beforeEach(() => {
  t = tempEnv();
  out = [];
  err = [];
});
afterEach(() => t.cleanup());

describe('fsd check rise', () => {
  it('A7 the shipped Rise example passes against the shipped Flavor example', () => {
    donut();
    assert.equal(check(), 0);
    assert.deepEqual(out, ['rise check: ok']);
    assert.deepEqual(err, []);
  });

  it('A7 the skill runs fsd check rise before presenting, and docs/templates holds the same Rise templates', () => {
    const skill = shipped('src/skills/fsd-rise/SKILL.md');
    assert.match(skill, /Run `fsd check rise <donut>`/);
    assert.ok(skill.indexOf('fsd check rise <donut>') < skill.indexOf('### Step 7: Present'));
    assert.match(skill, /flavor\.md#must-never/);
    assert.equal(shipped('docs/templates/rise.md'), shipped('src/skills/fsd-rise/templates/rise.md'));
    assert.equal(shipped('docs/templates/examples/rise.md'), EXAMPLE_RISE());
  });

  it('A1 each missing section is one line with the file, then the count, exit 1', () => {
    donut(EXAMPLE_RISE().replace(/## Landing[\s\S]*?(?=## Discarded)/, ''));
    assert.equal(check(), 1);
    assert.deepEqual(err, ['rise.md: missing section: ## Landing', 'rise check: 1 problem(s)']);
    assert.deepEqual(out, []);
  });

  it('A2 an unapproved Flavor stops the check', () => {
    donut(EXAMPLE_RISE(), EXAMPLE_FLAVOR().replace(/\*\*Approved\*\*.*\n/, ''));
    assert.equal(check(), 1);
    assert.deepEqual(err, ['Flavor not closed (call the skill fsd-flavor, then fsd approve flavor export-report)']);
  });

  it('A4 a harm with no mechanism is printed with its line', () => {
    donut(EXAMPLE_RISE().replace(/\| N1 \|.*\|/, '| N1 | <what prevents it, and where> |'));
    assert.equal(check(), 1);
    assert.deepEqual(err, ['rise.md:23: N1: no mechanism', 'rise check: 1 problem(s)']);
  });

  it('A6 a cold read that did not run warns and still passes', () => {
    donut(EXAMPLE_RISE().replace(/(## Cold read\n\n)[\s\S]*?(?=\n## Open)/, '$1not run - no sub-agent\n'));
    assert.equal(check(), 0);
    assert.equal(err.length, 1);
    assert.match(err[0]!, /^warning: rise\.md:\d+: the cold read did not run: no sub-agent$/);
    assert.deepEqual(out, ['rise check: ok']);
  });

  it('A8 a bad slug, a missing Flavor or a missing Rise stops the check', () => {
    assert.equal(check('Bad Name'), 1);
    assert.deepEqual(err, ['invalid donut name: Bad Name']);
    err = [];
    donut(EXAMPLE_RISE().replace(/\*\*Approved\*\*.*\n/, ''), null);
    assert.equal(check(), 1);
    assert.deepEqual(err, ['Craving not closed (call the skill fsd-craving, then fsd approve craving export-report)']);
    err = [];
    write('bakery/bench/other/flavor.md', EXAMPLE_FLAVOR());
    closeStages(t.env.cwd, 'other', 'flavor');
    assert.equal(check('other'), 1);
    assert.deepEqual(err, ['no Rise at bakery/bench/other/rise.md (call the skill fsd-rise)']);
  });
});
