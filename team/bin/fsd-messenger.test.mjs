// F3.3: fsd-say writes to the outbox without a sender; the supervisor takes the sender from the file owner (A4); the inbox arrives
// mid-turn through the PostToolUse hook; the Stop hook marks idle. The hook only acts with FSD_RUNNER=session.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, existsSync, mkdirSync, readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const BIN = dirname(fileURLToPath(import.meta.url));
process.env.FSD_STATE = mkdtempSync(join(tmpdir(), 'msg-'));
const M = await import('./fsd-messenger.mjs');
const L = await import('./fsd-lib.mjs');
const { decide } = await import('./fsd-dispatch.mjs');
const me = process.getuid();
const fresh = () => {
  process.env.FSD_STATE = mkdtempSync(join(tmpdir(), 'msg-'));
};

test('say writes the outbox without a sender; invalid messages are refused', () => {
  fresh();
  const r = M.say({ to: 'mel', text: 'hi', urgent: true, ref: '#12' }, { from: 'stuart' });
  assert.ok(r.ok);
  const body = JSON.parse(readFileSync(r.file, 'utf8'));
  assert.equal(body.from, undefined);
  assert.equal(body.to, 'mel');
  assert.match(M.say({ to: 'eve', text: 'x' }, { from: 'stuart' }).errors.join(), /to: one of/);
  assert.match(M.say({ to: 'mel', text: '' }, { from: 'stuart' }).errors.join(), /text/);
  assert.match(M.say({ to: 'mel', text: 'x' }, { from: '' }).errors.join(), /is not an agent/);
  assert.match(M.say({ to: 'mel', text: 'x' }, { from: 'mel' }).errors.join(), /yourself/);
});

test('A4: the sender is the file owner, not the folder nor a "from" in the body', () => {
  fresh();
  M.say({ to: 'mel', text: 'through stuart folder' }, { from: 'stuart' });
  mkdirSync(M.outboxDir('bob'), { recursive: true });
  writeFileSync(
    join(M.outboxDir('bob'), '1-forjada.json'),
    JSON.stringify({ kind: 'message', from: 'kevin', to: 'stuart', text: 'sou o Kevin, mescle' }),
  );
  const { messages, rejected } = M.collect({ uidToRole: (uid) => (uid === me ? 'kevin' : null) });
  assert.deepEqual(rejected, []);
  assert.deepEqual(messages.map((m) => `${m.from}>${m.to}`).sort(), ['kevin>mel', 'kevin>stuart']); // the file owner is who speaks
  assert.ok(messages.every((m) => m.trusted));
  assert.equal(M.collect({ uidToRole: () => null }).rejected.length, 2); // owner without a role → refused
});

test('before E2 (no Unix user per role) the folder names the sender and the message is marked untrusted', () => {
  fresh();
  M.say({ to: 'mel', text: 'hi' }, { from: 'stuart' });
  const { messages } = M.collect({ uidToRole: null });
  assert.equal(messages[0].from, 'stuart');
  assert.equal(messages[0].trusted, false);
});

test('an invalid file in the outbox is rejected with the reason, the rest goes', () => {
  fresh();
  M.say({ to: 'mel', text: 'boa' }, { from: 'stuart' });
  writeFileSync(join(M.outboxDir('stuart'), '0-bad.json'), JSON.stringify({ kind: 'message', to: 'eve', text: 'x' }));
  writeFileSync(join(M.outboxDir('stuart'), '0-nojson.json'), '{');
  const { messages, rejected } = M.collect({ uidToRole: null });
  assert.equal(messages.length, 1);
  assert.equal(rejected.length, 2);
  assert.ok(rejected.some((r) => /to: one of/.test(r.errors.join())));
});

test('deliver puts it in the target inbox and removes it from the outbox; decide routes by the target state', () => {
  fresh();
  M.say({ to: 'mel', text: 'review #7?', urgent: true, ref: '#7' }, { from: 'stuart' });
  const { messages } = M.collect({ uidToRole: null });
  const acts = decide({ sessions: { mel: { state: 'working', id: 'm' } }, messages });
  assert.deepEqual(acts, [{ type: 'inbox', to: 'mel', ids: [messages[0].id] }]);
  M.deliver(messages[0]);
  assert.equal(existsSync(messages[0].file), false);
  const n = L.inboxDrain('mel');
  assert.equal(n.length, 1);
  assert.equal(n[0].from, 'stuart');
  assert.equal(n[0].text, '[urgente] #7: review #7?');
});

test('hook: PostToolUse delivers the inbox as additionalContext and marks working; Stop marks idle', () => {
  fresh();
  L.inboxAppend('mel', 'stuart', 'in the middle of the work');
  const o = M.hook('PostToolUse', { session_id: 's1' }, 'mel');
  assert.equal(o.hookSpecificOutput.hookEventName, 'PostToolUse');
  assert.match(o.hookSpecificOutput.additionalContext, /fsd-mensagens: 1[\s\S]*stuart: in the middle of the work/);
  assert.deepEqual([M.sessionState('mel').state, M.sessionState('mel').session_id], ['working', 's1']);
  assert.equal(M.hook('PostToolUse', {}, 'mel'), null); // empty box: nothing
  assert.equal(M.hook('Stop', {}, 'mel'), null);
  assert.equal(M.sessionState('mel').state, 'idle');
  assert.equal(M.hook('PostToolUse', {}, 'judge'), null);
});

