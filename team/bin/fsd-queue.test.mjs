import { test } from 'node:test';
import assert from 'node:assert/strict';
import { world, PR, RV, GREEN, issue, labels } from '../setup/cmd-world.mjs';
const { STAGE: COL } = await import('./fsd-stages.mjs');
const q = (o, ...a) => {
  const r = world(o).run('fsd-queue', a);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  return r.stdout;
};
test('stuart: changes first, then the PR in conflict, the others and Ready for Development', () => {
  const o = {
    agent: 'stuart',
    board: { 1: COL.changes, 2: COL.devReady },
    prs: {
      20: PR(20, 'stuart', { reviews: [RV('mel')] }),
      21: PR(21, 'stuart', { mergeable: 'CONFLICTING' }),
      22: PR(22, 'stuart', { reviews: [RV('bob', 'CHANGES_REQUESTED')] }),
      23: PR(23, 'stuart', { reviews: [RV('mel'), RV('bob')], statusCheckRollup: GREEN }),
    },
  };
  assert.equal(
    q(o),
    'Changes Requested (Stuart): #1\nmy PR #21: conflict with develop (fsd-dev sync -C <worktree>)\nmy PR #20: approvals 1/2\nmy PR #22: changes requested (fsd-review read 22)\nmy PR #23: ready (the supervisor merges)\nReady for Development (Stuart): #2\n',
  );
});
test('reviewers see what to review and their own PRs; Mel also her column; an empty queue says so', () => {
  const prs = { 20: PR(20, 'stuart'), 30: PR(30, 'mel') };
  assert.equal(
    q({ agent: 'mel', prs, board: { 5: COL.archReady } }),
    'review: #20\nmy PR #30: approvals 0/2\nReady for Architecture (Mel): #5\n',
  );
  assert.equal(q({ agent: 'bob', prs }), 'review: #20 #30\n');
  for (const a of ['mel', 'stuart', 'bob', 'kevin']) {
    assert.equal(q({ agent: a }), 'nothing in the queue\n', a);
  }
  assert.equal(q({ agent: '', prs }, 'fsd-bob'), 'review: #20 #30\n');
});
test('kevin: decisions, Backlog (blocked, standing and reserved apart), solved blocks and ready PRs', () => {
  const o = {
    agent: 'kevin',
    board: { 1: COL.backlog, 39: COL.backlog, 3: COL.backlog, 147: COL.backlog },
    issues: {
      1: issue(1),
      3: issue(3, { labels: labels('blocked'), comments: [{ body: 'Blocked by #8: x' }] }),
      8: issue(8, { state: 'CLOSED' }),
      7: issue(7, { labels: labels('decision') }),
      39: issue(39, { labels: labels('decision') }),
      147: issue(147, { title: 'Alerts (standing issue)' }),
    },
    prs: { 23: PR(23, 'stuart', { reviews: [RV('mel'), RV('bob')], statusCheckRollup: GREEN }), 24: PR(24, 'kevin') },
  };
  const out = q(o);
  assert.match(out, /^my PR #24: approvals 0\/2\ndecision: #7 \(fsd-issue decide\)\n/);
  assert.match(out, /Backlog: #1/);
  assert.match(out, /\(reserved: #39\)/);
  assert.match(out, /unblocked: #3 \(#8 closed\)/);
  assert.match(out, /ready and idle: #23/);
});
test('the board out of reach leaves the rest of the queue; GitHub out of reach fails', () => {
  const x = world({ agent: 'mel', prs: { 20: PR(20, 'stuart') } });
  const r = x.run('fsd-queue', [], { FSD_BOARD_FAKE: '', FSD_TOKEN_DIR: '/nowhere' });
  assert.equal(r.stdout, 'review: #20\n');
  const k = world({ agent: 'kevin' }).run('fsd-queue', [], { FSD_BOARD_FAKE: '', FSD_TOKEN_DIR: '/nowhere' });
  assert.equal(k.status, 0);
  const g = world({ agent: 'mel', gh: 'echo offline >&2; exit 1' }).run('fsd-queue');
  assert.equal(g.status, 4);
  assert.match(g.stdout, /offline/);
});
