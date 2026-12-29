import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { approvalSha } from '../core/approval.js';
import { closeStages, failingOps, tempEnv, type TempEnv } from '../engine/testkit.js';
import { approveCommand } from './approve.js';
import { checkCravingCommand, checkFlavorCommand, checkPrepCommand, checkRiseCommand } from './check.js';
import {
  donutDiscardCommand,
  donutListCommand,
  donutMigrateCommand,
  donutMoveCommand,
  donutNewCommand,
  fryAddCommand,
  fryStatusCommand,
} from './donut.js';
import type { Io } from './io.js';
import { STAGE_SKILLS } from '../core/stages.js';

// One folder per donut (bakery/kitchen/donut-folder/flavor.md): every stage document in `bakery/<dir>/<donut>/`, the
// tasks in `fry/`, `fsd donut migrate` for the old layout, and every other command refusing the old layout. Each test
// name starts with the acceptance item it proves.

let t: TempEnv;
let out: string[];
let err: string[];
const io: Io = { out: (line) => out.push(line), err: (line) => err.push(line) };
const now = (): Date => new Date('2026-12-24T12:00:00Z');
const path = (rel: string): string => join(t.env.cwd, rel);
const read = (rel: string): string => readFileSync(path(rel), 'utf8');
const write = (rel: string, text: string): void => {
  mkdirSync(dirname(path(rel)), { recursive: true });
  writeFileSync(path(rel), text);
};
const has = (rel: string): boolean => existsSync(path(rel));

// Every file under bakery/ with its content, to prove that a command wrote nothing.
function tree(): Record<string, string> {
  const files: Record<string, string> = {};
  const walk = (dir: string): void => {
    for (const name of readdirSync(dir)) {
      const full = join(dir, name);
      if (statSync(full).isDirectory()) {
        walk(full);
      } else {
        files[relative(t.env.cwd, full)] = readFileSync(full, 'utf8');
      }
    }
  };
  walk(path('bakery'));
  return files;
}

const CRAVING = '# Craving (PRD): Export report\n\n**Verdict**: build - fine - user: "build it"\n';
const OLD_PREP =
  '---\ntitle: Export report\nstatus: in_progress\ncreatedAt: 2026-12-01T00:00:00.000Z\nupdatedAt: 2026-12-01T00:00:00.000Z\n---\n\n# Prep (PLAN): Export report\n\n**Approved**: 2026-12-02 - user: "build it" - sha: 000000000000\n\n## Delivery order\n';
const DECISIONS = '## AD-001 A decision\n\n- Date: 2026-12-01\n- Donut: kitchen/a/rise.md#landing\n';

// A donut of the old layout: Kitchen documents, a prep.md with frontmatter and a task at the folder root.
function oldDonut(slug: string): void {
  write(`bakery/kitchen/${slug}/craving.md`, CRAVING);
  write(`bakery/kitchen/${slug}/flavor.md`, '# Flavor (SPEC): x\n');
  write(`bakery/kitchen/${slug}/rise.md`, '# Rise (TECH REVIEW): x\n');
  write(`bakery/bench/${slug}/prep.md`, OLD_PREP);
  write(`bakery/bench/${slug}/fry-01-add-the-command.yaml`, '# Fry (TASK)\ntitle: Add the command\nstatus: done\n');
}

beforeEach(() => {
  t = tempEnv();
  out = [];
  err = [];
  mkdirSync(path('bakery'));
  for (const skill of STAGE_SKILLS) {
    write(`.claude/skills/${skill}/SKILL.md`, 'x\n');
  }
});
afterEach(() => t.cleanup());