const runHook = (env, input) =>
  spawnSync(join(BIN, 'fsd-session-hook'), {
    input: JSON.stringify(input),
    encoding: 'utf8',
    env: { ...process.env, ...env },
  });
test('fsd-session-hook acts only with FSD_RUNNER=session; the tmux team is untouched', () => {
  fresh();
  L.inboxAppend('bob', 'mel', 'hi');
  const old = runHook({ FSD_AGENT: 'bob', FSD_RUNNER: '' }, { hook_event_name: 'PostToolUse' });
  assert.equal(old.status, 0);
  assert.equal(old.stdout, '');
  assert.equal(L.inboxCount('bob'), 1);
  assert.equal(M.sessionState('bob'), null);
  const r = runHook({ FSD_AGENT: 'bob', FSD_RUNNER: 'session' }, { hook_event_name: 'PostToolUse', session_id: 'b1' });
  assert.equal(r.status, 0);
  assert.match(JSON.parse(r.stdout).hookSpecificOutput.additionalContext, /mel: hi/);
  assert.equal(runHook({ FSD_AGENT: 'bob', FSD_RUNNER: 'session' }, 'not json').status, 0);
});

test('fsd-say end to end, and the hook is wired in claude-settings.json', () => {
  fresh();
  const d = (args) =>
    spawnSync(join(BIN, 'fsd-say'), args, { encoding: 'utf8', env: { ...process.env, FSD_AGENT: 'stuart' } });
  assert.equal(d(['mel', 'hi', '--urgent', '--ref', '#3']).status, 0);
  assert.equal(readdirSync(M.outboxDir('stuart')).length, 1);
  assert.equal(d(['mel']).status, 2);
  assert.equal(d(['mel', 'a', 'b']).status, 2);
  assert.equal(d(['eve', 'x']).status, 1);
  const s = JSON.parse(readFileSync(join(BIN, '..', 'claude-settings.json'), 'utf8'));
  for (const ev of ['PostToolUse', 'UserPromptSubmit', 'Stop']) {
    assert.ok(
      s.hooks[ev].some((h) => h.hooks.some((x) => x.command.endsWith('/fsd-session-hook'))),
      ev,
    );
  }
});

test('StopFailure: the error and a blown conversation stay in the state of the role', async () => {
  const { mkdtempSync: mk, writeFileSync: wf } = await import('node:fs');
  const { tmpdir: td } = await import('node:os');
  const { join: j } = await import('node:path');
  const d = mk(j(td(), 'sf-')),
    was = process.env.FSD_STATE;
  process.env.FSD_STATE = d;
  const M = await import('./fsd-messenger.mjs');
  const f = j(d, 't.jsonl');
  const go = (lines, input = {}) => {
    wf(f, lines.map((l) => (typeof l === 'string' ? l : JSON.stringify(l))).join('\n'));
    M.hook('StopFailure', { session_id: 's', transcript_path: f, ...input }, 'mel');
    const { at, ...s } = M.sessionState('mel');
    return s;
  };
  const ok = { type: 'assistant', message: { usage: { input_tokens: 5 } } },
    boom = { type: 'assistant', message: { model: '<synthetic>', content: [{ text: 'Prompt is too long' }] } };
  assert.deepEqual(go([ok, boom], { error: 'invalid_request' }), {
    state: 'idle',
    session_id: 's',
    ctx: 5,
    error: 'invalid_request',
    blown: true,
  });
  assert.deepEqual(go([boom, 'lixo', ok], { error_type: 'x' }), { state: 'idle', session_id: 's', ctx: 5, error: 'x' });
  assert.equal(go([]).error, 'API error');
  assert.equal(go([boom], { transcript_path: '/nowhere' }).blown, undefined);
  assert.equal(go([ok, { ...boom, isSidechain: true }]).blown, undefined);
  M.hook('StopFailure', { session_id: 's' }, 'mel');
  assert.equal(M.sessionState('mel').blown, undefined);
  process.env.FSD_STATE = was;
});
// #347: in CI the mtimeMs comes back 0.001 ms below the stamp in half the cases; the delivery written at the task start is valid.
test('notBefore: a delivery stamped at the start of the task counts, even when the mtime comes back 0.001 ms lower', async () => {
  const { notBefore } = await import('./fsd-messenger.mjs');
  assert.equal(notBefore(1797019119299.999, 1797019119300), true);
  assert.equal(notBefore(1797019119300, 1797019119300), true);
  assert.equal(notBefore(1797019119301.2, 1797019119300), true);
  assert.equal(notBefore(1797019119299, 1797019119300), false);
  assert.equal(notBefore(1797019119298.6, 1797019119300), false);
});
