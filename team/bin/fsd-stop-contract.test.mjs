// T3.7.6: Stop hook tied to the contract. With an active task, ending without the valid delivery makes the turn go on ("continue: falta …");
// the valid delivery (fsd-deliver) releases it; at most 3 blocks, and then Kevin is notified. Without a task, nothing changes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, utimesSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const BIN = dirname(fileURLToPath(import.meta.url));
process.env.FSD_STATE = mkdtempSync(join(tmpdir(), 'stopc-'));
const T = await import('./fsd-task.mjs');
const M = await import('./fsd-messenger.mjs');
const fresh = () => {
  process.env.FSD_STATE = mkdtempSync(join(tmpdir(), 'stopc-'));
};
const EX = join(BIN, '..', 'contracts', 'examples', 'code-delivery', 'valid.json'); // card 12, acceptance items 1 and 2
const deliver = () =>
  spawnSync(join(BIN, 'fsd-deliver'), [EX, '--acceptance', '2'], { encoding: 'utf8', env: { ...process.env } });

test('no task → Stop passes and marks idle', () => {
  fresh();
  assert.equal(M.hook('Stop', {}, 'stuart'), null);
  assert.equal(M.sessionState('stuart').state, 'idle');
});

test('task without delivery → block with the fix; a valid fsd-deliver → Stop passes', () => {
  fresh();
  T.saveCard('stuart', 'card', { kind: 'code-delivery', n: 12, acceptance: 2 });
  const b = M.hook('Stop', {}, 'stuart');
  assert.equal(b.decision, 'block');
  assert.match(b.reason, /^continue: missing the valid delivery of code-delivery #12/);
  assert.match(b.reason, /fsd-deliver <file\.json> --acceptance 2/);
  assert.equal(M.sessionState('stuart'), null); // blocked: the turn goes on, it does not become idle
  assert.equal(deliver().status, 0);
  assert.equal(M.hook('Stop', {}, 'stuart'), null);
  assert.equal(M.sessionState('stuart').state, 'idle');
});

test('correction uses the code contract; an old delivery (before the task) does not count', () => {
  fresh();
  assert.equal(deliver().status, 0);
  const d = join(process.env.FSD_STATE, 'entregas', 'code-delivery');
  for (const x of readdirSync(d)) {
    utimesSync(join(d, x), new Date(Date.now() - 3600e3), new Date(Date.now() - 3600e3));
  }
  T.saveCard('stuart', 'card', { kind: 'fix', n: 12, acceptance: 2 });
  assert.match(M.hook('Stop', {}, 'stuart').reason, /fix #12[\s\S]*code-delivery\.schema\.json/);
});

test('after 3 blocks the 4th Stop passes and Kevin gets a message', () => {
  fresh();
  T.saveCard('bob', 'card', { kind: 'qa', n: 7, acceptance: 1 });
  for (let i = 0; i < 3; i++) {
    assert.equal(M.hook('Stop', { stop_hook_active: i > 0 }, 'bob').decision, 'block');
  }
  assert.equal(M.hook('Stop', { stop_hook_active: true }, 'bob'), null);
  const { messages } = M.collect({ uidToRole: null });
  assert.equal(messages[0].to, 'kevin');
  assert.match(messages[0].text, /bob ended the turn without the valid delivery of qa #7 after 3 notices/);
});

test('through fsd-session-hook (session runner) the block comes out as the Stop JSON', () => {
  fresh();
  T.saveCard('mel', 'card', { kind: 'review', n: 9, acceptance: 1 });
  const r = spawnSync(join(BIN, 'fsd-session-hook'), {
    input: JSON.stringify({ hook_event_name: 'Stop', session_id: 'm' }),
    encoding: 'utf8',
    env: { ...process.env, FSD_AGENT: 'mel', FSD_RUNNER: 'session' },
  });
  assert.equal(r.status, 0);
  const o = JSON.parse(r.stdout);
  assert.equal(o.decision, 'block');
  assert.match(o.reason, /review #9/);
  const old = spawnSync(join(BIN, 'fsd-session-hook'), {
    input: JSON.stringify({ hook_event_name: 'Stop' }),
    encoding: 'utf8',
    env: { ...process.env, FSD_AGENT: 'mel', FSD_RUNNER: '' },
  });
  assert.equal(old.stdout, '');
});