describe('one folder per donut', () => {
  it('A2 every stage reads and writes the donut folder', async () => {
    write('bakery/bench/x/donut.yaml', 'title: x\nstatus: planning\n');
    write('bakery/bench/x/craving.md', CRAVING.replace('build -', 'smaller -'));
    assert.equal(checkCravingCommand('x', { io, env: t.env }), 1);
    assert.match(err.join('\n'), /^craving\.md:/m);
    err = [];
    closeStages(t.env.cwd, 'x', 'craving');
    assert.equal(checkFlavorCommand('x', { io, env: t.env }), 1);
    assert.deepEqual(err, ['no Flavor at bakery/bench/x/flavor.md (call the skill fsd-flavor)']);
    assert.equal(checkRiseCommand('x', { io, env: t.env }), 1);
    out = [];
    err = [];
    assert.equal(donutListCommand({}, { io, env: t.env }), 0);
    assert.deepEqual(out, ['x  planning  0/0']);
    out = [];
    assert.equal(donutListCommand({ json: true }, { io, env: t.env }), 0);
    const json = JSON.parse(out.join('\n')) as { schema: number; donuts: Array<{ slug: string; status: string }> };
    assert.equal(json.schema, 2);
    assert.deepEqual(
      json.donuts.map((donut) => [donut.slug, donut.status]),
      [['x', 'planning']],
    );
  });

  it('A2 every stage reads and writes the donut folder: fsd approve writes the document in the folder', async () => {
    const example = readFileSync(
      join(import.meta.dirname, '..', '..', '..', 'docs/templates/examples/craving.md'),
      'utf8',
    );
    write('bakery/bench/x/donut.yaml', 'title: x\nstatus: planning\n');
    write('bakery/bench/x/craving.md', example.replace(/\n\*\*Verdict\*\*.*\n/, ''));
    const code = await approveCommand('craving', 'x', { verdict: 'bake', why: 'fine' }, { io, env: t.env });
    assert.equal(code, 0);
    assert.ok(!has('bakery/kitchen/x'));
    assert.match(read('bakery/bench/x/craving.md'), /\n\*\*Verdict\*\*: bake - fine - sha: [0-9a-f]{12}\n/);
  });

  it('A7 frys live under fry/, and takeout moves the whole folder', async () => {
    assert.equal(donutNewCommand('Export report', {}, { io, env: t.env, now }), 0);
    closeStages(t.env.cwd, 'export-report', 'prep');
    assert.equal(fryAddCommand('export-report', 'Add the command', {}, { io, env: t.env, now }), 0);
    assert.equal(out.at(-1), 'created bakery/bench/export-report/fry/01-add-the-command.yaml');
    assert.ok(has('bakery/bench/export-report/fry/01-add-the-command.yaml'));
    assert.ok(!has('bakery/bench/export-report/fry-01-add-the-command.yaml'));
    assert.equal(fryStatusCommand('export-report', '1', 'done', { io, env: t.env, now }), 0);
    write(
      'bakery/bench/export-report/donut.yaml',
      read('bakery/bench/export-report/donut.yaml').replace('status: planning', 'status: in_progress'),
    );
    const code = await donutMoveCommand('takeout', 'export-report', { io, env: t.env, now, gate: () => 0, yes: true });
    assert.equal(code, 0);
    assert.match(read('bakery/rack/export-report/fry/01-add-the-command.yaml'), /status: done/);
    assert.match(read('bakery/rack/export-report/donut.yaml'), /status: done/);
    assert.ok(!has('bakery/bench/export-report'));
  });
});

// The shipped Craving example with no verdict, ready for `fsd approve craving`.
const EXAMPLE_CRAVING = (): string =>
  readFileSync(join(import.meta.dirname, '..', '..', '..', 'docs/templates/examples/craving.md'), 'utf8').replace(
    /\n\*\*Verdict\*\*.*\n/,
    '',
  );
const declinable = (): string =>
  EXAMPLE_CRAVING().replace(
    /## Success\n[\s\S]*?\n## Out of scope/,
    '## Success\n\nNone - declined\n\n## Out of scope',
  );

