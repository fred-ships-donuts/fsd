import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, closeSync, ftruncateSync, mkdirSync, openSync, readFileSync, rmSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, it, type TestContext } from 'node:test';
import { approvedLine, placeApproval } from '../core/approval.js';
import { codeFiles, codeHashes, codeId } from '../core/codeFiles.js';
import { citeCode, closeFry, closeStages, tempEnv, type TempEnv, writeProjectFile } from '../engine/testkit.js';
import { checkTakeoutCommand, checkTasteCommand } from './check.js';
import { fryAddCommand, fryStatusCommand } from './donut.js';
import type { Io } from './io.js';

// The proofs hold for the code as it is now, and a finding closes with a test that exists: `fsd check taste` and
// `fsd check takeout` in a plain folder (donut the-user-owns-versioning, flavor.md A6 and A11).

const repo = join(import.meta.dirname, '..', '..', '..');
const shipped = (file: string): string => readFileSync(join(repo, 'src/skills', file), 'utf8');

let t: TempEnv;
let out: string[];
let err: string[];
const io: Io = { out: (line) => out.push(line), err: (line) => err.push(line) };
const write = (rel: string, text: string): void => writeProjectFile(t.env.cwd, rel, text);
const taste = (): number => checkTasteCommand('export-report', { io, env: t.env, platform: 'linux' });
const takeout = (): number => {
  err = [];
  citeCode(t.env.cwd, 'export-report');
  return checkTakeoutCommand('export-report', { io, env: t.env });
};
const OLD =
  'proofs.md: the code changed after the proofs (call the skill fsd-taste, then fsd check taste export-report)';

const SAY = 'echo "✔ A1 export writes a CSV file"; echo "✔ A2 empty report is refused"\n';
function delivery(script = SAY): void {
  write('test.sh', script);
  write('src/report.js', 'one\n');
  write('bakery/bench/export-report/flavor.md', shipped('fsd-flavor/templates/flavor.example.md'));
  write(
    'bakery/bench/export-report/prep.md',
    placeApproval(
      `---\ntitle: Export report\nstatus: in_progress\ncreatedAt: x\nupdatedAt: x\n---\n\n${shipped(
        'fsd-prep/templates/prep.example.md',
      )
        .replace('Run unit: `npm test`', 'Run unit: `sh test.sh`')
        .replace(/Build: .*/, 'Build: none - no build step')}`,
      approvedLine('2026-12-20'),
    ).text,
  );
  write('bakery/bench/export-report/taste.md', '# Taste\n\n## Findings\n\nNone - probed an empty report.\n');
  closeStages(t.env.cwd, 'export-report', 'prep');
  assert.equal(fryAddCommand('export-report', 'Add the export command', {}, { io, env: t.env }), 0);
  assert.equal(fryStatusCommand('export-report', '1', 'done', { io, env: t.env }), 0);
  assert.equal(fryAddCommand('export-report', 'Refuse an empty report', {}, { io, env: t.env }), 0);
  assert.equal(fryStatusCommand('export-report', '2', 'done', { io, env: t.env }), 0);
  out = [];
}
const finding = (closed: string): void =>
  write(
    'bakery/bench/export-report/taste.md',
    `# Taste\n\n## Findings\n\n| Finding | Probe | Fix | Closed |\n| --- | --- | --- | --- |\n| x | y | z | ${closed} |\n`,
  );

beforeEach(() => {
  t = tempEnv();
  out = [];
  err = [];
});
afterEach(() => t.cleanup());

