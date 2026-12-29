import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { closeStages, tempEnv, type TempEnv, writeProjectFile } from '../engine/testkit.js';
import { donutMoveCommand, donutNewCommand, fryAddCommand, fryStatusCommand } from './donut.js';
import type { Io } from './io.js';
import { STAGE_SKILLS } from '../core/stages.js';

// The bakery names on disk: `fsd donut new` writes `donut.yaml`, `fsd fry add` writes `fry/<NN>-<slug>.yaml` whose
// first line is its technical name, and `fsd donut takeout` moves the donut only when the closing gate passes.

const repo = join(import.meta.dirname, '..', '..', '..');

let t: TempEnv;
let out: string[];
let err: string[];
const io: Io = { out: (line) => out.push(line), err: (line) => err.push(line) };
const now = (): Date => new Date('2026-12-20T12:00:00Z');
const read = (rel: string): string => readFileSync(join(t.env.cwd, rel), 'utf8');
// A donut whose Prep was approved: what `fsd approve prep` leaves in its donut.yaml.
const started = (slug: string): void => {
  const meta = join(t.env.cwd, 'bakery/bench', slug, 'donut.yaml');
  writeFileSync(meta, readFileSync(meta, 'utf8').replace('status: planning', 'status: in_progress'));
};

beforeEach(() => {
  t = tempEnv();
  out = [];
  err = [];
  mkdirSync(join(t.env.cwd, 'bakery'));
  for (const skill of STAGE_SKILLS) {
    writeProjectFile(t.env.cwd, `.claude/skills/${skill}/SKILL.md`, 'x\n');
  }
});
afterEach(() => t.cleanup());

describe('fsd donut and fsd fry', () => {
  it('A1 donut new creates only donut.yaml in planning', () => {
    assert.equal(donutNewCommand('Export report', {}, { io, env: t.env, now }), 0);
    assert.deepEqual(out, ['created bakery/bench/export-report/donut.yaml']);
    assert.deepEqual(readdirSync(join(t.env.cwd, 'bakery/bench/export-report')), ['donut.yaml']);
    assert.equal(
      read('bakery/bench/export-report/donut.yaml'),
      'title: Export report\nstatus: planning\ncreatedAt: 2026-12-20T12:00:00.000Z\nupdatedAt: 2026-12-20T12:00:00.000Z\n',
    );
    out = [];
    assert.equal(donutNewCommand('Other report', { json: true }, { io, env: t.env, now }), 0);
    assert.deepEqual(JSON.parse(out.join('\n')), {
      schema: 1,
      donut: 'other-report',
      path: 'bakery/bench/other-report/donut.yaml',
    });
  });

  it('fry add writes fry/01-<slug>.yaml whose first line is # Fry (TASK), and fry done keeps it', () => {
    donutNewCommand('Export report', {}, { io, env: t.env, now });
    closeStages(t.env.cwd, 'export-report', 'prep');
    assert.equal(fryAddCommand('export-report', 'Add the command', {}, { io, env: t.env, now }), 0);
    const rel = 'bakery/bench/export-report/fry/01-add-the-command.yaml';
    assert.equal(read(rel).split('\n')[0], '# Fry (TASK)');
    assert.equal(fryStatusCommand('export-report', '1', 'done', { io, env: t.env, now }), 0);
    assert.match(read(rel), /^# Fry \(TASK\)\n[\s\S]*status: done/);
  });

  it('donut takeout leaves the donut in the bench when the closing gate fails', async () => {
    donutNewCommand('Export report', {}, { io, env: t.env, now });
    started('export-report');
    const code = await donutMoveCommand('takeout', 'export-report', { io, env: t.env, now, gate: () => 1, yes: true });
    assert.equal(code, 1);
    assert.ok(existsSync(join(t.env.cwd, 'bakery/bench/export-report/donut.yaml')));
    assert.ok(!existsSync(join(t.env.cwd, 'bakery/rack/export-report')));
  });

  it('donut takeout moves the donut to the rack when the closing gate passes', async () => {
    donutNewCommand('Export report', {}, { io, env: t.env, now });
    started('export-report');
    let gated = '';
    const code = await donutMoveCommand('takeout', 'export-report', {
      io,
      env: t.env,
      now,
      yes: true,
      gate: (name) => {
        gated = name;
        return 0;
      },
    });
    assert.equal(code, 0);
    assert.equal(gated, 'export-report');
    assert.match(read('bakery/rack/export-report/donut.yaml'), /status: done/);
  });

  it('A23 a donut does not end with no --yes', async () => {
    donutNewCommand('Export report', {}, { io, env: t.env, now });
    started('export-report');
    const kept = read('bakery/bench/export-report/donut.yaml');
    const takeout = (gate: number, yes?: boolean): Promise<number> => {
      out = [];
      err = [];
      const pass = (_: string, to: Io): number => {
        (gate === 0 ? to.out : to.err)(gate === 0 ? 'takeout check: ok' : 'takeout check: 1 problem(s)');
        return gate;
      };
      return donutMoveCommand('takeout', 'export-report', {
        io,
        env: t.env,
        now,
        gate: pass,
        ...(yes === undefined ? {} : { yes }),
      });
    };
    assert.equal(await takeout(0), 1);
    assert.deepEqual(out, ['takeout check: ok']);
    assert.deepEqual(err, [
      'would move export-report to bakery/rack (ask the user, then run: fsd donut takeout export-report --yes)',
    ]);
    for (const yes of [false, true]) {
      assert.equal(await takeout(1, yes), 1);
      assert.deepEqual(err, ['takeout check: 1 problem(s)']);
    }
    assert.equal(read('bakery/bench/export-report/donut.yaml'), kept);
    assert.ok(!existsSync(join(t.env.cwd, 'bakery/rack/export-report')));
    assert.equal(await takeout(0, true), 0);
    assert.match(read('bakery/rack/export-report/donut.yaml'), /status: done/);
  });

  it('A23 a donut does not end with no --yes: the command takes the option and the skills ask first', () => {
    const run = spawnSync(
      process.execPath,
      ['--import', import.meta.resolve('tsx'), join(repo, 'src/cli/fsd.ts'), 'donut', 'takeout', '--help'],
      { encoding: 'utf8' },
    );
    assert.match(run.stdout, /--yes/);
    for (const name of ['fsd-taste', 'fsd-expediter']) {
      const text = readFileSync(join(repo, 'src/skills', name, 'SKILL.md'), 'utf8');
      assert.match(text, /only after their yes, run `fsd donut takeout <donut> --yes`/, name);
      assert.doesNotMatch(text, /fsd donut takeout <donut>(?! --yes)/, name);
    }
  });
});