describe('the Craving verdict', () => {
  it('A4 a declined Craving goes to the fridge', async () => {
    write('bakery/bench/x/donut.yaml', 'title: x\nstatus: planning\n');
    write('bakery/bench/x/craving.md', declinable());
    const flags = { verdict: 'do not build', why: 'too costly' };
    assert.equal(await approveCommand('craving', 'x', flags, { io, env: t.env }), 0);
    assert.equal(out.length, 2);
    assert.match(out[0] ?? '', /^craving approved: sha [0-9a-f]{12}$/);
    assert.equal(out[1], 'moved x to bakery/fridge');
    assert.ok(!has('bakery/bench/x'));
    assert.match(read('bakery/fridge/x/donut.yaml'), /^title: x\nstatus: declined\n/);
    assert.match(read('bakery/fridge/x/craving.md'), /^\*\*Verdict\*\*: do not build - too costly - sha: /m);
    out = [];
    assert.equal(donutListCommand({ all: true }, { io, env: t.env }), 0);
    assert.deepEqual(out, ['x  declined  0/0']);
  });

  it('A4 a declined Craving goes to the fridge: a failure leaves the donut as it was', async () => {
    write('bakery/bench/x/donut.yaml', 'title: x\nstatus: planning\n');
    write('bakery/bench/x/craving.md', declinable());
    const before = tree();
    const flags = { verdict: 'not now', why: 'later' };
    const code = await approveCommand('craving', 'x', flags, { io, env: t.env, run: { ops: failingOps(3) } });
    assert.equal(code, 1);
    assert.deepEqual(out, []);
    assert.deepEqual(tree(), before);
  });

  it('A4 a declined Craving goes to the fridge: a donut already in the fridge is refused', async () => {
    write('bakery/fridge/x/donut.yaml', 'title: x\nstatus: declined\n');
    write('bakery/fridge/x/craving.md', declinable());
    const before = tree();
    const flags = { verdict: 'bake', why: 'changed our mind' };
    assert.equal(await approveCommand('craving', 'x', flags, { io, env: t.env }), 1);
    assert.deepEqual(err, ['donut x is in bakery/fridge (run: fsd donut new "<new title>")']);
    assert.deepEqual(tree(), before);
  });

  it('A11 the verdict is bake', async () => {
    write('bakery/bench/x/donut.yaml', 'title: x\nstatus: planning\n');
    write('bakery/bench/x/craving.md', EXAMPLE_CRAVING());
    const flags = { why: 'worth it' };
    assert.equal(await approveCommand('craving', 'x', { ...flags, verdict: 'build' }, { io, env: t.env }), 1);
    assert.deepEqual(err, ['--verdict needs bake, smaller, not now or do not build']);
    assert.equal(read('bakery/bench/x/craving.md'), EXAMPLE_CRAVING());
    assert.equal(await approveCommand('craving', 'x', { ...flags, verdict: 'bake' }, { io, env: t.env }), 0);
    const written = read('bakery/bench/x/craving.md');
    assert.match(written, /^\*\*Verdict\*\*: bake - worth it - sha: /m);
    write('bakery/bench/x/craving.md', written.replace('**Verdict**: bake -', '**Verdict**: build -'));
    out = [];
    assert.equal(checkCravingCommand('x', { io, env: t.env, approved: true }), 0);
    assert.deepEqual(out, ['craving check: ok']);
  });
});

