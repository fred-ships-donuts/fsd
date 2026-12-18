import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, readdirSync, mkdirSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
process.env.FSD_STATE = mkdtempSync(join(tmpdir(), 'ntc-'));
const N = await import('./fsd-notices.mjs');
const M = await import('./fsd-messenger.mjs');
const fresh = () => {
  process.env.FSD_STATE = mkdtempSync(join(tmpdir(), 'ntc-'));
};
test('add and list: the shape of an outbox message; urgent from the old mark; 0600', () => {
  fresh();
  const r = N.add({ to: 'kevin', text: '[urgente] now', ref: '#4' });
  assert.equal(r.ok, true);
  N.add({ to: 'mel', text: 'hi', from: 'author', urgent: true });
  const l = N.list();
  assert.deepEqual(l.rejected, []);
  assert.deepEqual(
    l.messages.map(({ from, to, text, urgent, ref, trusted }) => ({ from, to, text, urgent, ref, trusted })),
    [
      { from: 'supervisor', to: 'kevin', text: 'now', urgent: true, ref: '#4', trusted: true },
      { from: 'author', to: 'mel', text: 'hi', urgent: true, ref: undefined, trusted: true },
    ].sort((a, b) => (l.messages[0].to === a.to ? -1 : 1)),
  );
  assert.equal(statSync(l.messages[0].file).mode & 0o777, 0o600);
  M.consume(l.messages[0]);
  assert.equal(N.list().messages.length, 1);
  M.deliver(N.list().messages[0]);
  assert.deepEqual(N.list().messages, []);
});
test('the same key replaces the notice not delivered yet, only for the same role', () => {
  fresh();
  N.add({ to: 'kevin', text: 'a', key: 'k' });
  const r = N.add({ to: 'kevin', text: 'b', key: 'k' });
  assert.equal(r.replaced, true);
  N.add({ to: 'mel', text: 'c', key: 'k' });
  N.add({ to: 'kevin', text: 'd' });
  assert.deepEqual(
    N.list()
      .messages.map((m) => m.text)
      .sort(),
    ['b', 'c', 'd'],
  );
});
test('refused: unknown role, empty or missing text, unknown sender; a long text is cut', () => {
  fresh();
  for (const o of [
    { to: 'x', text: 'a' },
    { to: 'mel', text: ' ' },
    { to: 'mel' },
    { to: 'mel', text: 'a', from: 'qualquer' },
    { to: 'mel', text: '[urgente] ' },
  ]) {
    assert.equal(N.add(o).ok, false, JSON.stringify(o));
  }
  assert.deepEqual(N.list(), { messages: [], rejected: [] });
  N.add({ to: 'mel', text: 'x'.repeat(5000) });
  assert.equal(N.list().messages[0].text.length, 4000);
});
test('list: what cannot be read leaves the queue and is told; other files are left', () => {
  fresh();
  mkdirSync(N.noticesDir(), { recursive: true });
  for (const [f, v] of [
    ['1.json', '{'],
    ['2.json', 'null'],
    ['3.json', '{"to":"mel","text":5,"from":"author"}'],
    ['nota.txt', 'x'],
  ]) {
    writeFileSync(join(N.noticesDir(), f), v);
  }
  mkdirSync(join(N.noticesDir(), '4.json'));
  assert.equal(N.list().rejected.length, 4);
  assert.deepEqual(readdirSync(N.noticesDir()).sort(), ['4.json', 'nota.txt']);
});
test('rescue: the box of a role becomes notices, in order, keeping who sent; an unknown sender becomes the supervisor', () => {
  fresh();
  assert.equal(N.rescue('mel'), 0);
  mkdirSync(join(process.env.FSD_STATE, 'inbox'));
  const l = (from, text) => JSON.stringify({ t: '', from, text }) + '\n';
  writeFileSync(
    join(process.env.FSD_STATE, 'inbox', 'mel'),
    l('bob', '1') + 'lixo\n' + l('vigia', '2') + l('author', '3') + l('bob', ' '),
  );
  assert.equal(N.rescue('mel', { at: 1e12 }), 3);
  assert.deepEqual(
    N.list().messages.map((m) => [m.from, m.text]),
    [
      ['bob', '1'],
      ['supervisor', '2'],
      ['author', '3'],
    ],
  );
  assert.equal(N.rescue('mel'), 0);
});
