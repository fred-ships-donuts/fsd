// The native team at work (the outside fails: GitHub down, garbage on the board and in state files, the account limit, the supervisor dying). Scenarios of TEST.md, on the world of native-team-world.mjs:
// each one checks the final state: the card, the PR, who was told and what must not happen.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync, readFileSync, existsSync, mkdirSync, rmSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { BIN, COL, L, MIN, done, issue, pr, team } from './native-team-world.mjs';

test('S8: GitHub is down and comes back: the rounds say so and nothing is done twice', () => {
  const x = team({ issues: { 5: issue(5) }, board: { 5: COL.devReady } });
  x.round();
  x.down(true);
  for (let i = 0; i < 3; i++) {
    const r = x.round();
    assert.notEqual(r.status, 0);
    assert.match(r.stdout, /error connecting|failed/);
  }
  x.down(false);
  x.until(done(x, 5));
  assert.equal(Object.keys(x.gh().prs).length, 1);
  assert.equal(x.turns('stuart'), 1);
  assert.equal(pr(x, 5).reviews.length, 2);
});
test('S9: a board that answers garbage does nothing; the next good one goes on', () => {
  const x = team({ issues: { 5: issue(5) }, board: { 5: COL.devReady } });
  const b = readFileSync(join(x.st, 'board.json'), 'utf8');
  writeFileSync(join(x.st, 'board.json'), JSON.stringify({ 5: 'Column that does not exist', x: 3 }));
  x.round();
  assert.equal(x.turns('stuart'), 0);
  writeFileSync(join(x.st, 'board.json'), b);
  x.until(done(x, 5));
});
test('S14: the account hits the limit in the middle: PAUSE until the author resumes, then back to work; a manual PAUSE is never taken away', () => {
  const x = team({ issues: { 5: issue(5) }, board: { 5: COL.devReady }, plan: { stuart: ['limit'] } });
  x.round();
  x.round();
  assert.ok(existsSync(join(x.st, 'PAUSE')));
  const n = x.turns('stuart');
  x.round(10 * MIN);
  assert.equal(x.turns('stuart'), n);
  for (let i = 0; i < 3; i++) {
    x.round(90 * MIN);
  }
  assert.ok(existsSync(join(x.st, 'PAUSE')), 'the usage pause does not lift by itself');
  assert.equal(x.turns('stuart'), n);
  const r = x.cmd('fsd-resume', []);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.equal(existsSync(join(x.st, 'PAUSE')), false);
  x.until(done(x, 5));
  const m = team({ issues: { 5: issue(5) }, board: { 5: COL.devReady } });
  writeFileSync(join(m.st, 'PAUSE'), 'author');
  for (let i = 0; i < 3; i++) {
    m.round(90 * MIN);
  }
  assert.equal(readFileSync(join(m.st, 'PAUSE'), 'utf8'), 'author');
  assert.equal(m.turns('stuart'), 0);
  rmSync(join(m.st, 'PAUSE'));
  m.until(done(m, 5));
});
test('S15: a supervisor that died between recording the task and calling does not open two turns', () => {
  const x = team({ issues: { 5: issue(5) }, board: { 5: COL.devReady } });
  x.put('tasks.json', { stuart: { key: 'code-delivery:#5', kind: 'code-delivery', n: 5, at: x.now() } });
  x.put(
    'journal.jsonl',
    JSON.stringify({ t: x.now(), id: 'x', phase: 'intent', action: { type: 'turn', to: 'stuart' } }) + '\n',
  );
  x.round();
  assert.equal(x.turns('stuart'), 0);
  x.until(done(x, 5), 40, 15 * MIN);
  assert.equal(x.turns('stuart', 'code-delivery'), 1);
});
test('S20: stop --all in the middle of the work closes with the handoff, and bringing back ends the card', () => {
  const x = team({ issues: { 5: issue(5) }, board: { 5: COL.devReady } });
  x.round();
  writeFileSync(join(x.st, 'agents.local.json'), JSON.stringify({ timing: { stop: { pollSeconds: 0.05 } } }));
  x.plan({ stuart: ['handoff'], mel: ['handoff'], bob: ['handoff'], kevin: ['handoff'] });
  const r = x.cmd('fsd-stop', ['--all'], { FSD_STOP_WAIT: '20' });
  assert.equal(r.status, 0, r.stdout);
  assert.match(r.stdout, /stuart: closed \(h-1\)/);
  assert.deepEqual(x.alive(), []);
  const n = x.acts().length;
  x.round();
  x.round();
  assert.equal(x.acts().length, n);
  x.cmd('fsd-stop', ['--relaunch', '--all']);
  x.plan({});
  x.until(done(x, 5), 30);
  assert.equal(Object.keys(x.gh().prs).length, 1);
});
test('S22: cleaning never loses what was not sent', () => {
  const x = team({
    issues: { 5: issue(5), 6: issue(6) },
    board: { 5: COL.devReady, 6: COL.devReady },
    plan: { stuart: ['dirty', 'ok'] },
  });
  x.until(() => done(x, 5)() && done(x, 6)(), 40);
  for (const n of [5, 6]) {
    x.g(x.repo, 'fetch', '-q', 'origin');
    x.g(x.repo, 'merge', '-q', '--no-ff', '-m', `m${n}`, `origin/fix/${n}-task`);
  }
  x.g(x.repo, 'push', '-q', 'origin', 'develop');
  const r = x.cmd('fsd-cleanup', ['--once'], { FSD_NOW: String(Date.now() + 120 * MIN) });
  assert.equal(r.status, 0, r.stdout);
  const first = existsSync(join(x.home, 'wt', 'fix-5-task', 'leftover')) ? 5 : 6,
    other = 11 - first;
  assert.ok(existsSync(join(x.home, 'wt', `fix-${first}-task`, 'leftover')));
  assert.equal(existsSync(join(x.home, 'wt', `fix-${other}-task`)), false);
  assert.deepEqual(x.gh().deleted, [`fix/${other}-task`]);
});
test('S23: garbage in every state file of a role and of the supervisor: the team goes on', () => {
  const x = team({ issues: { 5: issue(5) }, board: { 5: COL.devReady }, plan: { stuart: ['garbage'] } });
  x.round();
  for (const f of [
    'tasks.json',
    'sessions.json',
    'failures.json',
    'stuck.json',
    'vigil.json',
    'alerts.json',
    'nudges.json',
    'conflicts.json',
    'stopped.json',
    'judged.json',
    'judging.json',
    'eod.json',
    'stalled.json',
    'admit.at',
    'triggers.at',
    'cleanup.at',
  ]) {
    x.put(f, '{junk');
  }
  mkdirSync(join(x.st, 'dispatch', 'notices'), { recursive: true });
  writeFileSync(join(x.st, 'dispatch', 'notices', '1.json'), '{junk');
  x.until(done(x, 5), 60, 10 * MIN);
});
test('S24: two supervisors at once: only one works', async () => {
  const x = team({ issues: { 5: issue(5) }, board: { 5: COL.devReady }, plan: { stuart: ['hang'] } });
  const loop = () =>
    spawn(join(BIN, 'fsd-dispatch'), ['loop'], {
      env: { ...x.env, FSD_DISPATCH_LIVE: '1', FSD_DISPATCH_ROUNDS: '1', FSD_BOOT_WAIT_MS: '1' },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
  const end = (p) =>
    new Promise((r) => {
      let o = '';
      p.stdout.on('data', (d) => (o += d));
      p.on('exit', (c) => r([c, o]));
    });
  const [a, b] = await Promise.all([loop(), loop()].map(end));
  assert.equal([a, b].filter(([, o]) => /already running/.test(o)).length, 1, a[1] + b[1]);
  assert.equal(x.turns('stuart'), 1);
});

// #359 A2: the account hits the limit with Mel idle in an open conversation and Bob with none. Mel gets a wrap-up
// turn (fsd-handoff) and the conversation closes; Bob gets nothing; no other turn opens.
test('usage pause hands off open conversations', () => {
  const x = team({ issues: { 6: issue(6, { labels: L('size:M') }) }, board: { 6: COL.archReady } });
  x.round();
  assert.equal(x.turns('mel'), 1);
  assert.deepEqual(x.alive(), ['mel']);
  const usage = (pct) =>
    writeFileSync(
      join(x.st, 'usage.json'),
      JSON.stringify({ fetchedAt: x.now() + MIN, five_hour: { utilization: pct }, seven_day: { utilization: 20 } }),
    );
  usage(97);
  x.round();
  assert.ok(existsSync(join(x.st, 'PAUSE.usage')));
  assert.equal(x.turns('mel'), 2);
  assert.match(x.prompts('mel').at(-1), /fsd-usage-pause/);
  x.until(() => !x.alive().includes('mel'), 5);
  assert.equal(x.turns('mel'), 2);
  assert.equal(x.turns('bob'), 0);
  assert.equal(x.turns('stuart'), 0);
  for (let i = 0; i < 3; i++) {
    x.round(30 * MIN);
  }
  assert.equal(x.turns('mel'), 2, 'only one wrap-up turn');
});
// #359 A3: a nudge falls due during a 2 h PAUSE. Nothing runs: no nudge, no retry, no change; on return,
// the deadline continues from where it was.
test('nothing runs during a PAUSE', () => {
  const x = team({ issues: { 5: issue(5) }, board: { 5: COL.devReady }, plan: { stuart: ['nodeliver'] } });
  x.round();
  assert.equal(x.turns('stuart'), 1);
  const task = x.d('tasks.json').stuart;
  assert.ok(task);
  writeFileSync(join(x.st, 'PAUSE'), 'author');
  x.round(); // PAUSE starts 1 min after the turn: the nudge (idleMin 5) would fall due during it
  for (let i = 0; i < 8; i++) {
    x.round(15 * MIN);
  }
  assert.equal(x.turns('stuart'), 1, 'no nudge under PAUSE');
  assert.equal(x.d('tasks.json').stuart?.key, task.key, 'the task did not expire');
  assert.deepEqual(x.d('nudges.json') || {}, {});
  rmSync(join(x.st, 'PAUSE'));
  x.round();
  assert.equal(x.turns('stuart'), 1, 'on return the deadline continues from where it was, it does not expire at once');
  assert.ok(x.d('tasks.json').stuart.at >= task.at + 2 * 60 * MIN);
  x.until(() => x.turns('stuart') === 2, 10);
});

// #340: the conversation goes past restartAbove with something only on disk and cannot wrap up. After the wrap-up requests, the supervisor
// retires it (the worktree stays), Kevin knows, and the task continues in a new conversation.
test('a conversation over restartAbove that cannot close is retired and the work goes on in a new one', () => {
  const x = team({
    issues: { 5: issue(5) },
    board: { 5: COL.devReady },
    plan: { stuart: ['dirty', 'dirty', 'dirty', 'dirty', 'dirty'] },
    ctx: { stuart: 160000 },
  });
  x.round();
  const first = x.alive().includes('stuart');
  assert.ok(first);
  x.until(() => /stuart went past the context limit/.test(x.prompts('kevin').join('\n') + x.out), 15);
  assert.ok(
    x
      .journal()
      .some((e) => e.phase === 'done' && e.action.type === 'retire' && e.action.held && e.result === 'retired'),
  );
  assert.ok(!x.alive().includes('stuart'));
  writeFileSync(join(x.ag, 'ctx.json'), JSON.stringify({ stuart: 1000 }));
  x.plan({});
  x.until(done(x, 5), 30);
});
