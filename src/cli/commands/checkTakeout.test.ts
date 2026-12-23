import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { tempEnv, type TempEnv } from '../engine/testkit.js';
import { checkTakeoutCommand, checkTasteCommand } from './check.js';
import type { Io } from './io.js';
import { approvedLine, placeApproval } from '../core/approval.js';

// `fsd check takeout` on a delivery in a real git repository in a temporary folder, and the skill and templates that
// drive it (docs/spec/check-takeout/flavor.md). Each test name starts with the acceptance item it proves.

const repo = join(import.meta.dirname, '..', '..', '..');
const shipped = (file: string): string => readFileSync(join(repo, file), 'utf8');

let t: TempEnv;
let out: string[];
let err: string[];
const io: Io = { out: (line) => out.push(line), err: (line) => err.push(line) };

const git = (...args: string[]): string =>
  execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', ...args], {
    cwd: t.env.cwd,
    encoding: 'utf8',
  });
const write = (rel: string, text: string): void => {
  mkdirSync(dirname(join(t.env.cwd, rel)), { recursive: true });
  writeFileSync(join(t.env.cwd, rel), text);
};
const commit = (): void => {
  git('add', '-A');
  git('commit', '-q', '-m', 'x');
};

const FRONT = '---\ntitle: Export report\nstatus: in_progress\ncreatedAt: x\nupdatedAt: x\n---\n\n';
// The shipped Prep with this repository's proofs, approved again by `fsd approve` after the edit.
const PREP = (): string =>
  placeApproval(
    `${FRONT}${shipped('src/skills/fsd-prep/templates/prep.example.md')
      .replace('Run unit: `npm test`', 'Run unit: `sh test.sh`')
      .replace(/Build: .*/, 'Build: none - no build step')}`,
    approvedLine('2026-12-20', 'ok, build it'),
  ).text;

// A delivery whose proofs pass at HEAD: the shipped Flavor, Prep and Taste examples, and a test script.
function delivery(): void {
  write('test.sh', 'echo "✔ A1 export writes a CSV file"; echo "✔ A2 empty report is refused"\n');
  write('bakery/kitchen/export-report/flavor.md', shipped('src/skills/fsd-flavor/templates/flavor.example.md'));
  write('bakery/bench/export-report/prep.md', PREP());
  write('bakery/bench/export-report/taste.md', shipped('src/skills/fsd-taste/templates/taste.example.md'));
  commit();
  assert.equal(checkTasteCommand('export-report', { io, env: t.env, platform: 'linux' }), 0);
  out = [];
}
const done = (name = 'export-report'): number => checkTakeoutCommand(name, { io, env: t.env });

beforeEach(() => {
  t = tempEnv();
  out = [];
  err = [];
  git('init', '-q');
});
afterEach(() => t.cleanup());

describe('fsd check takeout', () => {
  it('A1 a finished delivery prints takeout check: ok, even after a commit that touches only bakery/', () => {
    delivery();
    commit(); // proofs.md, under bakery/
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
    commit();
    // Through the registered command, not the function: the name the skills and the spec give must be the one wired.
    const stdout = execFileSync(
      process.execPath,
      ['--import', import.meta.resolve('tsx'), join(repo, 'src/cli/fsd.ts'), 'check', 'takeout', 'export-report'],
      { cwd: t.env.cwd, encoding: 'utf8' },
    );
    assert.equal(stdout, 'takeout check: ok\n');
  });

  it('A3 a code commit after the proofs is refused; exit 1', () => {
    delivery();
    write('src/fix.ts', 'export const x = 1;\n');
    commit();
    assert.equal(done(), 1);
    assert.match(
      err[0] ?? '',
      /^proofs\.md: written at \w{7}, code changed since at \w{7} \(run: fsd check taste export-report\)$/,
    );
    assert.equal(err.at(-1), 'takeout check: 1 problem(s)');
  });

  it('A4 a file changed outside bakery/ is refused', () => {
    delivery();
    write('src/new.ts', 'x\n');
    assert.equal(done(), 1);
    assert.ok(err.includes('tree dirty: src/new.ts (run: commit, then fsd check taste export-report)'));
  });

  it('A5 a finding closed by the real fix commit passes', () => {
    delivery();
    const head = git('rev-parse', '--short', 'HEAD').trim();
    const taste = shipped('src/skills/fsd-taste/templates/taste.example.md').replace(
      /## Findings\n\n.*\n/,
      `## Findings\n\n| Finding | Probe | Fix | Closed |\n| --- | --- | --- | --- |\n| x | y | z | ${head} |\n`,
    );
    write('bakery/bench/export-report/taste.md', taste);
    assert.equal(done(), 0);
  });

  it('A6 a missing donut, Flavor, proofs.md, taste.md or repository stops the check alone', () => {
    assert.equal(done('nope'), 1);
    assert.deepEqual(err, ['donut nope not found (run: fsd donut list --all)']);
    err = [];
    write('bakery/bench/export-report/prep.md', PREP());
    assert.equal(done(), 1);
    assert.deepEqual(err, ['no Flavor at bakery/kitchen/export-report/flavor.md (run: write the Flavor first)']);
    err = [];
    write('bakery/kitchen/export-report/flavor.md', shipped('src/skills/fsd-flavor/templates/flavor.example.md'));
    assert.equal(done(), 1);
    assert.deepEqual(err, ['no proofs.md (run: fsd check taste export-report)']);
    err = [];
    write('bakery/bench/export-report/proofs.md', 'x\n');
    assert.equal(done(), 1);
    assert.deepEqual(err, ['no taste.md (run: write the Taste)']);
    err = [];
    write('bakery/bench/export-report/taste.md', 'x\n');
    rmSync(join(t.env.cwd, '.git'), { recursive: true });
    assert.equal(done(), 1);
    assert.deepEqual(err, ['not a git repository (run: git init)']);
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