describe('fsd donut discard', () => {
  it('A6 discard removes the bench folder only with --yes', () => {
    write('bakery/bench/x/donut.yaml', 'title: x\nstatus: planning\n');
    write('bakery/bench/x/craving.md', CRAVING);
    write('bakery/bench/x/fry/01-a.yaml', '# Fry (TASK)\ntitle: a\nstatus: pending\n');
    write('bakery/bench/y/donut.yaml', 'title: y\nstatus: planning\n');
    write('bakery/kitchen/decisions.md', DECISIONS);
    const before = tree();
    assert.equal(donutDiscardCommand('x', false, { io, env: t.env }), 1);
    assert.deepEqual(err, ['would remove bakery/bench/x/ (3 files) (run: fsd donut discard x --yes)']);
    assert.deepEqual(tree(), before);
    assert.equal(donutDiscardCommand('x', true, { io, env: t.env }), 0);
    assert.deepEqual(out, ['removed x']);
    assert.ok(!has('bakery/bench/x'));
    const left = Object.fromEntries(Object.entries(before).filter(([file]) => !file.startsWith('bakery/bench/x/')));
    assert.deepEqual(tree(), left);
  });

  it('A6 discard removes the bench folder only with --yes: a donut in the rack or the fridge is refused', () => {
    write('bakery/rack/r/donut.yaml', 'title: r\nstatus: done\n');
    write('bakery/fridge/f/donut.yaml', 'title: f\nstatus: archived\n');
    const before = tree();
    assert.equal(donutDiscardCommand('r', true, { io, env: t.env }), 1);
    assert.equal(donutDiscardCommand('f', true, { io, env: t.env }), 1);
    assert.deepEqual(err, [
      'donut r is in bakery/rack: discard works only in bakery/bench',
      'donut f is in bakery/fridge: discard works only in bakery/bench',
    ]);
    assert.deepEqual(tree(), before);
  });

  it('A6 discard removes the bench folder only with --yes: a linked folder is never followed', () => {
    write('outside/keep.md', 'keep me\n');
    mkdirSync(path('bakery/bench'), { recursive: true });
    symlinkSync(path('outside'), path('bakery/bench/l'));
    assert.equal(donutDiscardCommand('l', true, { io, env: t.env }), 1);
    assert.deepEqual(err, ['bakery/bench/l is not a real folder of bakery/bench']);
    assert.equal(read('outside/keep.md'), 'keep me\n');
    assert.ok(has('bakery/bench/l'));
  });
});

describe('a planning donut', () => {
  it('A13 a planning donut is not taken out', async () => {
    assert.equal(donutNewCommand('Export report', {}, { io, env: t.env, now }), 0);
    const before = tree();
    for (const yes of [false, true]) {
      err = [];
      assert.equal(await donutMoveCommand('takeout', 'export-report', { io, env: t.env, now, yes }), 1);
      assert.deepEqual(err, [
        'Craving not closed (call the skill fsd-craving, then fsd approve craving export-report)',
      ]);
    }
    assert.deepEqual(tree(), before);
    assert.ok(!has('bakery/rack/export-report'));
  });
});