describe('the code of a project', () => {
  it('A6 old proofs do not close a delivery', () => {
    delivery();
    assert.equal(taste(), 0);
    const id = codeId(codeHashes(t.env.cwd));
    assert.match(id, /^[0-9a-f]{12}$/);
    assert.deepEqual(out, [`Code: ${id}`, 'Result: 2 pass, 0 fail']);
    assert.equal(takeout(), 0);
    write('src/report.js', 'two\n');
    assert.equal(takeout(), 1);
    assert.deepEqual(err, [OLD, 'takeout check: 1 problem(s)']);
    write('src/report.js', 'one\n');
    assert.equal(takeout(), 0, 'the file went back to what it was');
    write('src/new.js', 'x\n');
    assert.equal(takeout(), 1, 'a new file is code');
    rmSync(join(t.env.cwd, 'src/new.js'));
    write('bakery/notes.md', 'x\n');
    write('node_modules/a/index.js', 'x\n');
    assert.equal(takeout(), 0, 'bakery/ and node_modules/ are not code');
  });

  it('A6 proofs written with no code id do not close a delivery', () => {
    delivery();
    assert.equal(taste(), 0);
    const file = 'bakery/bench/export-report/proofs.md';
    write(file, readFileSync(join(t.env.cwd, file), 'utf8').replace(/^\*\*Code\*\*.*$/m, '**HEAD**: abc1234'));
    assert.equal(takeout(), 1);
    assert.equal(err[0], OLD);
  });

  it('A6 a file that changes while the proofs run fails the check, and the takeout refuses those proofs', () => {
    delivery(`${SAY}echo more >> src/report.js; echo log > new.log\n`);
    assert.equal(taste(), 1);
    assert.deepEqual(out, ['Code: none', 'Result: 2 pass, 1 fail']);
    assert.deepEqual(err, ['code changed while the proofs ran: src/report.js']);
    assert.equal(takeout(), 1);
    assert.equal(err[0], OLD);
  });

  it('A6 output folders are left out only at the root or beside a manifest, and a link is not followed', () => {
    for (const file of [
      'dist/a.js',
      'src/build/hand.js',
      'packages/a/package.json',
      'packages/a/dist/a.js',
      'packages/b/target/b.js',
      'src/bakery/c.js',
      'src/node_modules/d.js',
      '.cache/e.js',
      '.env',
    ]) {
      write(file, 'x\n');
    }
    mkdirSync(join(t.env.home, 'outside'), { recursive: true });
    symlinkSync(join(t.env.home, 'outside'), join(t.env.cwd, 'link'));
    assert.deepEqual(
      codeFiles(t.env.cwd).map((file) => file.path),
      ['.env', 'link', 'packages/a/package.json', 'packages/b/target/b.js', 'src/bakery/c.js', 'src/build/hand.js'],
    );
    assert.equal(codeHashes(t.env.cwd).size, 6);
  });

  it('A6 a file or folder nobody can read, as a sandbox leaves in the project, counts as not there', () => {
    delivery();
    const before = codeId(codeHashes(t.env.cwd));
    write('.bash_profile', 'x\n');
    write('locked/a.js', 'x\n');
    chmodSync(join(t.env.cwd, '.bash_profile'), 0);
    chmodSync(join(t.env.cwd, 'locked'), 0);
    try {
      assert.equal(codeId(codeHashes(t.env.cwd)), before);
      assert.equal(fryAddCommand('export-report', 'Another', {}, { io, env: t.env }), 0);
      assert.equal(fryStatusCommand('export-report', '3', 'done', { io, env: t.env }), 0);
      assert.equal(taste(), 0);
      assert.equal(takeout(), 0);
    } finally {
      chmodSync(join(t.env.cwd, 'locked'), 0o755);
    }
  });

  it('A6 a device that a sandbox mounts over a name counts as not there', (context: TestContext) => {
    delivery();
    const cwd = t.env.cwd;
    const sandbox = ['--dev-bind', '/', '/', '--ro-bind', '/dev/null', join(cwd, '.bash_profile'), '--chdir', cwd];
    if (spawnSync('bwrap', [...sandbox, 'true']).status !== 0) {
      context.diagnostic('bwrap does not run here: only the test of an unreadable file ran');
      return;
    }
    rmSync(join(cwd, '.bash_profile'), { force: true });
    const cli = ['--import', import.meta.resolve('tsx'), join(repo, 'src/cli/fsd.ts')];
    const run = spawnSync('bwrap', [...sandbox, process.execPath, ...cli, 'check', 'fry', 'export-report'], {
      encoding: 'utf8',
    });
    assert.equal(run.stdout + run.stderr, 'fry check: ok\n');
  });

  it('A6 a file above 2 GB is hashed', () => {
    const before = codeId(codeHashes(t.env.cwd));
    const fd = openSync(join(t.env.cwd, 'model.bin'), 'w');
    ftruncateSync(fd, 2 ** 31 + 1);
    closeSync(fd);
    assert.notEqual(codeId(codeHashes(t.env.cwd)), before);
  });

  it('A6 the code id is a fixed format: another version calculates the same', () => {
    write('b.js', 'b\n');
    write('a/a.js', 'a\n');
    assert.equal(codeId(codeHashes(t.env.cwd)), '7613368151a5');
  });

  it('A11 a finding is closed by a test that exists', () => {
    const refused = 'taste.md:11: closed by neither a fix with its test nor `accepted - <why>`';
    delivery();
    write('test/export.test.js', "test('A2 refuses a header only', () => {});\n");
    assert.equal(taste(), 0);
    for (const closed of [
      'fixed - A2 refuses a header only',
      '`fixed - A2 refuses a header only`',
      'user: "known limit"',
    ]) {
      finding(closed);
      assert.equal(takeout(), 0, closed);
    }
    // No such test, no item in the name, a text that is only in the code, and the form of before.
    for (const closed of [
      'fixed - A2 nobody wrote this',
      'fixed - A2 refuses',
      'fixed - A2 ref',
      'fixed - refuses a header only',
      'fixed - one',
      'fixed',
      '9f9f9f9',
    ]) {
      finding(closed);
      assert.equal(takeout(), 1, closed);
      assert.deepEqual(err, [refused, 'takeout check: 1 problem(s)'], closed);
    }
  });
});
