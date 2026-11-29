import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fail, pass, waiting, coolingRoles, prune, sigOf, BACKOFF } from './fsd-failures.mjs';
const T = 1e12,
  MIN = 60000,
  turn = (to = 'mel', key = 'k') => ({ type: 'turn', to, task: { key } });
const times = (a, n, o) => {
  let s = {},
    out = [];
  for (let i = 0; i < n; i++) {
    const r = fail(s, a, `e${i}`, T + i, o);
    s = r.store;
    out.push(r.tell);
  }
  return { s, out };
};
test('signature: type, target and task; a different task or PR is another one', () => {
  assert.equal(sigOf(turn()), 'turn|mel|k');
  assert.equal(sigOf({ type: 'merge', n: 8 }), 'merge|8|');
  assert.equal(sigOf({ type: 'judge', ref: '#3' }), 'judge|#3|');
  assert.equal(sigOf({ type: 'pull', n: 4, column: 'devReady' }), 'pull|4|devReady');
  assert.equal(sigOf({ type: 'turn', to: 'bob', ids: ['a'] }), 'turn|bob|');
});
test('who is told: Kevin at 3, author at 10; Kevin himself → author at 3; a soft one never goes to the author', () => {
  assert.deepEqual(times(turn(), 11).out, [null, null, 'kevin', null, null, null, null, null, null, 'author', null]);
  assert.deepEqual(times(turn('kevin'), 10).out.filter(Boolean), ['author', 'author']);
  assert.deepEqual(times({ type: 'merge', n: 1 }, 12, { soft: true }).out.filter(Boolean), ['kevin']);
  assert.deepEqual(times({ type: 'turn', to: 'kevin' }, 4, { soft: true }).out.filter(Boolean), ['kevin']);
});
test('waits grow up to 30 min; the first retry is in the next round', () => {
  let s = {};
  BACKOFF.concat([30, 30]).forEach((m, i) => {
    const r = fail(s, turn(), 'x', T);
    s = r.store;
    assert.equal(r.entry.retryAt, T + m * MIN, String(i));
  });
  assert.equal(waiting(s, turn(), T + 30 * MIN - 1), true);
  assert.equal(waiting(s, turn(), T + 30 * MIN), false);
  assert.equal(waiting(s, turn('bob'), T), false);
  assert.equal(waiting(s, turn('mel', 'outra'), T), false);
  assert.equal(waiting(fail({}, turn(), 'x', T).store, turn(), T), false);
});
test('cooling: only actions of a role, the latest deadline; success and a day of silence forget', () => {
  const { s } = times(turn(), 4);
  const two = fail(s, { type: 'retire', to: 'mel' }, 'x', T).store;
  const m = times({ type: 'merge', n: 9 }, 5).s;
  assert.deepEqual(Object.keys(coolingRoles({ ...two, ...m }, T + 5)), ['mel']);
  assert.equal(coolingRoles(two, T + 5).mel, s[sigOf(turn())].retryAt);
  assert.deepEqual(coolingRoles(s, T + 60 * MIN), {});
  assert.deepEqual(pass(s, turn()), {});
  assert.equal(Object.keys(pass(s, turn('bob'))).length, 1);
  assert.deepEqual(prune(s, T + 25 * 60 * MIN), {});
  assert.equal(Object.keys(prune(s, T + MIN)).length, 1);
});
test('a store with garbage is a new store', () => {
  for (const bad of [null, undefined, [], 'x', 7]) {
    assert.equal(fail(bad, turn(), null, T).entry.n, 1);
    assert.deepEqual(pass(bad, turn()), {});
    assert.equal(waiting(bad, turn(), T), false);
    assert.deepEqual(coolingRoles(bad, T), {});
    assert.deepEqual(prune(bad, T), {});
  }
  assert.equal(fail({ 'turn|mel|k': 'x' }, turn(), 'e', T).entry.n, 1);
  assert.equal(fail({ 'turn|mel|k': { n: 'x' } }, turn(), 'e'.repeat(500), T).entry.error.length, 300);
  assert.deepEqual(coolingRoles({ a: null, b: { role: 'bob' } }, T), {});
  assert.deepEqual(prune({ a: null, b: {} }, T), {});
});
