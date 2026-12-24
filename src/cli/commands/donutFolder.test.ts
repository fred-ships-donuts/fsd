import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { approvalSha } from '../core/approval.js';
import { failingOps, tempEnv, type TempEnv } from '../engine/testkit.js';
import { approveCommand } from './approve.js';
import { checkCravingCommand, checkFlavorCommand, checkPrepCommand, checkRiseCommand } from './check.js';
import {
  donutListCommand,
  donutMigrateCommand,
  donutMoveCommand,
  donutNewCommand,
  fryAddCommand,
  fryStatusCommand,
} from './donut.js';
import type { Io } from './io.js';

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
});
afterEach(() => t.cleanup());

describe('one folder per donut', () => {
  it('A2 every stage reads and writes the donut folder', () => {
    write('bakery/bench/x/donut.yaml', 'title: x\nstatus: planning\n');
    write('bakery/bench/x/craving.md', CRAVING);
    assert.equal(checkCravingCommand('x', { io, env: t.env }), 1);
    assert.match(err.join('\n'), /^craving\.md:/m);
    err = [];
    assert.equal(checkFlavorCommand('x', { io, env: t.env }), 1);
    assert.deepEqual(err, ['no Flavor at bakery/bench/x/flavor.md (run: write the Flavor first)']);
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

  it('A2 every stage reads and writes the donut folder: fsd approve writes the document in the folder', () => {
    const example = readFileSync(
      join(import.meta.dirname, '..', '..', '..', 'docs/templates/examples/craving.md'),
      'utf8',
    );
    write('bakery/bench/x/donut.yaml', 'title: x\nstatus: planning\n');
    write('bakery/bench/x/craving.md', example.replace(/\n\*\*Verdict\*\*.*\n/, ''));
    const code = approveCommand(
      'craving',
      'x',
      { user: 'build it', verdict: 'build', why: 'fine' },
      { io, env: t.env },
    );
    assert.equal(code, 0);
    assert.ok(!has('bakery/kitchen/x'));
    assert.match(
      read('bakery/bench/x/craving.md'),
      /\n\*\*Verdict\*\*: build - fine - user: "build it" - sha: [0-9a-f]{12}\n/,
    );
  });

  it('A7 frys live under fry/, and takeout moves the whole folder', async () => {
    assert.equal(donutNewCommand('Export report', {}, { io, env: t.env, now }), 0);
    assert.equal(fryAddCommand('export-report', 'Add the command', {}, { io, env: t.env, now }), 0);
    assert.equal(out.at(-1), 'created bakery/bench/export-report/fry/01-add-the-command.yaml');
    assert.ok(has('bakery/bench/export-report/fry/01-add-the-command.yaml'));
    assert.ok(!has('bakery/bench/export-report/fry-01-add-the-command.yaml'));
    assert.equal(fryStatusCommand('export-report', '1', 'done', { io, env: t.env, now }), 0);
    write('bakery/bench/export-report/donut.yaml', 'title: Export report\nstatus: in_progress\n');
    const code = await donutMoveCommand('takeout', 'export-report', { io, env: t.env, now, gate: () => 0 });
    assert.equal(code, 0);
    assert.match(read('bakery/rack/export-report/fry/01-add-the-command.yaml'), /status: done/);
    assert.match(read('bakery/rack/export-report/donut.yaml'), /status: done/);
    assert.ok(!has('bakery/bench/export-report'));
  });
});

describe('a planning donut', () => {
  it('A13 a planning donut is not taken out', async () => {
    assert.equal(donutNewCommand('Export report', {}, { io, env: t.env, now }), 0);
    const before = tree();
    let gated = false;
    const code = await donutMoveCommand('takeout', 'export-report', {
      io,
      env: t.env,
      now,
      gate: () => {
        gated = true;
        return 0;
      },
    });
    assert.equal(code, 1);
    assert.deepEqual(err, [
      'donut export-report is planning: approve the Prep first (run: fsd approve prep export-report)',
    ]);
    assert.equal(gated, false);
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
      ['approve flavor', () => approveCommand('flavor', 'a', { user: 'looks right' }, { io, env: t.env })],
      ['donut new', () => donutNewCommand('a', {}, { io, env: t.env, now })],
      ['donut takeout', () => donutMoveCommand('takeout', 'a', { io, env: t.env, now, gate: () => 0 })],
      ['donut archive', () => donutMoveCommand('archive', 'a', { io, env: t.env, now })],
    ];
    for (const [name, run] of runs) {
      err = [];
      assert.equal(await run(), 1, name);
      assert.deepEqual(err, [refusal], name);
    }
    assert.deepEqual(tree(), before);
  });

  it('A12 old layout stops the other commands: a donut only in the Kitchen, listed with the line on stderr', () => {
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
