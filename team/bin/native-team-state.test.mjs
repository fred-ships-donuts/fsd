// The native team at work (the outside fails: GitHub down, garbage on the board and in state files, the account limit, the supervisor dying). Scenarios of TEST.md, on the world of native-team-world.mjs:
// each one checks the final state: the card, the PR, who was told and what must not happen.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync, readFileSync, existsSync, mkdirSync, rmSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { BIN, COL, MIN, done, issue, pr, team } from './native-team-world.mjs';

test('S8: GitHub is down and comes back: the rounds say so and nothing is done twice', () => {
  const x = team({ issues: { 5: issue(5) }, board: { 5: COL.devReady } });
  x.round();
  x.down(true);
  for (let i = 0; i < 3; i++) {
    const r = x.round();
    assert.notEqual(r.status, 0);
    assert.match(r.stdout, /error connecting|falhou/);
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
  writeFileSync(join(x.st, 'board.json'), JSON.stringify({ 5: 'Coluna que não existe', x: 3 }));
  x.round();
  assert.equal(x.turns('stuart'), 0);
  writeFileSync(join(x.st, 'board.json'), b);
  x.until(done(x, 5));
});
test('S14: the account hits the limit in the middle: PAUSE, then back to work; a manual PAUSE is never taken away', () => {
  const x = team({ issues: { 5: issue(5) }, board: { 5: COL.devReady }, plan: { stuart: ['limit'] } });
  x.round();
  x.round();
  assert.ok(existsSync(join(x.st, 'PAUSE')));
  const n = x.turns('stuart');
  x.round(10 * MIN);
  assert.equal(x.turns('stuart'), n);
  x.round(60 * MIN);
  assert.equal(existsSync(join(x.st, 'PAUSE')), false);
  x.until(done(x, 5));
  const m = team({ issues: { 5: issue(5) }, board: { 5: COL.devReady } });
  writeFileSync(join(m.st, 'PAUSE'), 'autor');
  for (let i = 0; i < 3; i++) {
    m.round(90 * MIN);
  }
  assert.equal(readFileSync(join(m.st, 'PAUSE'), 'utf8'), 'autor');
  assert.equal(m.turns('stuart'), 0);
  rmSync(join(m.st, 'PAUSE'));
  m.until(done(m, 5));
});
test('S15: a supervisor that died between recording the task and calling does not open two turns', () => {
  const x = team({ issues: { 5: issue(5) }, board: { 5: COL.devReady } });
  x.put('tasks.json', { stuart: { key: 'entrega-codigo:#5', kind: 'entrega-codigo', n: 5, at: x.now() } });
  x.put(
    'journal.jsonl',
    JSON.stringify({ t: x.now(), id: 'x', phase: 'intent', action: { type: 'turn', to: 'stuart' } }) + '\n',
  );
  x.round();
  assert.equal(x.turns('stuart'), 0);
  x.until(done(x, 5), 40, 15 * MIN);
  assert.equal(x.turns('stuart', 'entrega-codigo'), 1);
});
test('S20: stop --all in the middle of the work closes with the handoff, and bringing back ends the card', () => {
  const x = team({ issues: { 5: issue(5) }, board: { 5: COL.devReady } });
  x.round();
  writeFileSync(join(x.st, 'agents.local.json'), JSON.stringify({ timing: { stop: { pollSeconds: 0.05 } } }));
  x.plan({ stuart: ['handoff'], mel: ['handoff'], bob: ['handoff'], kevin: ['handoff'] });
  const r = x.cmd('fsd-stop', ['--all'], { FSD_STOP_WAIT: '20' });
  assert.equal(r.status, 0, r.stdout);
  assert.match(r.stdout, /stuart: fechado \(h-1\)/);
  assert.deepEqual(x.alive(), []);
  const n = x.acts().length;
  x.round();
  x.round();
  assert.equal(x.acts().length, n);
  x.cmd('fsd-stop', ['--religar', '--all']);
  x.plan({});
  x.until(done(x, 5), 30);
  assert.equal(Object.keys(x.gh().prs).length, 1);
});
test('S21: a full conversation closes the day and the next task opens another; a blown one is retired', () => {
  const x = team({
    issues: { 5: issue(5), 6: issue(6) },
    board: { 5: COL.devReady, 6: COL.backlog },
    ctx: { stuart: 130000 },
  });
  x.until(() => x.prompts('stuart').some((p) => /fsd-fim-do-dia/.test(p)), 10);
  writeFileSync(join(x.ag, 'ctx.json'), '{}');
  x.until(() => done(x, 5)() && done(x, 6)(), 40);
  assert.ok(x.prompts('stuart').some((p) => /Sessão nova/.test(p)));
  const b = team({ issues: { 5: issue(5) }, board: { 5: COL.devReady }, plan: { stuart: ['blow'] } });
  b.until(done(b, 5), 25);
  assert.match(b.prompts('kevin').join(), /stuart estourou o contexto/);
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
    x.g(x.repo, 'merge', '-q', '--no-ff', '-m', `m${n}`, `origin/fix/${n}-tarefa`);
  }
  x.g(x.repo, 'push', '-q', 'origin', 'develop');
  const r = x.cmd('fsd-cleanup', ['--once'], { FSD_NOW: String(Date.now() + 120 * MIN) });
  assert.equal(r.status, 0, r.stdout);
  const first = existsSync(join(x.home, 'wt', 'fix-5-tarefa', 'sobra')) ? 5 : 6,
    other = 11 - first;
  assert.ok(existsSync(join(x.home, 'wt', `fix-${first}-tarefa`, 'sobra')));
  assert.equal(existsSync(join(x.home, 'wt', `fix-${other}-tarefa`)), false);
  assert.deepEqual(x.gh().deleted, [`fix/${other}-tarefa`]);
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
    x.put(f, '{lixo');
  }
  mkdirSync(join(x.st, 'dispatch', 'notices'), { recursive: true });
  writeFileSync(join(x.st, 'dispatch', 'notices', '1.json'), '{lixo');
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
  assert.equal([a, b].filter(([, o]) => /já rodando/.test(o)).length, 1, a[1] + b[1]);
  assert.equal(x.turns('stuart'), 1);
});
