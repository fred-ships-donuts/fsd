// F3.4 (T3.4.4): a denial becomes a notice to Kevin and a log entry; a technical question goes to Mel, a flow one to Kevin, and
// an author one becomes "Deadlock: author decision needed" on the ref. Each type produces the right routing.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const BIN = dirname(fileURLToPath(import.meta.url));
process.env.FSD_STATE = mkdtempSync(join(tmpdir(), 'route-'));
const { route, apply, authorComment } = await import('./fsd-route.mjs');
const M = await import('./fsd-messenger.mjs');

const to = (acts) => acts.map((a) => `${a.type}:${a.to || a.ref || a.file || ''}`);
const TABLE = [
  [
    { type: 'denial', agent: 'stuart', command: 'git push origin main', reason: 'deny' },
    ['message:kevin', 'log:denials.jsonl'],
  ],
  [{ type: 'denial', agent: 'kevin', command: 'rm -rf /' }, ['log:denials.jsonl']],
  [{ type: 'doubt', agent: 'stuart', topic: 'technical', text: 'mergeGate or fsd-merge?' }, ['message:mel']],
  [{ type: 'doubt', agent: 'mel', topic: 'technical', text: 'x' }, ['message:kevin']],
  [{ type: 'doubt', agent: 'bob', topic: 'flow', text: 'do I take #7 or #8?' }, ['message:kevin']],
  [{ type: 'doubt', agent: 'kevin', topic: 'flow', text: 'release now?', ref: '#40' }, ['comment:#40']],
  [{ type: 'doubt', agent: 'stuart', topic: 'author', text: 'can main change?', ref: '#12' }, ['comment:#12']],
  [{ type: 'doubt', agent: 'stuart', topic: 'author', text: 'no ref' }, ['error:']],
  [{ type: 'doubt', agent: 'stuart', topic: 'other', text: 'x' }, ['error:']],
  [{ type: 'nothing' }, ['error:']],
];
for (const [ev, expect] of TABLE) {
  test(`route ${ev.type}/${ev.topic || ev.agent} → ${expect.join(', ')}`, () =>
    assert.deepEqual(to(route(ev)), expect));
}

test('the author comment has the deadlock header the author watches for', () => {
  const c = authorComment({ agent: 'stuart', text: 'may I?', ref: '#12', author: 'fredericojacobi' });
  assert.match(c, /^\*\*Deadlock: author decision needed\*\*\n\n@fredericojacobi stuart needs your decision on #12\./);
  assert.match(c, /Decision \(author, <date>\)/);
});

test('apply: the message goes out through the messenger with the asker as sender; the denial is logged', async () => {
  const out = await apply(route({ type: 'denial', agent: 'stuart', command: 'git push origin main' }), {
    agent: 'stuart',
  });
  assert.deepEqual(out, ['to kevin', 'logged in denials.jsonl']);
  const { messages } = M.collect({ uidToRole: null });
  assert.equal(messages[0].from, 'stuart');
  assert.equal(messages[0].to, 'kevin');
  assert.match(messages[0].text, /git push origin main/);
  assert.equal(JSON.parse(readFileSync(join(process.env.FSD_STATE, 'denials.jsonl'), 'utf8')).agent, 'stuart');
});

const ask = (args, env = {}) =>
  spawnSync(join(BIN, 'fsd-ask'), args, {
    encoding: 'utf8',
    env: { ...process.env, FSD_AGENT: 'bob', FSD_DRY: '1', ...env },
  });
test('fsd-ask end to end (dry): flow → Kevin outbox; author → the gh comment; bad usage → 2', () => {
  process.env.FSD_STATE = mkdtempSync(join(tmpdir(), 'route-'));
  const r = ask(['flow', 'do I take #7?', '--ref', '#7'], { FSD_STATE: process.env.FSD_STATE });
  assert.equal(r.status, 0, r.stdout);
  assert.match(r.stdout, /to kevin/);
  assert.equal(readdirSync(M.outboxDir('bob')).length, 1);
  const a = ask(['author', 'can main change?', '--ref', '#12']);
  assert.equal(a.status, 0);
  assert.match(a.stdout, /\[dry\] gh issue comment 12 --body-file -/);
  assert.equal(ask(['author', 'no ref']).status, 1);
  assert.equal(ask(['technical']).status, 2);
  assert.equal(ask(['technical', 'x', '--ref', '12']).status, 2);
});

test('fsd-denied-hook tells Kevin only in a session runner', () => {
  const st = mkdtempSync(join(tmpdir(), 'route-'));
  const ev = JSON.stringify({
    hook_event_name: 'PermissionDenied',
    session_id: 's',
    tool_use_id: 't',
    tool_name: 'Bash',
    tool_input: { command: 'git push origin main' },
    cwd: '/tmp',
  });
  const hook = (runner) =>
    spawnSync(join(BIN, 'fsd-denied-hook'), {
      input: ev,
      encoding: 'utf8',
      env: { ...process.env, FSD_STATE: st, FSD_AGENT: 'stuart', FSD_RUNNER: runner },
    });
  assert.equal(hook('').status, 0);
  assert.throws(() => readdirSync(join(st, 'outbox')));
  assert.equal(hook('session').status, 0);
  assert.equal(readdirSync(join(st, 'outbox', 'stuart')).length, 1);
});
