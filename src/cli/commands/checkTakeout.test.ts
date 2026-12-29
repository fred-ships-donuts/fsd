import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { citeCode, closeFry, closeStages, tempEnv, type TempEnv, writeProjectFile } from '../engine/testkit.js';
import { checkTakeoutCommand, checkTasteCommand } from './check.js';
import { donutMoveCommand, fryAddCommand } from './donut.js';
import type { Io } from './io.js';
import { approvedLine, placeApproval } from '../core/approval.js';

// `fsd check takeout` on a delivery in a temporary folder, and the skill and templates that
// drive it (docs/spec/check-takeout/flavor.md). Each test name starts with the acceptance item it proves.

const repo = join(import.meta.dirname, '..', '..', '..');
const shipped = (file: string): string => readFileSync(join(repo, file), 'utf8');

let t: TempEnv;
let out: string[];
let err: string[];
const io: Io = { out: (line) => out.push(line), err: (line) => err.push(line) };

const write = (rel: string, text: string): void => writeProjectFile(t.env.cwd, rel, text);

const FRONT = '---\ntitle: Export report\nstatus: in_progress\ncreatedAt: x\nupdatedAt: x\n---\n\n';
// The shipped Prep with this repository's proofs, approved again by `fsd approve` after the edit.
const PREP = (): string =>
  placeApproval(
    `${FRONT}${shipped('src/skills/fsd-prep/templates/prep.example.md')
      .replace('Run unit: `npm test`', 'Run unit: `sh test.sh`')
      .replace(/Build: .*/, 'Build: none - no build step')}`,
    approvedLine('2026-12-20'),
  ).text;

// A delivery whose proofs pass: the shipped Flavor, Prep and Taste examples, and a test script.
function delivery(): void {
  write('test.sh', 'echo "✔ A1 export writes a CSV file"; echo "✔ A2 empty report is refused"\n');
  write('bakery/bench/export-report/flavor.md', shipped('src/skills/fsd-flavor/templates/flavor.example.md'));
  write('bakery/bench/export-report/prep.md', PREP());
  write('bakery/bench/export-report/taste.md', shipped('src/skills/fsd-taste/templates/taste.example.md'));
  closeStages(t.env.cwd, 'export-report', 'prep');
  assert.equal(fryAddCommand('export-report', 'Add the export command', {}, { io, env: t.env }), 0);
  closeFry(t.env.cwd, 'export-report', 2);
  assert.equal(checkTasteCommand('export-report', { io, env: t.env, platform: 'linux' }), 0);
  citeCode(t.env.cwd, 'export-report');
  out = [];
}
const done = (name = 'export-report'): number => checkTakeoutCommand(name, { io, env: t.env });

beforeEach(() => {
  t = tempEnv();
  out = [];
  err = [];
});
afterEach(() => t.cleanup());

