import { test } from 'node:test';
import assert from 'node:assert/strict';
import { turnStuck, teamStall, cardStalls } from './fsd-vigil.mjs';
const MIN = 60000,
  now = Date.parse('2026-11-25T12:00:00Z'),
  cfg = { silentMin: 30, toolGraceMin: 2, toolDefaultMin: 40 },
  at = (m) => new Date(now - m * MIN).toISOString();
const st = (o) => turnStuck({ now, cfg, ...o });
test('turnStuck without a tool: silentMin, on the edge', () => {
  assert.equal(st({ hook: { at: at(30) } }), null);
  assert.deepEqual(st({ hook: { at: at(31) } }), { why: 'no signal', quietMin: 31 });
  assert.equal(st({ hook: { at: at(90) }, signalAt: now - 5 * MIN }), null);
  assert.equal(st({ hook: null }), null);
  assert.equal(st({ hook: {}, firstSeen: now - 10 * MIN }), null);
  assert.equal(st({ hook: { at: 'x' }, firstSeen: now - 31 * MIN }).quietMin, 31);
  assert.equal(st({ hook: { at: at(-60) } }), null);
  assert.equal(st({ hook: { at: at(31) }, firstSeen: now }).quietMin, 31); // the first sighting does not hide a turn already stuck
  assert.equal(st({ hook: { at: at(-1) } }), null);
  assert.equal(st({ hook: { at: at(31) }, signalAt: now + 60 * MIN }).quietMin, 31); // clock ahead: a little counts, a lot does not
});
test('turnStuck with tools: Bash by its own timeout, others by toolDefaultMin, names once', () => {
  const b = (m, t) => ({ tool: 'Bash', started: now - m * MIN, timeoutMs: t * MIN }),
    a = (m, tool = 'Agent') => ({ tool, started: now - m * MIN });
  assert.equal(st({ hook: { at: at(99) }, tools: [b(60, 59)] }), null);
  assert.equal(st({ hook: { at: at(99) }, tools: [b(62, 59)] }).why, 'tool Bash never ended');
  assert.equal(st({ hook: { at: at(99) }, tools: [b(20, 1)] }), null);
  assert.equal(st({ hook: { at: at(99) }, tools: [a(40)] }), null);
  assert.equal(st({ hook: { at: at(99) }, tools: [a(41), a(60), a(50, undefined)] }).why, 'tool Agent never ended');
  assert.equal(st({ hook: { at: at(99) }, tools: [a(41, null)] }).why, 'tool ? never ended');
  assert.equal(st({ hook: { at: at(31) }, tools: [b(40, 1), a(50)] }), null); // another tool alongside: the longer deadline applies
  assert.equal(st({ hook: { at: at(31) }, tools: 'junk' }).quietMin, 31);
  assert.equal(st({ hook: { at: at(31) }, tools: [null, {}, { started: 'x' }, a(-60)] }).why, 'no signal');
});
const C = { stallMin: 20, repeatMin: 240 },
  card = (o = {}) => ({ n: 5, column: 'dev', ...o });
const ts = (o) => teamStall({ now, cfg: C, cards: [card()], mem: { idleSince: now - 20 * MIN }, ...o });
test('teamStall: says the first open card after stallMin of nothing to do', () => {
  assert.match(ts({}).line, /^team stalled for 20 min with 1 open card\(s\): #5 in Developing \(stuart\)/);
  assert.equal(ts({ mem: { idleSince: now - 19 * MIN } }).line, '');
  assert.equal(ts({ mem: {} }).mem.idleSince, now);
  assert.equal(ts({ mem: undefined }).line, '');
  assert.equal(ts({ mem: { idleSince: 'x' } }).mem.idleSince, now);
});
test('teamStall: work, freeze, waits, blocked and closed columns are not a stall and reset the clock', () => {
  for (const o of [
    { sessions: { mel: { state: 'working' } } },
    { actions: [{ type: 'merge' }] },
    { frozen: true },
    { cooling: { mel: 1 } },
    { cards: [] },
    { cards: [card({ blocked: true })] },
    { cards: [card({ column: 'backlog' }), card({ column: 'done' })] },
  ]) {
    assert.deepEqual({ line: ts(o).line, idle: ts(o).mem.idleSince }, { line: '', idle: null });
  }
  for (const type of ['hold', 'inbox']) {
    assert.notEqual(ts({ actions: [{ type }], sessions: { mel: { state: 'idle' } } }).line, '');
  }
  assert.equal(teamStall({ now, cfg: C }).line, '');
});
test('teamStall: the same board again only after repeatMin; another board at once', () => {
  const m = ts({}).mem;
  assert.equal(ts({ mem: m }).line, '');
  assert.equal(ts({ mem: { ...m, toldAt: now - 239 * MIN } }).line, '');
  assert.notEqual(ts({ mem: { ...m, toldAt: now - 240 * MIN } }).line, '');
  assert.notEqual(ts({ mem: m, cards: [card({ head: 'h' })] }).line, '');
  assert.notEqual(ts({ mem: { ...m, toldAt: 'x' } }).line, '');
});
test('cardStalls: only open, not blocked, with a date, on the edge of cardMin', () => {
  const f = (o) => cardStalls({ now, cardMin: 10, cards: [card({ movedAt: now - 10 * MIN, ...o })] });
  assert.deepEqual(
    f({}).map((x) => [x.key, x.line]),
    [['card:#5', 'stalled: #5 in Developing for 10 min, owner: stuart']],
  );
  for (const o of [
    { movedAt: now - 9 * MIN },
    { movedAt: 'x' },
    { movedAt: null },
    { blocked: true },
    { column: 'done' },
    { column: 'none' },
  ]) {
    assert.deepEqual(f(o), []);
  }
  assert.notEqual(f({}).at(0).sig, f({ column: 'changes' }).at(0).sig);
  assert.deepEqual(cardStalls({ now, cardMin: 1 }), []);
});
