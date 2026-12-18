// F3.4 (T3.4.1, T3.4.5): each column produces the expected task as a message with the card; the card comes back on SessionStart and
// on each new message (UserPromptSubmit), not on every tool.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.FSD_STATE = mkdtempSync(join(tmpdir(), 'task-'));
const T = await import('./fsd-task.mjs');
const { decide } = await import('./fsd-dispatch.mjs');
const M = await import('./fsd-messenger.mjs');
const L = await import('./fsd-lib.mjs');

const BODY =
  '## What\nx\n\n## Acceptance\n- [ ] green CI merges\n- red CI refuses\n3. pending refuses\n\n## References\n- #188\n';
const issue = { number: 12, title: 'fsd-merge checks the CI', body: BODY };
const off = { state: 'off' },
  team = { kevin: off, mel: off, stuart: off, bob: off };

test('acceptanceOf reads the numbered items of "## Acceptance" only', () => {
  assert.deepEqual(T.acceptanceOf(BODY), ['green CI merges', 'red CI refuses', 'pending refuses']);
  assert.deepEqual(T.acceptanceOf('## What\nnothing'), []);
  assert.deepEqual(T.acceptanceOf('## Acceptance\n* just one'), ['just one']);
});

const EXPECT = {
  archReady: ['mel', 'architecture', 'architecture'],
  devReady: ['stuart', 'code-delivery', 'code-delivery'],
  changes: ['stuart', 'fix', 'code-delivery'],
  review: ['mel', 'review', 'review'],
};
for (const [column, [role, kind, contract]] of Object.entries(EXPECT)) {
  test(`column ${column} → ${role} gets a ${kind} card with the ${contract} contract`, () => {
    const [a] = decide({ sessions: team, cards: [{ n: 12, column, head: 'abc1234' }] });
    assert.equal(a.type, 'turn');
    assert.equal(a.to, role);
    assert.equal(a.task.kind, kind);
    const p = T.turnPrompt({ action: a, issue });
    assert.match(p, new RegExp(`^\\[fsd-cartão\\] ${kind} · #12 fsd-merge checks the CI`));
    assert.match(p, /1\. green CI merges\n2\. red CI refuses\n3\. pending refuses/);
    assert.match(p, new RegExp(`team/contracts/${contract}\\.schema\\.json`));
    assert.match(p, /Definition of Done \(all true in "dod"\): /);
    assert.match(p, /fsd-deliver <file\.json> --acceptance 3/);
  });
}
test('review with maxConcurrent 2 → Bob gets the qa card too', () => {
  const acts = decide({ sessions: team, maxConcurrent: 2, cards: [{ n: 12, column: 'review', head: 'abc1234' }] });
  assert.match(T.turnPrompt({ action: acts[1], issue }), /^\[fsd-cartão\] qa · #12/);
});

test('the turn carries the messages; a card without acceptance tells to ask Kevin; a message-only turn says to answer only if needed', () => {
  const msgs = [{ id: 'm1', from: 'mel', to: 'stuart', text: 'use mergeGate', urgent: true, ref: '#12' }];
  const [a] = decide({
    sessions: { ...team, stuart: { state: 'idle', id: 's' } },
    cards: [{ n: 12, column: 'devReady' }],
    messages: msgs,
  });
  assert.match(
    T.turnPrompt({ action: a, issue, messages: msgs, notes: ['variable name'] }),
    /Requests to address:\n- variable name[\s\S]*\[fsd-mensagens: 1\]\nmel: \[urgente\] #12: use mergeGate/,
  );
  assert.match(
    T.taskCard({ task: { kind: 'code-delivery' }, issue: { number: 3, body: '' } }),
    /has no "## Acceptance" section/,
  );
  const [only] = decide({
    sessions: { ...team, mel: { state: 'idle', id: 'm' } },
    messages: [{ id: 'x', from: 'bob', to: 'mel', text: 'hi' }],
  });
  assert.match(
    T.turnPrompt({ action: only, issue: null, messages: [{ id: 'x', from: 'bob', to: 'mel', text: 'hi' }] }),
    /bob: hi[\s\S]*Answer only if needed/,
  );
});

test('T3.4.5: the saved card comes back on SessionStart and UserPromptSubmit, not on every tool', () => {
  const card = T.taskCard({ task: { kind: 'qa', head: 'abc1234' }, issue });
  T.saveCard('bob', card);
  assert.equal(M.hook('SessionStart', {}, 'bob').hookSpecificOutput.additionalContext, card);
  L.inboxAppend('bob', 'mel', 'look at item 2');
  const u = M.hook('UserPromptSubmit', {}, 'bob').hookSpecificOutput.additionalContext;
  assert.ok(u.startsWith(card));
  assert.match(u, /mel: look at item 2/);
  assert.equal(M.hook('PostToolUse', {}, 'bob'), null);
  T.clearCard('bob');
  assert.equal(M.hook('SessionStart', {}, 'bob'), null);
});

test('validation R4: the triage card asks for fsd-issue triage, not the issue acceptance', () => {
  const card = T.taskCard({ task: { kind: 'triage' }, issue: { number: 30, body: '## Acceptance\n1. x\n' } });
  assert.match(card, /fsd-issue triage 30 --delivery/);
  assert.doesNotMatch(card, /Acceptance \(|has no "## Acceptance" section/);
});
