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
  assert.match(x.prompts('kevin').join(), /stuart travou \(sem sinal/);
});
test('S5: the one that always hangs on the same card: author alerted, card held, the others go on', () => {
  const x = team({
    issues: { 5: issue(5), 6: issue(6, { labels: L('size:M') }) },
    board: { 5: COL.devReady, 6: COL.archReady },
    plan: { stuart: ['hang', 'hang', 'hang', 'hang'] },
  });
  x.until(() => x.alerts().length > 0, 60, 8 * MIN);
  assert.match(x.alerts()[0], /stuart\tturno travado\t.*3 vezes/);
  const n = x.turns('stuart');
  assert.equal(n, 3);
  x.plan({});
  for (let i = 0; i < 4; i++) {
    x.round();
  }
  assert.equal(x.turns('stuart', 'entrega-codigo #5'), 3);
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
  assert.equal(x.turns('stuart', 'entrega-codigo'), 2);
});
test('S7: claude fails for one role: the others work, Kevin hears at the 3rd and the author at the 10th', () => {
  const x = team({
    issues: { 5: issue(5), 6: issue(6, { labels: L('size:M') }) },
    board: { 5: COL.devReady, 6: COL.archReady },
    plan: { stuart: Array(12).fill('refuse') },
  });
  x.until(() => x.alerts().length > 0, 60, 15 * MIN);
  assert.match(x.alerts()[0], /stuart\tfalha repetida\t.*falhou 10 vezes/);
  assert.ok(x.turns('mel', 'arquitetura') === 1);
  assert.match(x.prompts('kevin').join(), /turn stuart entrega-codigo:#[56] falhou 3 vezes/);
  x.plan({});
  x.until(done(x, 5), 40, 15 * MIN);
});
test('S16: an agent that ends without the delivery is asked 3 times, Kevin hears, and the task comes back', () => {
  const x = team({ issues: { 5: issue(5) }, board: { 5: COL.devReady }, plan: { stuart: ['nodeliver'] } });
  x.round();
  x.until(done(x, 5), 30, 3 * MIN);
  assert.match(
    x.prompts('kevin').join(),
    /stuart terminou o turno sem a entrega válida de entrega-codigo #5 depois de 3 avisos/,
  );
  assert.equal(x.turns('stuart', 'entrega-codigo'), 2);
  const b = team({ issues: { 5: issue(5) }, board: { 5: COL.devReady }, plan: { stuart: ['bad'] } });
  b.round();
  assert.equal(Object.keys(b.gh().prs).length, 0);
  b.until(done(b, 5), 30, 3 * MIN); // entrega inválida: nada foi enviado, e a tarefa volta
});
test('S16b: an API error ends the turn: the task comes back in minutes, not in hours', () => {
  const x = team({ issues: { 5: issue(5) }, board: { 5: COL.devReady }, plan: { stuart: ['error'] } });
  const i = x.until(done(x, 5), 20, 2 * MIN);
  assert.ok(i < 15);
  assert.match(x.out, /stuart parou sem entregar entrega-codigo #5 \(overloaded\)/);
});