describe('fsd donut migrate', () => {
  it('A8 migrate leaves one folder per donut', async () => {
    oldDonut('a');
    write('bakery/kitchen/b/craving.md', '# Craving (PRD): Bake bread\n');
    write('bakery/kitchen/c/craving.md', '# Craving (PRD): c\n\n**Verdict**: not now - later - user: "not now"\n');
    write('bakery/kitchen/a/.notes', 'a dot-file\n');
    assert.equal(await donutMigrateCommand({ io, env: t.env, now }), 0);
    assert.deepEqual(out, ['migrated a', 'migrated b', 'migrated c', 'migrate: 3 donut(s)']);
    assert.ok(!has('bakery/kitchen/a') && !has('bakery/kitchen/b') && !has('bakery/kitchen/c'));
    for (const file of ['craving.md', 'flavor.md', 'rise.md', '.notes', 'prep.md', 'fry/01-add-the-command.yaml']) {
      assert.ok(has(`bakery/bench/a/${file}`), file);
    }
    assert.ok(!has('bakery/bench/a/fry-01-add-the-command.yaml'));
    assert.equal(
      read('bakery/bench/a/donut.yaml'),
      'title: Export report\nstatus: in_progress\ncreatedAt: 2026-12-01T00:00:00.000Z\nupdatedAt: 2026-12-01T00:00:00.000Z\n',
    );
    assert.ok(read('bakery/bench/a/prep.md').startsWith('\n# Prep (PLAN): Export report\n'));
    assert.equal(approvalSha(read('bakery/bench/a/prep.md')), approvalSha(OLD_PREP));
    assert.match(read('bakery/bench/b/donut.yaml'), /^title: Bake bread\nstatus: planning\n/);
    assert.match(read('bakery/fridge/c/donut.yaml'), /^title: c\nstatus: declined\n/);
    out = [];
    assert.equal(await donutMigrateCommand({ io, env: t.env, now }), 0);
    assert.deepEqual(out, ['migrate: nothing to do']);
    out = [];
    assert.equal(donutListCommand({ all: true }, { io, env: t.env }), 0);
    assert.deepEqual(out, ['a  in_progress  1/1', 'b  planning     0/0', 'c  declined     0/0']);
  });

  it('A8 migrate leaves one folder per donut: a donut.yaml already there stays, and the frontmatter goes', async () => {
    const meta = 'title: Mine\nstatus: planning\ncreatedAt: x\nupdatedAt: x\n';
    write('bakery/bench/a/donut.yaml', meta);
    write('bakery/bench/a/prep.md', OLD_PREP);
    assert.equal(await donutMigrateCommand({ io, env: t.env, now }), 0);
    assert.deepEqual(out, ['migrated a', 'migrate: 1 donut(s)']);
    assert.equal(read('bakery/bench/a/donut.yaml'), meta);
    assert.ok(read('bakery/bench/a/prep.md').startsWith('\n# Prep (PLAN): Export report\n'));
    assert.equal(approvalSha(read('bakery/bench/a/prep.md')), approvalSha(OLD_PREP));
    out = [];
    assert.equal(await donutMigrateCommand({ io, env: t.env, now }), 0);
    assert.deepEqual(out, ['migrate: nothing to do']);
  });

  it('A8 migrate leaves one folder per donut: a Prep and tasks in the Kitchen folder move in one run', async () => {
    write('bakery/kitchen/a/prep.md', OLD_PREP);
    write('bakery/kitchen/a/fry-01-add-the-command.yaml', '# Fry (TASK)\ntitle: Kitchen\nstatus: pending\n');
    const before = tree();
    assert.equal(await donutMigrateCommand({ io, env: t.env, now, run: { ops: failingOps(3) } }), 1);
    assert.deepEqual(tree(), before);
    write('bakery/bench/b/fry-01-x.yaml', '# Fry (TASK)\ntitle: Bench\nstatus: pending\n');
    write('bakery/kitchen/b/fry-01-x.yaml', '# Fry (TASK)\ntitle: Kitchen\nstatus: pending\n');
    out = [];
    err = [];
    assert.equal(await donutMigrateCommand({ io, env: t.env, now }), 0);
    assert.deepEqual(out, [
      'migrated a',
      'migrated b',
      'kept bakery/kitchen/b/fry-01-x.yaml as bakery/bench/b/fry/01-x-2.yaml',
      'migrate: 2 donut(s)',
    ]);
    assert.match(read('bakery/bench/a/donut.yaml'), /^title: Export report\nstatus: in_progress\n/);
    assert.ok(read('bakery/bench/a/prep.md').startsWith('\n# Prep (PLAN): Export report\n'));
    assert.match(read('bakery/bench/a/fry/01-add-the-command.yaml'), /title: Kitchen/);
    assert.match(read('bakery/bench/b/fry/01-x.yaml'), /title: Bench/);
    assert.ok(!has('bakery/kitchen/a') && !has('bakery/kitchen/b'));
    out = [];
    assert.equal(await donutMigrateCommand({ io, env: t.env, now }), 0);
    assert.deepEqual(out, ['migrate: nothing to do']);
  });

  it('A9 migrate never overwrites', async () => {
    oldDonut('a');
    write('bakery/bench/a/flavor.md', 'already here\n');
    write('bakery/bench/a/flavor-2.md', 'also here\n');
    write('bakery/bench/a/fry/01-add-the-command.yaml', '# Fry (TASK)\ntitle: Other\nstatus: pending\n');
    assert.equal(await donutMigrateCommand({ io, env: t.env, now }), 0);
    assert.deepEqual(out, [
      'migrated a',
      'kept bakery/kitchen/a/flavor.md as bakery/bench/a/flavor-3.md',
      'kept bakery/bench/a/fry-01-add-the-command.yaml as bakery/bench/a/fry/01-add-the-command-2.yaml',
      'migrate: 1 donut(s)',
    ]);
    assert.equal(read('bakery/bench/a/flavor.md'), 'already here\n');
    assert.equal(read('bakery/bench/a/flavor-2.md'), 'also here\n');
    assert.equal(read('bakery/bench/a/flavor-3.md'), '# Flavor (SPEC): x\n');
    assert.match(read('bakery/bench/a/fry/01-add-the-command.yaml'), /title: Other/);
  });

  it('A10 migrate leaves the project decisions alone', async () => {
    oldDonut('a');
    write('bakery/kitchen/decisions.md', DECISIONS);
    write('bakery/kitchen/rules.md', 'rules\n');
    assert.equal(await donutMigrateCommand({ io, env: t.env, now }), 0);
    assert.equal(read('bakery/kitchen/decisions.md'), DECISIONS);
    assert.equal(read('bakery/kitchen/rules.md'), 'rules\n');
  });

  it('A14 a donut that cannot migrate is undone', async () => {
    oldDonut('a');
    write('bakery/kitchen/a/sub/notes.md', 'a folder in the Kitchen\n');
    write('bakery/kitchen/b/craving.md', '# Craving (PRD): b\n');
    const before = tree();
    assert.equal(await donutMigrateCommand({ io, env: t.env, now }), 1);
    assert.deepEqual(err, ['not migrated a: bakery/kitchen/a/sub is a folder']);
    assert.deepEqual(out, ['migrated b', 'migrate: 1 donut(s)']);
    const after = tree();
    for (const [file, text] of Object.entries(before).filter(([file]) => !file.includes('/b/'))) {
      assert.equal(after[file], text, file);
    }
    assert.ok(has('bakery/bench/b/craving.md'));
  });

  it('A14 a donut that cannot migrate is undone: a failure half way puts every file back', async () => {
    oldDonut('a');
    const before = tree();
    const code = await donutMigrateCommand({ io, env: t.env, now, run: { ops: failingOps(4) } });
    assert.equal(code, 1);
    assert.match(err.join('\n'), /^not migrated a: /);
    assert.deepEqual(out, ['migrate: 0 donut(s)']);
    assert.deepEqual(tree(), before);
  });
});

