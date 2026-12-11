// The native team at work (the work flows: cards of every size, review loops, PRs without an issue, messages and waits). Scenarios of TEST.md, on the world of native-team-world.mjs:
// each one checks the final state: the card, the PR, who was told and what must not happen.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { COL, L, MIN, PR, done, issue, json, pr, team } from './native-team-world.mjs';

test('S1: a small card goes from the Backlog to Done with nobody touching it', () => {
  const x = team({ issues: { 5: issue(5) }, board: { 5: COL.backlog } });
  x.until(done(x, 5));
  const p = pr(x, 5);
  assert.equal(p.state, 'MERGED');
  assert.equal(x.gh().issues[5].state, 'CLOSED');
  assert.deepEqual(p.reviews.map((r) => [r.author.login, r.state]).sort(), [
    ['fsd-bob', 'APPROVED'],
    ['fsd-mel', 'APPROVED'],
  ]);
  assert.equal(Object.keys(x.gh().prs).length, 1);
  // #347: na falha, o que acordou cada papel (os atos do mundo, o que o Kevin recebeu e o fim da saída das rodadas).
  const why = () =>
    `\n${x.acts().join('\n')}\n--- kevin:\n${x
      .prompts('kevin')
      .map((p) => String(p).slice(0, 600))
      .join('\n---\n')}\n--- out:\n${x.out.slice(-3000)}`;
  assert.deepEqual(
    ['stuart', 'mel', 'bob', 'kevin'].map((r) => x.turns(r)),
    [1, 1, 1, 0],
    why(),
  );
  assert.doesNotMatch(x.out, /falhou|falharam/, why());
  assert.deepEqual(x.alerts(), []);
});
test('S2: a large card without size is triaged, gets the plan of Mel and reaches Done', () => {
  const x = team({
    issues: { 5: issue(5, { labels: L('size:L') }), 6: issue(6, { labels: [] }) },
    board: { 5: COL.backlog, 6: COL.backlog },
  });
  x.until(() => done(x, 5)() && done(x, 6)(), 40);
  assert.match(x.gh().issues[5].comments[0].body, /Architect handoff[\s\S]*\*\*Plan:\*\*/);
  assert.equal(x.turns('kevin', 'triagem'), 1);
  assert.ok(x.gh().issues[6].labels.some((l) => l.name === 'size:S'));
  assert.equal(x.turns('mel', 'arquitetura'), 1);
});
test('S3: Bob asks for a change, Stuart corrects and both review the new head', () => {
  const x = team({ issues: { 5: issue(5) }, board: { 5: COL.devReady }, plan: { bob: ['changes'] } });
  x.until(done(x, 5));
  assert.equal(x.turns('stuart', 'correcao'), 1);
  assert.deepEqual([x.turns('mel', 'revisao'), x.turns('bob', 'qa')], [2, 2]);
  assert.equal(new Set(pr(x, 5).reviews.map((r) => r.commit.oid)).size, 2);
  const m = team({ issues: { 5: issue(5) }, board: { 5: COL.devReady }, plan: { mel: ['changes'] } });
  m.until(done(m, 5));
  assert.equal(m.turns('stuart', 'correcao'), 1);
});
test('S10: a conflict after the approvals goes back to Stuart and the card still reaches Done', () => {
  const x = team({ issues: { 5: issue(5) }, board: { 5: COL.devReady } });
  x.until(() => pr(x, 5)?.reviews.length === 2 && pr(x, 5).state === 'OPEN', 12);
  x.setGh((s) => {
    Object.values(s.prs)[0].mergeable = 'CONFLICTING';
  });
  x.until(done(x, 5));
  assert.equal(x.turns('stuart', 'correcao'), 1);
  assert.match(x.prompts('stuart').at(-1), /em conflito com a develop/);
  assert.equal(pr(x, 5).reviews.length, 4);
});
test('S11: a PR of Mel is reviewed by Bob and Kevin, never by her, and merged', () => {
  const x = team({ prs: { 30: PR(30, 'mel') } });
  x.until(() => x.gh().prs[30].state === 'MERGED');
  assert.deepEqual(
    x
      .gh()
      .prs[30].reviews.map((r) => r.author.login)
      .sort(),
    ['fsd-bob', 'fsd-kevin'],
  );
  assert.equal(x.turns('mel'), 0);
});
test('S12: a PR of the author without an issue is reviewed and merged; a draft waits', () => {
  const x = team({ prs: { 30: PR(30, 'fred'), 31: PR(31, 'fred', { isDraft: true }) } });
  x.until(() => x.gh().prs[30].state === 'MERGED');
  assert.deepEqual(
    x
      .gh()
      .prs[30].reviews.map((r) => r.author.login)
      .sort(),
    ['fsd-bob', 'fsd-mel'],
  );
  assert.equal(x.gh().prs[31].state, 'OPEN');
  assert.deepEqual(x.gh().prs[31].reviews, []);
});
test('S13: a block that is solved and a decision that is asked wake Kevin, once each', () => {
  const x = team({
    issues: {
      5: issue(5, {
        labels: L('blocked', 'size:S'),
        comments: [{ author: { login: 'fsd-mel' }, body: 'Blocked by #6: merge' }],
      }),
      6: issue(6, { state: 'CLOSED' }),
      7: issue(7, { labels: L('decision', 'size:S') }),
    },
    board: { 5: COL.devReady, 7: COL.backlog },
  });
  for (let i = 0; i < 12; i++) {
    x.round();
  }
  const all = x.prompts('kevin').join('\n');
  assert.equal(all.match(/desbloqueado: #5/g).length, 1);
  assert.equal(all.match(/#7 pede decisão/g).length, 1);
  assert.equal(x.turns('stuart'), 0);
});
test('S17: a message reaches who works, who is idle, who is off and who is stopped, each by its way', () => {
  const x = team({ issues: { 1: issue(1) }, plan: { mel: ['hang'] } });
  const send = (to, t) => x.cmd('fsd-notify', [to, t], { FSD_RUNNER: '' });
  send('mel', 'um');
  x.round();
  assert.equal(x.hook('mel').state, 'working');
  send('mel', 'dois');
  x.round();
  assert.match(readFileSync(join(x.st, 'inbox', 'mel'), 'utf8'), /dois/);
  send('bob', 'três');
  x.round();
  x.round();
  assert.ok(!x.prompts('bob').length || /três/.test(x.prompts('bob').join()));
  const y = team({ issues: { 1: issue(1) } });
  y.cmd('fsd-notify', ['bob', 'a'], { FSD_RUNNER: '' });
  y.round();
  assert.match(y.prompts('bob')[0], /autor: a/);
  y.cmd('fsd-notify', ['bob', 'b'], { FSD_RUNNER: '' });
  y.round();
  assert.match(y.prompts('bob').at(-1), /autor: b/);
  y.put('stopped.json', { bob: { at: 1 } });
  y.cmd('fsd-notify', ['bob', 'c'], { FSD_RUNNER: '' });
  y.round();
  y.round();
  assert.equal(y.turns('bob'), 2);
  y.cmd('fsd-stop', ['--religar', 'bob']);
  y.round();
  assert.match(y.prompts('bob').at(-1), /autor: c/);
});
test('S18: a wait for a PR wakes who waits when it is merged, and when it can no longer be', () => {
  const x = team({
    issues: { 1: issue(1) },
    prs: { 30: PR(30, 'mel', { isDraft: true }) },
    plan: { bob: ['wait:mel:30'] },
  });
  x.cmd('fsd-notify', ['bob', 'olhe'], { FSD_RUNNER: '' });
  x.round();
  assert.ok(json(join(x.st, 'leases', 'bob.json')).cond);
  x.round();
  assert.equal(x.turns('bob'), 1);
  x.setGh((s) => {
    s.prs[30].state = 'MERGED';
  });
  x.round();
  x.round();
  assert.match(x.prompts('bob').at(-1), /#30 mesclado\. Sua espera por mel/);
  assert.equal(existsSync(join(x.st, 'leases', 'bob.json')), false);
  const y = team({
    issues: { 1: issue(1) },
    prs: { 30: PR(30, 'mel', { isDraft: true }) },
    plan: { bob: ['wait:mel:30'] },
  });
  y.cmd('fsd-notify', ['bob', 'olhe'], { FSD_RUNNER: '' });
  y.round();
  y.setGh((s) => {
    s.prs[30].state = 'CLOSED';
  });
  y.round();
  y.round();
  assert.match(y.prompts('bob').at(-1), /merged não acontece mais/);
});
test('S19: two roles waiting for each other on the same issue go to the judge once', () => {
  const x = team({
    issues: { 9: issue(9, { updatedAt: new Date(0).toISOString() }) },
    plan: { bob: ['wait:mel:9'], mel: ['wait:bob:9'] },
  });
  for (const r of ['bob', 'mel']) {
    x.cmd('fsd-notify', [r, 'olhe'], { FSD_RUNNER: '' });
  }
  x.round();
  x.round();
  const judge = () => x.journal().filter((e) => e.phase === 'intent' && e.action.type === 'judge').length;
  assert.equal(judge(), 0);
  x.until(() => judge() > 0, 12, 4 * MIN);
  for (let i = 0; i < 3; i++) {
    x.round();
  }
  assert.equal(judge(), 1);
});
