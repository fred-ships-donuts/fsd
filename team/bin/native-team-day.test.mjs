// The native team at work (a whole day: every card size and every kind of failure in one run). Scenarios of TEST.md, on the world of native-team-world.mjs:
// each one checks the final state: the card, the PR, who was told and what must not happen.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { COL, L, MIN, PR, done, issue, team } from './native-team-world.mjs';

test('a whole day: six cards of every size, changes, a hang, an error and a conflict, and everything ends', () => {
  const x = team({
    issues: {
      1: issue(1),
      2: issue(2, { labels: L('size:M') }),
      3: issue(3, { labels: [] }),
      4: issue(4),
      5: issue(5, { labels: L('size:L') }),
    },
    prs: { 30: PR(30, 'bob') },
    board: { 1: COL.backlog, 2: COL.backlog, 3: COL.backlog, 4: COL.backlog, 5: COL.backlog },
    plan: { stuart: ['ok', 'error', 'ok', 'hang'], mel: ['ok', 'changes'], bob: ['ok', 'ok', 'changes'] },
  });
  x.until(() => [1, 2, 3, 4, 5].every((n) => done(x, n)()) && x.gh().prs[30].state === 'MERGED', 90, 3 * MIN);
  assert.equal(Object.values(x.gh().prs).filter((p) => p.state !== 'MERGED').length, 0);
  for (const p of Object.values(x.gh().prs)) {
    assert.ok(!p.reviews.some((r) => r.author.login === p.author.login.replace('app/', '')));
  }
  assert.ok(readdirSync(join(x.st, 'dispatch')).length > 0);
});
