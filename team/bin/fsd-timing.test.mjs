import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// timing() caches per process: each case runs fsd-timing.mjs in its own process, with a temporary FSD_STATE
// (agents.json is the repository's, so the tests compare against the value without a local file).
const BIN = join(dirname(fileURLToPath(import.meta.url)), 'fsd-timing.mjs');
const dirs = [];
afterEach(() => {
  while (dirs.length) {
    rmSync(dirs.pop(), { recursive: true, force: true });
  }
});
function run(local, keys, env = {}) {
  const d = mkdtempSync(join(tmpdir(), 'fsd-timing-'));
  dirs.push(d);
  if (local !== undefined) {
    writeFileSync(join(d, 'agents.local.json'), typeof local === 'string' ? local : JSON.stringify(local));
  }
  const clean = { ...process.env };
  for (const k of ['FSD_READY_GRACE', 'FSD_STOP_WAIT']) {
    delete clean[k];
  }
  const r = spawnSync(process.execPath, [BIN, ...keys], { encoding: 'utf8', env: { ...clean, FSD_STATE: d, ...env } });
  return { code: r.status, out: r.stdout.trim().split('\n'), err: r.stderr };
}

test('no agents.local.json: agents.json applies', () => {
  const r = run(undefined, ['readyGraceMin']);
  assert.equal(r.code, 0);
  assert.ok(Number(r.out[0]) > 0);
});

test('local timing overrides agents.json', () => {
  const r = run({ timing: { readyGraceMin: 3 } }, ['readyGraceMin']);
  assert.equal(r.code, 0);
  assert.equal(r.out[0], '3');
});

test('field-by-field merge: turn.idleMin alone does not erase the rest of turn', () => {
  const base = run(undefined, ['turn.silentMin', 'turn.idleMin']);
  const r = run({ timing: { turn: { idleMin: 42 } } }, ['turn.silentMin', 'turn.idleMin']);
  assert.equal(r.code, 0);
  assert.deepEqual(r.out, [base.out[0], '42']);
});

test('environment variable wins over local', () => {
  const r = run({ timing: { readyGraceMin: 3 } }, ['readyGraceMin'], { FSD_READY_GRACE: '7' });
  assert.equal(r.out[0], '7');
});

test('invalid JSON in local: ignores local with a warning and agents.json applies (does not crash the supervisor)', () => {
  const base = run(undefined, ['readyGraceMin']);
  const r = run('{ "timing": ', ['readyGraceMin']);
  assert.equal(r.code, 0);
  assert.equal(r.out[0], base.out[0]);
  assert.match(r.err, /agents\.local\.json.*invalid.*using agents\.json/);
});

test('local that zeroes a required field: ignores local with a warning naming the field', () => {
  const base = run(undefined, ['readyGraceMin', 'turn.idleMin']);
  const r = run({ timing: { readyGraceMin: 0, turn: { idleMin: 42 } } }, ['readyGraceMin', 'turn.idleMin']);
  assert.equal(r.code, 0);
  assert.deepEqual(r.out, base.out);
  assert.match(r.err, /agents\.local\.json → timing leaves invalid: readyGraceMin; using agents\.json/);
});

// agents.json is read next to the script: to drop a key from it, the test runs a copy of fsd-timing.mjs (and of
// fsd-local.mjs, which it imports) in a temporary tree, since no variable swaps the config file.
function runWith(mutate, keys) {
  const d = mkdtempSync(join(tmpdir(), 'fsd-timing-tree-'));
  dirs.push(d);
  mkdirSync(join(d, 'bin'));
  for (const f of ['fsd-timing.mjs', 'fsd-local.mjs']) {
    copyFileSync(join(dirname(BIN), f), join(d, 'bin', f));
  }
  const cfg = JSON.parse(readFileSync(join(dirname(BIN), '..', 'agents.json'), 'utf8'));
  mutate(cfg.timing);
  writeFileSync(join(d, 'agents.json'), JSON.stringify(cfg));
  const r = spawnSync(process.execPath, [join(d, 'bin', 'fsd-timing.mjs'), ...keys], {
    encoding: 'utf8',
    env: { ...process.env, FSD_STATE: d },
  });
  return { code: r.status, out: r.stdout.trim(), err: r.stderr };
}

test('a missing required key fails with its name', () => {
  const r = runWith((t) => delete t.query.answerMin, ['query.judgeMin']);
  assert.equal(r.code, 2);
  assert.equal(r.out, '');
  assert.match(r.err, /^fsd-timing: agents\.json → timing is missing query\.answerMin\n$/);
});

test('a required key that is not a number fails like a missing one', () => {
  const r = runWith((t) => (t.tray.maxItems = '7'), ['tray.maxItems']);
  assert.equal(r.code, 2);
  assert.match(r.err, /^fsd-timing: agents\.json → timing is missing tray\.maxItems\n$/);
});

test('the new flow keys come from the shipped agents.json', () => {
  const keys = [
    'turn.maxRetries',
    'query.answerMin',
    'query.judgeMin',
    'query.adversaryMin',
    'query.adversaryRetryMin',
  ];
  keys.push('gate.timeoutMin', 'gate.maxRounds', 'step.maxMin', 'step.normalMin', 'step.mergeHintMin');
  keys.push('step.splitHintMin', 'stepReview.maxMin', 'fix.maxMin', 'call.fireMin', 'tray.maxItems');
  keys.push('tray.recommendedItems');
  const r = run(undefined, keys);
  assert.equal(r.code, 0);
  assert.deepEqual(r.out, ['3', '5', '3', '10', '2', '3', '2', '30', '12', '5', '20', '10', '10', '30', '7', '4']);
});

test('agents.local.json overrides a new flow key', () => {
  const r = run({ timing: { query: { answerMin: 8 } } }, ['query.answerMin', 'query.judgeMin']);
  assert.equal(r.code, 0);
  assert.deepEqual(r.out, ['8', '3']);
});