describe('the old layout', () => {
  it('A12 old layout stops the other commands', async () => {
    oldDonut('a');
    const before = tree();
    const refusal = 'donut a uses the old layout (run: fsd donut migrate)';
    const runs: Array<[string, () => number | Promise<number>]> = [
      ['fry add', () => fryAddCommand('a', 'Next', {}, { io, env: t.env, now })],
      ['fry done', () => fryStatusCommand('a', '1', 'done', { io, env: t.env, now })],
      ['check craving', () => checkCravingCommand('a', { io, env: t.env })],
      ['check flavor', () => checkFlavorCommand('a', { io, env: t.env })],
      ['check rise', () => checkRiseCommand('a', { io, env: t.env })],
      ['check prep', () => checkPrepCommand('a', { io, env: t.env })],
      ['approve flavor', () => approveCommand('flavor', 'a', {}, { io, env: t.env })],
      ['donut new', () => donutNewCommand('a', {}, { io, env: t.env, now })],
      ['donut takeout', () => donutMoveCommand('takeout', 'a', { io, env: t.env, now, gate: () => 0 })],
      ['donut archive', () => donutMoveCommand('archive', 'a', { io, env: t.env, now })],
      ['donut discard', () => donutDiscardCommand('a', true, { io, env: t.env })],
    ];
    for (const [name, run] of runs) {
      err = [];
      assert.equal(await run(), 1, name);
      assert.deepEqual(err, [refusal], name);
    }
    assert.deepEqual(tree(), before);
  });

  it('A12 old layout stops the other commands: a donut only in the Kitchen, listed with the line on stderr', async () => {
    write('bakery/kitchen/k/craving.md', CRAVING);
    assert.equal(checkCravingCommand('k', { io, env: t.env }), 1);
    assert.deepEqual(err, ['donut k uses the old layout (run: fsd donut migrate)']);
    err = [];
    assert.equal(donutListCommand({ json: true }, { io, env: t.env }), 0);
    assert.deepEqual(err, ['donut k uses the old layout (run: fsd donut migrate)']);
    const json = JSON.parse(out.join('\n')) as { donuts: unknown[] };
    assert.deepEqual(json.donuts, [
      {
        slug: 'k',
        status: null,
        dir: 'kitchen',
        tasks: null,
        invalid: 'donut k uses the old layout (run: fsd donut migrate)',
      },
    ]);
  });
});

