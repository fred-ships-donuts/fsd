import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { tempEnv, type TempEnv } from '../engine/testkit.js';
import { checkDoneCommand, checkTasteCommand } from './check.js';
import type { Io } from './io.js';

// `fsd check done` on a delivery in a real git repository in a temporary folder, and the skill and templates that
// drive it (docs/spec/check-done/flavor.md). Each test name starts with the acceptance item it proves.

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
const TRAY = (): string =>
  `${FRONT}${shipped('src/skills/fsd-tray/templates/tray.example.md')
    .replace('Run unit: `npm test`', 'Run unit: `sh test.sh`')
    .replace(/Build: .*/, 'Build: none - no build step')}`;

// A delivery whose proofs pass at HEAD: the shipped Flavor, Tray and Taste examples, and a test script.
function delivery(): void {
  write('test.sh', 'echo "✔ A1 export writes a CSV file"; echo "✔ A2 empty report is refused"\n');
  write('nook/kitchen/export-report/flavor.md', shipped('src/skills/fsd-flavor/templates/flavor.example.md'));
  write('nook/bench/export-report/plan.md', TRAY());
  write('nook/bench/export-report/taste.md', shipped('src/skills/fsd-taste/templates/taste.example.md'));
  commit();
  assert.equal(checkTasteCommand('export-report', { io, env: t.env, platform: 'linux' }), 0);
  out = [];
}
const done = (name = 'export-report'): number => checkDoneCommand(name, { io, env: t.env });

beforeEach(() => {
  t = tempEnv();
  out = [];
  err = [];
  git('init', '-q');
});
afterEach(() => t.cleanup());

describe('fsd check done', () => {
  it('A1 a finished delivery prints done check: ok, even after a commit that touches only nook/', () => {
    delivery();
    commit(); // proofs.md, under nook/
    assert.equal(done(), 0);
    assert.deepEqual(out, ['done check: ok']);
    assert.deepEqual(err, []);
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
    assert.equal(err.at(-1), 'done check: 1 problem(s)');
  });

  it('A4 a file changed outside nook/ is refused', () => {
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
    write('nook/bench/export-report/taste.md', taste);
    assert.equal(done(), 0);
  });

  it('A6 a missing task, Flavor, proofs.md, taste.md or repository stops the check alone', () => {
    assert.equal(done('nope'), 1);
    assert.deepEqual(err, ['task nope not found (run: fsd task list --all)']);
    err = [];
    write('nook/bench/export-report/plan.md', TRAY());
    assert.equal(done(), 1);
    assert.deepEqual(err, ['no Flavor at nook/kitchen/export-report/flavor.md (run: write the Flavor first)']);
    err = [];
    write('nook/kitchen/export-report/flavor.md', shipped('src/skills/fsd-flavor/templates/flavor.example.md'));
    assert.equal(done(), 1);
    assert.deepEqual(err, ['no proofs.md (run: fsd check taste export-report)']);
    err = [];
    write('nook/bench/export-report/proofs.md', 'x\n');
    assert.equal(done(), 1);
    assert.deepEqual(err, ['no taste.md (run: write the Taste)']);
    err = [];
    write('nook/bench/export-report/taste.md', 'x\n');
    rmSync(join(t.env.cwd, '.git'), { recursive: true });
    assert.equal(done(), 1);
    assert.deepEqual(err, ['not a git repository (run: git init)']);
  });

  it('A7 the Taste templates use Findings and the skill runs fsd check done after fsd check taste', () => {
    for (const file of ['taste.md', 'taste.example.md']) {
      const text = shipped(`src/skills/fsd-taste/templates/${file}`);
      assert.match(text, /^## Findings$/m, file);
      assert.doesNotMatch(text, /^## Failures$/m, file);
    }
    const skill = shipped('src/skills/fsd-taste/SKILL.md');
    assert.match(skill, /Run `fsd check done <slug>`/);
    assert.ok(skill.indexOf('run `fsd check taste <slug>`') < skill.indexOf('Run `fsd check done <slug>`'));
    assert.equal(shipped('docs/templates/taste.md'), shipped('src/skills/fsd-taste/templates/taste.md'));
    assert.equal(
      shipped('docs/templates/examples/taste.md'),
      shipped('src/skills/fsd-taste/templates/taste.example.md'),
    );
  });
});
