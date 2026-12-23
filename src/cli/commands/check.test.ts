import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { tempEnv, type TempEnv } from '../engine/testkit.js';
import { checkFryCommand, checkTasteCommand, UNIX_ONLY } from './check.js';
import type { Io } from './io.js';

// `fsd check taste` and `fsd check fry` against a real git repository in a temporary folder (docs/spec/check/flavor.md).
// Each test name starts with the acceptance item it proves.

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
const read = (rel: string): string => readFileSync(join(t.env.cwd, rel), 'utf8');
const commit = (): void => {
  git('add', '-A');
  git('commit', '-q', '-m', 'x');
};

const PLAN = '---\ntitle: Login\nstatus: in_progress\ncreatedAt: x\nupdatedAt: x\n---\n\n# Login\n';
const FLAVOR = '# Login\n\n## Acceptance\n\n### A1 says hello\n### A2 says bye\n';

function donut(proofs: string): void {
  write('bakery/kitchen/login/flavor.md', FLAVOR);
  write('bakery/bench/login/prep.md', `${PLAN}\n## Proofs\n\n${proofs}\n`);
}

const taste = (name = 'login', platform: NodeJS.Platform = 'linux') =>
  checkTasteCommand(name, { io, env: t.env, platform });
const fry = (options = {}) => checkFryCommand(options, { io, env: t.env, platform: 'linux' });

beforeEach(() => {
  t = tempEnv();
  out = [];
  err = [];
  git('init', '-q');
});
afterEach(() => t.cleanup());

describe('fsd check taste', () => {
  it('A1 passes every item and writes proofs.md with HEAD, the tree, the result and one row per proof', () => {
    write('say.sh', 'echo "ok A1 says hello"; echo "ok A2 says bye"\n');
    donut('Run say: `sh say.sh`\nA1: run say | ok A1\nA2: run say | ok A2');
    commit();
    assert.equal(taste(), 0);
    const head = git('rev-parse', '--short', 'HEAD').trim();
    assert.deepEqual(out, [`HEAD: ${head}`, 'Tree: clean', 'Result: 2 pass, 0 fail']);
    const proofs = read('bakery/bench/login/proofs.md');
    assert.match(
      proofs,
      new RegExp(`\\*\\*HEAD\\*\\*: ${head}\\n\\*\\*Tree\\*\\*: clean\\n\\*\\*Result\\*\\*: 2 pass, 0 fail`),
    );
    assert.match(proofs, /\| A1 \| `run say \/ ok A1` \| pass \|\n\| A2 \| `run say \/ ok A2` \| pass \|/);
    assert.match(proofs, /`sh say.sh` - exit 0\n\n```\nok A1 says hello\nok A2 says bye\n```/);
  });
  it('A2 a red run fails its items and adds its own row; exit 1', () => {
    donut('Run say: `echo "ok A1"; exit 3`\nA1: run say | ok A1\nA2: run say | ok A2');
    commit();
    assert.equal(taste(), 1);
    assert.deepEqual(out.slice(2), [
      'Result: 1 pass, 2 fail',
      '  A2: fail - run say | ok A2',
      '  Run say: fail - exit 3 - echo "ok A1"; exit 3',
    ]);
  });
  it('A3 an item with no proof and a proof of an unknown item make the exit 1', () => {
    donut('A1: `true`\nA4: `true`');
    commit();
    assert.equal(taste(), 1);
    assert.deepEqual(out.slice(3), ['  A2: no proof - (none)', '  A4: unknown item - `true`']);
  });
  it('A4 a modified file outside bakery/ fails the check even with every proof green', () => {
    donut('A1: `true`\nA2: `true`');
    write('src/a.ts', 'one\n');
    commit();
    write('src/a.ts', 'two\n');
    assert.equal(taste(), 1);
    assert.deepEqual(out.slice(1), ['Tree: dirty - src/a.ts', 'Result: 2 pass, 1 fail']);
  });
  it('A4 a change inside bakery/ keeps the tree clean, and no repository means HEAD none', () => {
    donut('A1: `true`\nA2: `true`');
    commit();
    write('bakery/bench/login/notes.md', 'x');
    assert.equal(taste(), 0);
    rmSync(join(t.env.cwd, '.git'), { recursive: true });
    out = [];
    assert.equal(taste(), 0);
    assert.deepEqual(out, ['HEAD: none', 'Tree: clean', 'Result: 2 pass, 0 fail']);
  });
  it('A5 a Flavor with no items exits 1 with the command that fixes it; a delivered donut is told, exit 0', () => {
    donut('A1: `true`');
    write('bakery/kitchen/login/flavor.md', '# Login\n\n## Acceptance\n\nNone\n');
    assert.equal(taste(), 1);
    assert.deepEqual(err, ['no acceptance items in bakery/kitchen/login/flavor.md (run: write the Flavor first)']);
    err = [];
    write('bakery/rack/old/prep.md', PLAN.replace('in_progress', 'done'));
    assert.equal(taste('old'), 0);
    assert.deepEqual(err, []);
    assert.deepEqual(out, ['donut old already done: it is in bakery/rack, nothing to check']);
    write('bakery/fridge/older/prep.md', PLAN.replace('in_progress', 'archived'));
    out = [];
    assert.equal(taste('older'), 0);
    assert.deepEqual(out, ['donut older already archived: it is in bakery/fridge, nothing to check']);
    err = [];
    assert.equal(taste('ghost'), 1);
    assert.match(err[0] ?? '', /^donut ghost not found \(run: fsd donut list --all\)$/);
  });
  it('A5 refuses Windows for now', () => {
    assert.equal(taste('login', 'win32'), 1);
    assert.deepEqual(err, [UNIX_ONLY]);
  });
});

