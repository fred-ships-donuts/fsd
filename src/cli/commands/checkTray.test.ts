import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { tempEnv, type TempEnv } from '../engine/testkit.js';
import { checkTasteCommand, checkTrayCommand } from './check.js';
import type { Io } from './io.js';

// `fsd check tray` on a task in a temporary project, the build in `fsd check taste`, and the skill and templates that
// drive them (docs/spec/check-tray/flavor.md). Each test name starts with the acceptance item it proves.

const repo = join(import.meta.dirname, '..', '..', '..');
const shipped = (file: string): string => readFileSync(join(repo, file), 'utf8');

let t: TempEnv;
let out: string[];
let err: string[];
const io: Io = { out: (line) => out.push(line), err: (line) => err.push(line) };

const write = (rel: string, text: string): void => {
  mkdirSync(dirname(join(t.env.cwd, rel)), { recursive: true });
  writeFileSync(join(t.env.cwd, rel), text);
};
const read = (rel: string): string => readFileSync(join(t.env.cwd, rel), 'utf8');

const FRONT = '---\ntitle: Export report\nstatus: in_progress\ncreatedAt: x\nupdatedAt: x\n---\n\n';
const EXAMPLE_FLAVOR = (): string => shipped('src/skills/fsd-flavor/templates/flavor.example.md');
const EXAMPLE_TRAY = (): string => shipped('src/skills/fsd-tray/templates/tray.example.md');

function task(plan = `${FRONT}${EXAMPLE_TRAY()}`, flavor: string | null = EXAMPLE_FLAVOR()): void {
  write('nook/bench/export-report/plan.md', plan);
  if (flavor !== null) {
    write('nook/kitchen/export-report/flavor.md', flavor);
  }
}
const tray = (name = 'export-report'): number => checkTrayCommand(name, { io, env: t.env });

beforeEach(() => {
  t = tempEnv();
  out = [];
  err = [];
});
afterEach(() => t.cleanup());

describe('fsd check tray', () => {
  it('A8 the shipped Tray example passes against the shipped Flavor example', () => {
    task();
    assert.equal(tray(), 0);
    assert.deepEqual(out, ['tray check: ok']);
    assert.deepEqual(err, []);
  });

  it('A8 the skill runs fsd check tray before presenting, and docs/templates holds the same Tray templates', () => {
    const skill = shipped('src/skills/fsd-tray/SKILL.md');
    assert.match(skill, /Run `fsd check tray <slug>`/);
    assert.ok(skill.indexOf('fsd check tray <slug>') < skill.indexOf('Present and stop for approval'));
    assert.equal(shipped('docs/templates/tray.md'), shipped('src/skills/fsd-tray/templates/tray.md'));
    assert.equal(shipped('docs/templates/examples/tray.md'), EXAMPLE_TRAY());
  });

  it('A2 an unapproved Flavor stops the check; exit 1', () => {
    task(undefined, EXAMPLE_FLAVOR().replace(/\*\*Approved\*\*.*\n/, ''));
    assert.equal(tray(), 1);
    assert.deepEqual(err, [
      "plan.md: the Flavor is not approved (run: present the Flavor and write **Approved** with the user's words)",
      'tray check: 1 problem(s)',
    ]);
  });

  it('A4 prints one line per problem and the count; exit 1', () => {
    task(`${FRONT}${EXAMPLE_TRAY().replace('Closes: A2\n', '')}`);
    assert.equal(tray(), 1);
    assert.equal(err.at(-1), `tray check: ${err.length - 1} problem(s)`);
    assert.ok(err.includes('plan.md: A2: closed by no delivery item'));
  });

  it('A9 a missing task, a task outside the bench or a missing Flavor exits 1 with the message', () => {
    assert.equal(tray('nope'), 1);
    assert.deepEqual(err, ['task nope not found (run: fsd task list --all)']);
    err = [];
    task(undefined, null);
    assert.equal(tray(), 1);
    assert.deepEqual(err, ['no Flavor at nook/kitchen/export-report/flavor.md (run: write the Flavor first)']);
    err = [];
    write('nook/rack/done-task/plan.md', FRONT.replace('in_progress', 'done'));
    assert.equal(tray('done-task'), 1);
    assert.match(err[0] ?? '', /^task done-task is not in nook\/bench/);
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

  beforeEach(() => {
    ran.length = 0;
  });

  it('A7 each Build command runs once after the runs and adds a row; a red one fails the check', () => {
    task(PROOFS('Build: `build`; `lint`; `unit`'));
    assert.equal(taste(), 1);
    assert.deepEqual(ran, ['unit', 'build', 'lint']);
    const proofs = read('nook/bench/export-report/proofs.md');
    assert.match(proofs, /\| Build \| `build` \| pass \|/);
    assert.match(proofs, /\| Build \| `lint` \| \*\*fail - exit 2\*\* \|/);
    assert.match(proofs, /\| Build \| `unit` \| pass \|/);
    assert.ok(out.includes('  Build: fail - exit 2 - lint'));
  });

  it('A7 Build: none runs nothing more, and a Tray with no Build line has no Build row', () => {
    task(PROOFS('Build: none - no build step'));
    assert.equal(taste(), 0);
    assert.deepEqual(ran, ['unit']);
    assert.doesNotMatch(read('nook/bench/export-report/proofs.md'), /\| Build \|/);
    task(PROOFS(''));
    assert.equal(taste(), 0);
    assert.doesNotMatch(read('nook/bench/export-report/proofs.md'), /\| Build \|/);
  });
});
