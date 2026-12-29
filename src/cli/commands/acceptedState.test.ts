import assert from 'node:assert/strict';
import { chmodSync, readFileSync, rmSync, truncateSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { closeFry, closeStages, tempEnv, type TempEnv, writeProjectFile } from '../engine/testkit.js';
import { checkFryCommand, checkTakeoutCommand } from './check.js';
import { fryAddCommand, fryStatusCommand } from './donut.js';
import type { Io } from './io.js';

// The last state of the tests that `fsd check fry` accepted, from the first task to the takeout
// (donut the-user-owns-versioning, flavor.md A7, A8 and A9).

let t: TempEnv;
let out: string[];
let err: string[];
const io: Io = { out: (line) => out.push(line), err: (line) => err.push(line) };
const write = (rel: string, text: string): void => writeProjectFile(t.env.cwd, rel, text);
const read = (rel: string): string => readFileSync(join(t.env.cwd, rel), 'utf8');
const quiet = (run: () => number): number => {
  out = [];
  err = [];
  return run();
};
const add = (): number => quiet(() => fryAddCommand('login', 'One', {}, { io, env: t.env }));
const start = (n = '1'): number => quiet(() => fryStatusCommand('login', n, 'in_progress', { io, env: t.env }));
const fry = (...testDeleted: string[]): number =>
  quiet(() => checkFryCommand('login', { testDeleted }, { io, env: t.env, platform: 'linux' }));
// Every task closed first, two at least: the takeout reads the tests only when the Fry is closed.
const takeout = (): number =>
  quiet(() => {
    closeFry(t.env.cwd, 'login', 2);
    return checkTakeoutCommand('login', { io, env: t.env });
  });

const TEST = "it('A1 x', () => {\n  assert.equal(f(), 1);\n});\n";
const WEAK = "it('A1 x', () => {\n  f();\n});\n";
const DROPPED = 'test files: assertions dropped: 1 removed, 0 added';
const STATE = 'bakery/bench/login/accepted.json';
const LOST = 'the starting point of login is missing or was changed by hand (put accepted.json back)';
const NONE = 'no starting point for login (run: fsd fry start login <n>)';

beforeEach(() => {
  t = tempEnv();
  write('bakery/bench/login/donut.yaml', 'title: Login # kept\nstatus: in_progress\ncreatedAt: x\nupdatedAt: x\n');
  for (const file of ['proofs.md', 'taste.md']) {
    write(`bakery/bench/login/${file}`, 'x\n');
  }
  closeStages(t.env.cwd, 'login', 'prep');
  write('src/a.test.js', TEST);
});
afterEach(() => t.cleanup());

describe('the accepted state', () => {
  it('A7 a weakened test is refused', () => {
    assert.equal(add(), 0);
    write('src/a.test.js', WEAK);
    assert.equal(fry(), 1);
    assert.deepEqual(err, [DROPPED, 'fry check: 1 problem(s)']);
    assert.equal(takeout(), 1);
    assert.ok(err.includes(DROPPED), 'the takeout makes the same comparison');
    write('src/a.test.js', TEST);
    assert.equal(fry(), 0);
    assert.deepEqual(out, ['fry check: ok']);
    assert.equal(takeout(), 1);
    assert.ok(!err.includes(DROPPED));
  });

  it('A7 a test written in one task and weakened in the next is refused', () => {
    assert.equal(add(), 0);
    write('src/b.test.js', TEST);
    assert.equal(fry(), 0);
    assert.equal(
      quiet(() => fryStatusCommand('login', '1', 'done', { io, env: t.env })),
      0,
    );
    assert.equal(add(), 0);
    assert.equal(start('2'), 0);
    write('src/b.test.js', WEAK);
    assert.equal(fry(), 1);
    assert.equal(err[0], DROPPED);
  });

  it('A7 a refusal does not become the accepted state', () => {
    assert.equal(add(), 0);
    write('src/a.test.js', WEAK);
    assert.equal(fry(), 1);
    assert.equal(fry(), 1, 'the second time is refused too');
  });

  it('A7 a deleted test is refused, and accepted with its reason', () => {
    assert.equal(add(), 0);
    rmSync(join(t.env.cwd, 'src/a.test.js'));
    assert.equal(fry(), 1);
    assert.equal(err[0], 'src/a.test.js: test file deleted (run again with --test-deleted "src/a.test.js - <why>")');
    assert.equal(fry('src/a.test.js'), 1);
    assert.deepEqual(err, ['--test-deleted "src/a.test.js": write "<path> - <why>"']);
    assert.equal(fry('src/a.test.js - A1 left the Flavor'), 0);
    assert.equal(fry(), 0, 'the reason is given once');
  });

  it('A7 a test made unreadable is refused as a deleted one', () => {
    add();
    chmodSync(join(t.env.cwd, 'src/a.test.js'), 0);
    assert.equal(fry(), 1);
    assert.match(err[0] ?? '', /^src\/a\.test\.js: test file deleted/);
  });

  it('A8 the starting point is not recorded twice', () => {
    assert.equal(add(), 0);
    const first = read(STATE);
    write('src/a.test.js', WEAK);
    assert.equal(start(), 0);
    assert.equal(add(), 0);
    assert.equal(read(STATE), first);
    assert.equal(fry(), 1);
    for (const change of [
      () => rmSync(join(t.env.cwd, STATE)),
      () => write(STATE, first.replace('"assertions": 1', '"assertions": 0')),
    ]) {
      change();
      for (const run of [start, add, fry, takeout]) {
        assert.equal(run(), 1);
        assert.deepEqual(err, [LOST]);
      }
    }
    write(STATE, first);
    write('src/a.test.js', TEST);
    assert.equal(fry(), 0);
    assert.match(read('bakery/bench/login/donut.yaml'), /^title: Login # kept\n[\s\S]*^accepted: "[0-9a-f]{12}"$/m);
  });

  it('A8 a formatter that moves the white space of accepted.json changes nothing', () => {
    add();
    write(STATE, `${JSON.stringify(JSON.parse(read(STATE)), null, 4)}\n\n`);
    assert.equal(fry(), 0);
    write(STATE, '{');
    assert.equal(fry(), 1);
    assert.deepEqual(err, [LOST]);
  });

  it('A8 a hash taken out of donut.yaml does not record the starting point again', () => {
    add();
    const first = read(STATE);
    write('src/a.test.js', WEAK);
    const donut = 'bakery/bench/login/donut.yaml';
    write(donut, read(donut).replace(/^accepted: .*\n/m, ''));
    assert.equal(start(), 0);
    assert.equal(read(STATE), first);
    assert.equal(fry(), 1);
    assert.deepEqual(err, [DROPPED, 'fry check: 1 problem(s)']);
  });

  it('A7 a file too big to be source does not stop the check, and a test made that big is refused', () => {
    write('model.bin', '');
    truncateSync(join(t.env.cwd, 'model.bin'), 2 ** 31 + 1);
    write('dump.sql', 'x');
    truncateSync(join(t.env.cwd, 'dump.sql'), 2 ** 29 + 1);
    assert.equal(add(), 0);
    assert.equal(fry(), 0);
    write('src/a.test.js', TEST + ' '.repeat(10 * 1024 * 1024));
    assert.equal(fry(), 1);
    assert.match(err[0] ?? '', /^src\/a\.test\.js: test file deleted/);
  });

  it('A9 a delivery in progress goes on', () => {
    write('bakery/bench/login/fry/01-one.yaml', 'title: One\nstatus: in_progress\ncreatedAt: x\nupdatedAt: x\n');
    for (const run of [fry, takeout]) {
      assert.equal(run(), 1);
      assert.deepEqual(err, [NONE]);
    }
    write('bakery/bench/login/fry/01-one.yaml', 'title: One\nstatus: in_progress\ncreatedAt: x\nupdatedAt: x\n');
    rmSync(join(t.env.cwd, 'bakery/bench/login/fry/01-task.yaml'));
    assert.equal(start(), 0);
    assert.deepEqual(out, ['task 01 already in_progress']);
    assert.equal(fry(), 0);
  });

  it('A9 a state written by a newer fsd is refused, not replaced', () => {
    assert.equal(add(), 0);
    const text = read(STATE).replace('"schema": 1', '"schema": 2');
    write(STATE, text);
    assert.equal(fry(), 1);
    assert.equal(read(STATE), text);
  });

  it('A7 refuses Windows for now', () => {
    assert.equal(
      quiet(() => checkFryCommand('login', {}, { io, env: t.env, platform: 'win32' })),
      1,
    );
    assert.deepEqual(err, ['fsd check runs on Unix only for now']);
  });
});
