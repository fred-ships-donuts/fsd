// The native team at work (agents fail: hangs, dead sessions, claude errors and turns that end without the delivery). Scenarios of TEST.md, on the world of native-team-world.mjs:
// each one checks the final state: the card, the PR, who was told and what must not happen.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { COL, L, MIN, done, issue, pr, team } from './native-team-world.mjs';

test('S4: an agent that hangs is stopped, Kevin is told, and the work ends', () => {
  const x = team({ issues: { 5: issue(5) }, board: { 5: COL.devReady }, plan: { stuart: ['hang'] } });
  x.round();
  assert.equal(x.hook('stuart').state, 'working');
  x.round(29 * MIN);
  assert.deepEqual(x.alive(), ['stuart']);
  x.round(2 * MIN);
  assert.ok(!x.alive().includes('stuart'));
  x.until(done(x, 5));
  assert.match(x.prompts('kevin').join(), /stuart got stuck \(no signal/);
});
test('S5: the one that always hangs on the same card: author alerted, card held, the others go on', () => {
  const x = team({
    issues: { 5: issue(5), 6: issue(6, { labels: L('size:M') }) },
    board: { 5: COL.devReady, 6: COL.archReady },
    plan: { stuart: ['hang', 'hang', 'hang', 'hang'] },
  });
  x.until(() => x.alerts().length > 0, 60, 8 * MIN);
  assert.match(x.alerts()[0], /stuart\tstuck turn\t.*3 times/);
  const n = x.turns('stuart');
  assert.equal(n, 3);
  x.plan({});
  for (let i = 0; i < 4; i++) {
    x.round();
  }
  assert.equal(x.turns('stuart', 'code-delivery #5'), 3);
  assert.ok(x.turns('mel') >= 1);
  x.move(5, COL.archReady);
  x.round();
  x.move(5, COL.devReady);
  x.until(() => !!pr(x, 5), 20);
});
test('S6: a session the daemon left behind (dead row) does not stop the role', () => {
  const x = team({ issues: { 5: issue(5) }, board: { 5: COL.devReady }, plan: { stuart: ['die'] } });
  x.round();
  x.until(done(x, 5), 60, 6 * MIN);
  assert.equal(x.turns('stuart', 'code-delivery'), 2);
});
test('S7: claude fails for one role: the others work, Kevin hears at the 3rd and the author at the 10th', () => {
  const x = team({
    issues: { 5: issue(5), 6: issue(6, { labels: L('size:M') }) },
    board: { 5: COL.devReady, 6: COL.archReady },
    plan: { stuart: Array(12).fill('refuse') },
  });
  x.until(() => x.alerts().length > 0, 60, 15 * MIN);
  assert.match(x.alerts()[0], /stuart\trepeated failure\t.*failed 10 times/);
  assert.ok(x.turns('mel', 'architecture') === 1);
  assert.match(x.prompts('kevin').join(), /turn stuart code-delivery:#[56] failed 3 times/);
  x.plan({});
  x.until(done(x, 5), 40, 15 * MIN);
});
test('S16: an agent that ends without the delivery is asked 3 times, Kevin hears, and the task comes back', () => {
  const x = team({ issues: { 5: issue(5) }, board: { 5: COL.devReady }, plan: { stuart: ['nodeliver'] } });
  x.round();
  x.until(done(x, 5), 30, 3 * MIN);
  assert.match(
    x.prompts('kevin').join(),
    /stuart ended the turn without the valid delivery of code-delivery #5 after 3 notices/,
  );
  assert.equal(x.turns('stuart', 'code-delivery'), 2);
  const b = team({ issues: { 5: issue(5) }, board: { 5: COL.devReady }, plan: { stuart: ['bad'] } });
  b.round();
  assert.equal(Object.keys(b.gh().prs).length, 0);
  b.until(done(b, 5), 30, 3 * MIN); // invalid delivery: nothing was sent, and the task comes back
});
test('S16b: an API error ends the turn: the task comes back in minutes, not in hours', () => {
  const x = team({ issues: { 5: issue(5) }, board: { 5: COL.devReady }, plan: { stuart: ['error'] } });
  const i = x.until(done(x, 5), 20, 2 * MIN);
  assert.ok(i < 15);
  assert.match(x.out, /stuart stopped without delivering code-delivery #5 \(overloaded\)/);
});
