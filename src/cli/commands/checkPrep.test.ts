import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { closeFry, closeStages, tempEnv, type TempEnv, writeProjectFile } from '../engine/testkit.js';
import { checkTasteCommand, checkPrepCommand } from './check.js';
import type { Io } from './io.js';

// `fsd check prep` on a donut in a temporary project, the build in `fsd check taste`, and the skill and templates that
// drive them (docs/spec/check-prep/flavor.md). Each test name starts with the acceptance item it proves.

const repo = join(import.meta.dirname, '..', '..', '..');
const shipped = (file: string): string => readFileSync(join(repo, file), 'utf8');

let t: TempEnv;
let out: string[];
let err: string[];
const io: Io = { out: (line) => out.push(line), err: (line) => err.push(line) };

const write = (rel: string, text: string): void => writeProjectFile(t.env.cwd, rel, text);
const read = (rel: string): string => readFileSync(join(t.env.cwd, rel), 'utf8');

const FRONT = '---\ntitle: Export report\nstatus: in_progress\ncreatedAt: x\nupdatedAt: x\n---\n\n';
const EXAMPLE_FLAVOR = (): string => shipped('src/skills/fsd-flavor/templates/flavor.example.md');
const EXAMPLE_PREP = (): string => shipped('src/skills/fsd-prep/templates/prep.example.md');

function donut(plan = `${FRONT}${EXAMPLE_PREP()}`, flavor: string | null = EXAMPLE_FLAVOR()): void {
  write('bakery/bench/export-report/prep.md', plan);
  if (flavor !== null) {
    write('bakery/bench/export-report/flavor.md', flavor);
    closeStages(t.env.cwd, 'export-report', 'craving');
    if (flavor.includes('**Approved**')) {
      closeStages(t.env.cwd, 'export-report', 'rise');
    }
  }
}
const prep = (name = 'export-report'): number => checkPrepCommand(name, { io, env: t.env });

beforeEach(() => {
  t = tempEnv();
  out = [];
  err = [];
});
afterEach(() => t.cleanup());

describe('fsd check prep', () => {
  it('A8 the shipped Prep example passes against the shipped Flavor example', () => {
    donut();
    assert.equal(prep(), 0);
    assert.deepEqual(out, ['prep check: ok']);
    assert.deepEqual(err, []);
  });

  it('A8 the skill runs fsd check prep before presenting, and docs/templates holds the same Prep templates', () => {
    const skill = shipped('src/skills/fsd-prep/SKILL.md');
    assert.match(skill, /Run `fsd check prep <donut>`/);
    assert.ok(skill.indexOf('fsd check prep <donut>') < skill.indexOf('Present and stop for approval'));
    assert.equal(shipped('docs/templates/prep.md'), shipped('src/skills/fsd-prep/templates/prep.md'));
    assert.equal(shipped('docs/templates/examples/prep.md'), EXAMPLE_PREP());
  });

  it('A2 an unapproved Flavor stops the check; exit 1', () => {
    donut(undefined, EXAMPLE_FLAVOR().replace(/\*\*Approved\*\*.*\n/, ''));
    assert.equal(prep(), 1);
    assert.deepEqual(err, ['Flavor not closed (call the skill fsd-flavor, then fsd approve flavor export-report)']);
  });

  it('A4 prints one line per problem and the count; exit 1', () => {
    donut(`${FRONT}${EXAMPLE_PREP().replace('Closes: A2\n', '')}`);
    assert.equal(prep(), 1);
    assert.equal(err.at(-1), `prep check: ${err.length - 1} problem(s)`);
    assert.ok(err.includes('prep.md: A2: closed by no delivery item'));
  });

  it('A9 a missing donut or a missing Flavor exits 1 with the message; a delivered donut is told, exit 0', () => {
    assert.equal(prep('nope'), 1);
    assert.deepEqual(err, ['donut nope not found (run: fsd donut list --all)']);
    err = [];
    donut(EXAMPLE_PREP().replace(/\*\*Approved\*\*.*\n/, ''), null);
    assert.equal(prep(), 1);
    assert.deepEqual(err, ['Craving not closed (call the skill fsd-craving, then fsd approve craving export-report)']);
    err = [];
    write('bakery/rack/done-donut/prep.md', FRONT.replace('in_progress', 'done'));
    out = [];
    assert.equal(prep('done-donut'), 0);
    assert.deepEqual(err, []);
    assert.deepEqual(out, ['donut done-donut already done: it is in bakery/rack, nothing to check']);
  });
});

describe('fsd check taste runs the build', () => {
  const PROOFS = (build: string): string =>
    `${FRONT}# Export report\n\n## Proofs\n\nRun unit: \`unit\`\n${build}\nA1: run unit | ok A1\nA2: run unit | ok A2\n`;
  const ran: string[] = [];
  const run = (command: string) => {
    ran.push(command);
    return command === 'unit'
      ? { code: 0, output: 'ok A1\nok A2\n' }
      : { code: command === 'lint' ? 2 : 0, output: `${command}\n` };
  };
  const taste = (): number => checkTasteCommand('export-report', { io, env: t.env, platform: 'linux', run });

  // The donut with its Prep approved and its task done.
  const built = (plan: string): void => {
    donut(plan);
    closeStages(t.env.cwd, 'export-report', 'prep');
    closeFry(t.env.cwd, 'export-report', 1);
  };

  beforeEach(() => {
    ran.length = 0;
  });

  it('A7 each Build command runs once after the runs and adds a row; a red one fails the check', () => {
    built(PROOFS('Build: `build`; `lint`; `unit`'));
    assert.equal(taste(), 1);
    assert.deepEqual(ran, ['unit', 'build', 'lint']);
    const proofs = read('bakery/bench/export-report/proofs.md');
    assert.match(proofs, /\| Build \| `build` \| pass \|/);
    assert.match(proofs, /\| Build \| `lint` \| \*\*fail - exit 2\*\* \|/);
    assert.match(proofs, /\| Build \| `unit` \| pass \|/);
    assert.ok(out.includes('  Build: fail - exit 2 - lint'));
  });

  it('A7 Build: none runs nothing more, and a Prep with no Build line has no Build row', () => {
    built(PROOFS('Build: none - no build step'));
    assert.equal(taste(), 0);
    assert.deepEqual(ran, ['unit']);
    assert.doesNotMatch(read('bakery/bench/export-report/proofs.md'), /\| Build \|/);
    built(PROOFS(''));
    assert.equal(taste(), 0);
    assert.doesNotMatch(read('bakery/bench/export-report/proofs.md'), /\| Build \|/);
  });
});