describe('fsd check fry', () => {
  const ONLY = 'it.' + 'only';
  beforeEach(() => {
    write('src/a.test.ts', "it('x', () => {\n  assert.equal(f(), 1);\n});\n");
    commit();
  });

  it('A6 refuses a skip marker added to a test, with the file and the line', () => {
    write('src/a.test.ts', `${ONLY}('x', () => {\n  assert.equal(f(), 1);\n});\n`);
    assert.equal(fry(), 1);
    assert.deepEqual(err, [
      `src/a.test.ts:1: test skipped or isolated: ${ONLY}('x', () => {`,
      'fry check: 1 problem(s)',
    ]);
  });
  it('A6 refuses a deleted test unless the message names it with a reason', () => {
    git('rm', '-q', 'src/a.test.ts');
    assert.equal(fry(), 1);
    assert.match(err[0] ?? '', /^src\/a\.test\.ts: test file deleted/);
    err = [];
    write('.git/MSG', 'feat: x\n\nTest deleted: src/a.test.ts - the feature is gone\n');
    assert.equal(fry({ messageFile: '.git/MSG' }), 0);
    // A commit-msg hook gets an absolute path.
    assert.equal(fry({ messageFile: join(t.env.cwd, '.git/MSG') }), 0);
    assert.deepEqual(out, ['fry check: ok', 'fry check: ok']);
  });
  it('A6 refuses a drop in assertions', () => {
    write('src/a.test.ts', "it('x', () => {\n  f();\n});\n");
    assert.equal(fry(), 1);
    assert.deepEqual(err, ['test files: assertions dropped: 1 removed, 0 added', 'fry check: 1 problem(s)']);
  });
  it('A7 accepts a test moved to a new, untracked file', () => {
    write('src/a.test.ts', '');
    write('src/b.test.ts', "it('x', () => {\n  assert.equal(f(), 1);\n});\n");
    assert.equal(fry(), 0);
    assert.deepEqual(out, ['fry check: ok']);
  });
  it('A7 with --staged ignores the changes that are not staged', () => {
    write('src/a.test.ts', `${ONLY}('x', () => {\n  assert.equal(f(), 1);\n});\n`);
    assert.equal(fry({ staged: true }), 0);
    git('add', 'src/a.test.ts');
    assert.equal(fry({ staged: true }), 1);
  });
  it('A6 outside a repository exits 1 with git init', () => {
    rmSync(join(t.env.cwd, '.git'), { recursive: true });
    assert.equal(fry(), 1);
    assert.deepEqual(err, ['not a git repository (run: git init)']);
  });
});