describe('fsd check takeout', () => {
  it('A1 a finished delivery prints takeout check: ok, even after a change inside bakery/', () => {
    delivery();
    write('bakery/bench/export-report/notes.md', 'x\n');
    assert.equal(done(), 0);
    assert.deepEqual(out, ['takeout check: ok']);
    assert.deepEqual(err, []);
  });

  it('a delivered donut, checked again on another day, is told with exit 0 and no next step', () => {
    write('bakery/rack/export-report/prep.md', FRONT.replace('in_progress', 'done'));
    assert.equal(done(), 0);
    assert.deepEqual(out, ['donut export-report already done: it is in bakery/rack, nothing to check']);
    assert.deepEqual(err, []);
  });

  it('A1 the fsd binary runs the gate as fsd check takeout <donut>', () => {
    delivery();
    // Through the registered command, not the function: the name the skills and the spec give must be the one wired.
    const stdout = execFileSync(
      process.execPath,
      ['--import', import.meta.resolve('tsx'), join(repo, 'src/cli/fsd.ts'), 'check', 'takeout', 'export-report'],
      { cwd: t.env.cwd, encoding: 'utf8' },
    );
    assert.equal(stdout, 'takeout check: ok\n');
  });

  it('A3 a change of the code after the proofs is refused; exit 1', () => {
    delivery();
    write('src/fix.ts', 'export const x = 1;\n');
    assert.equal(done(), 1);
    assert.deepEqual(err, [
      'proofs.md: the code changed after the proofs (call the skill fsd-taste, then fsd check taste export-report)',
      'takeout check: 1 problem(s)',
    ]);
  });

  it('A5 a finding closed by the test of its fix passes', () => {
    write('test/export.test.js', "test('A2 refuses a header only', () => {});\n");
    delivery();
    const taste = shipped('src/skills/fsd-taste/templates/taste.example.md').replace(
      /## Findings\n\n.*\n/,
      `## Findings\n\n| Finding | Probe | Fix | Closed |\n| --- | --- | --- | --- |\n| x | y | z | fixed - A2 refuses a header only |\n`,
    );
    write('bakery/bench/export-report/taste.md', taste);
    citeCode(t.env.cwd, 'export-report');
    assert.equal(done(), 0);
  });

  it('A6 a missing donut, Flavor, proofs.md or taste.md stops the check alone', () => {
    assert.equal(done('nope'), 1);
    assert.deepEqual(err, ['donut nope not found (run: fsd donut list --all)']);
    err = [];
    write('bakery/bench/export-report/prep.md', PREP());
    assert.equal(done(), 1);
    assert.deepEqual(err, ['Craving not closed (call the skill fsd-craving, then fsd approve craving export-report)']);
    err = [];
    closeStages(t.env.cwd, 'export-report', 'prep');
    rmSync(join(t.env.cwd, 'bakery/bench/export-report/flavor.md'));
    assert.equal(done(), 1);
    assert.deepEqual(err, ['Flavor not closed (call the skill fsd-flavor, then fsd approve flavor export-report)']);
    err = [];
    closeStages(t.env.cwd, 'export-report', 'prep');
    closeFry(t.env.cwd, 'export-report', 2);
    assert.equal(done(), 1);
    assert.deepEqual(err, ['no proofs.md (call the skill fsd-taste, then fsd check taste export-report)']);
    err = [];
    write('bakery/bench/export-report/proofs.md', 'x\n');
    assert.equal(done(), 1);
    assert.deepEqual(err, ['no taste.md (call the skill fsd-taste)']);
  });

  it('A20 a Taste of other code does not count', async () => {
    delivery();
    const refusal = 'taste.md: it does not cite the Code of proofs.md (call the skill fsd-taste)';
    const taste = readFileSync(join(t.env.cwd, 'bakery/bench/export-report/taste.md'), 'utf8');
    // The code changed and the proofs ran again: the Taste is of the code of before.
    write('src/fix.ts', 'export const x = 1;\n');
    assert.equal(checkTasteCommand('export-report', { io, env: t.env, platform: 'linux' }), 0);
    assert.equal(done(), 1);
    assert.deepEqual(err, [refusal, 'takeout check: 1 problem(s)']);
    err = [];
    assert.equal(await donutMoveCommand('takeout', 'export-report', { io, env: t.env, yes: true }), 1);
    assert.deepEqual(err, [refusal, 'takeout check: 1 problem(s)']);
    assert.match(readFileSync(join(t.env.cwd, 'bakery/bench/export-report/donut.yaml'), 'utf8'), /in_progress/);
    // Cited outside `## Checked`, or nowhere, it does not count either.
    const code = /\*\*Code\*\*: (\S+)/.exec(
      readFileSync(join(t.env.cwd, 'bakery/bench/export-report/proofs.md'), 'utf8'),
    )?.[1];
    for (const text of [`${taste}\n${code}\n`, taste.replace(/## Checked\n[\s\S]*?(?=\n## )/, '')]) {
      err = [];
      write('bakery/bench/export-report/taste.md', text);
      assert.equal(done(), 1);
      assert.deepEqual(err, [refusal, 'takeout check: 1 problem(s)']);
    }
    citeCode(t.env.cwd, 'export-report');
    assert.equal(done(), 0);
  });

  it('A7 the Taste templates use Findings and the skill runs fsd check takeout after fsd check taste', () => {
    for (const file of ['taste.md', 'taste.example.md']) {
      const text = shipped(`src/skills/fsd-taste/templates/${file}`);
      assert.match(text, /^## Findings$/m, file);
      assert.doesNotMatch(text, /^## Failures$/m, file);
    }
    const skill = shipped('src/skills/fsd-taste/SKILL.md');
    assert.match(skill, /Run `fsd check takeout <donut>`/);
    assert.ok(skill.indexOf('run `fsd check taste <donut>`') < skill.indexOf('Run `fsd check takeout <donut>`'));
    assert.equal(shipped('docs/templates/taste.md'), shipped('src/skills/fsd-taste/templates/taste.md'));
    assert.equal(
      shipped('docs/templates/examples/taste.md'),
      shipped('src/skills/fsd-taste/templates/taste.example.md'),
    );
  });
});