describe('the stage skills', () => {
  const skills = join(import.meta.dirname, '..', '..', 'skills');
  const skill = (name: string): string => readFileSync(join(skills, name, 'SKILL.md'), 'utf8');

  it('A5 the rise skill writes local and project decisions', () => {
    const step =
      /### Step 8: Record the accepted decisions\n([\s\S]*?)\n\*\*Expected result:\*\*/.exec(skill('fsd-rise'))?.[1] ??
      '';
    assert.match(step, /append each `## Landing` row to the donut's own `bakery\/bench\/<donut>\/decisions\.md`/);
    assert.match(step, /- Donut: <donut>\/rise\.md#landing/);
    assert.match(
      step,
      /A row marked `\(project\)` is also appended, only when the user accepts it as a project decision, to `bakery\/kitchen\/decisions\.md`/,
    );
    assert.match(step, /gains the line `- Project: AD-<NNN>`/);
    assert.match(skill('fsd-rise'), /ends its Decision cell with `\(project\)`/);
  });

  it('A4 a declined Craving goes to the fridge: the expediter lists the fridge before the first row', async () => {
    write('bakery/fridge/a/donut.yaml', 'title: A\nstatus: declined\ncreatedAt: x\nupdatedAt: x\n');
    assert.match(skill('fsd-expediter'), /First run `fsd donut list --all --json`/);
    assert.equal(donutListCommand({ all: true, json: true }, { io, env: t.env }), 0);
    const { donuts } = JSON.parse(out.join('\n')) as { donuts: Array<{ slug: string; status: string }> };
    assert.deepEqual(
      donuts.map((one) => [one.slug, one.status]),
      [['a', 'declined']],
    );
  });

  it('A2 every stage reads and writes the donut folder: no stage skill names a Kitchen folder of a donut', () => {
    const files: string[] = [];
    for (const name of readdirSync(skills)) {
      const templates = join(skills, name, 'templates');
      const names = existsSync(templates) ? readdirSync(templates).map((file) => `templates/${file}`) : [];
      for (const sub of ['SKILL.md', ...names]) {
        if (existsSync(join(skills, name, sub))) {
          files.push(join(name, sub));
        }
      }
      const cases = join(skills, '..', 'evals', name);
      for (const one of existsSync(cases) ? readdirSync(cases) : []) {
        files.push(join('..', 'evals', name, one, 'prompt.md'), join('..', 'evals', name, one, 'case.yaml'));
      }
    }
    assert.ok(files.length > 20);
    for (const file of files) {
      const text = readFileSync(join(skills, file), 'utf8');
      assert.doesNotMatch(text, /bakery\/kitchen\/(<donut>|export-[a-z]+|[a-z-]+\/(craving|flavor|rise)\.md)/, file);
      assert.doesNotMatch(text, /fry-NN|schema: 1\b/, file);
    }
    assert.match(
      skill('fsd-expediter'),
      /A brand-new delivery has no donut folder yet: run `fsd donut new "<title>"` with the user's title first/,
    );
    assert.match(skill('fsd-expediter'), /First run `fsd donut list --all --json`/);
  });
});
