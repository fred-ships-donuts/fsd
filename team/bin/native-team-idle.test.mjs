// #334: an idle role session closes after timing.turn.idleCloseMin, and the next task wakes it by the context rule. Scenarios on the
// world of native-team-world.mjs (the real supervisor, simulated agents).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { COL, MIN, issue, team } from './native-team-world.mjs';

const of = (x, f) => x.journal().filter((j) => j.phase === 'done' && j.action.type === 'idleclose' && f(j.action));
// A notice turn for mel (no card, so no task): the session is idle after it, and idleAt is the end of that turn. fsd-notify, as
// in S17: a fsd-diga message takes its sender from the uid of who runs the test, unknown in QA.
const talk = (x) => {
  const r = x.cmd('fsd-notify', ['mel', 'oi'], { FSD_RUNNER: '' });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  x.round();
  assert.equal(x.hook('mel')?.state, 'idle', x.out.slice(-2000));
  return Date.parse(x.hook('mel').at);
};

for (const above of [false, true]) {
  test(`idleclose (#334): idle 49 min open, 50 min handoff and off, once; the next task ${above ? 'opens a new conversation (ctx ≥ limit)' : 'resumes the conversation (ctx below the limit)'}`, () => {
    const x = team({ issues: { 5: issue(5, { labels: [{ name: 'size:M' }] }) }, plan: { mel: ['ok', 'handoff'] } });
    const t1 = talk(x);
    x.round(t1 + 49 * MIN - x.now());
    assert.equal(of(x, () => true).length, 0, 'still open at 49 min');
    assert.deepEqual(x.alive(), ['mel']);
    x.round(MIN);
    const asked = of(x, (a) => !a.confirm);
    assert.equal(asked.length, 1);
    assert.match(asked[0].result, /mel ocioso há 50 min; handoff pedido/);
    assert.match(x.prompts('mel').at(-1), /Encerramento pedido pelo supervisor[\s\S]*HANDOFF-OK/);
    x.round();
    const closed = of(x, (a) => a.confirm);
    assert.equal(closed.length, 1);
    assert.match(closed[0].result, /mel fechado \(h-1\)/);
    assert.deepEqual(x.alive(), [], 'session off, as with fsd-stop');
    for (let i = 0; i < 3; i++) {
      x.round(30 * MIN);
    }
    assert.equal(of(x, () => true).length, 2, 'one ask and one close per session');
    assert.equal(x.out.match(/idleclose: mel fechado/g).length, 1);
    if (above) {
      const f = join(x.st, 'session-state', 'mel.json');
      writeFileSync(f, JSON.stringify({ ...JSON.parse(readFileSync(f, 'utf8')), ctx: 1e9 }));
    }
    x.move(5, COL.archReady);
    x.plan({ mel: ['hang'] });
    x.round();
    const turn = x.journal().find((j) => j.phase === 'done' && j.action.type === 'turn' && j.action.task?.n === 5);
    assert.ok(turn, x.out.slice(-2000));
    assert.equal(turn.action.how, 'wake');
    assert.equal(!!turn.action.fresh, above);
  });
}

test('idleclose (#334): a session with a turn in progress at 50 min is not closed', () => {
  const x = team({ plan: { mel: ['hang'] } });
  writeFileSync(join(x.st, 'agents.local.json'), JSON.stringify({ timing: { turn: { silentMin: 600 } } }));
  x.cmd('fsd-notify', ['mel', 'oi'], { FSD_RUNNER: '' });
  x.round();
  for (let i = 0; i < 6; i++) {
    x.round(10 * MIN);
  }
  assert.equal(of(x, () => true).length, 0);
  assert.deepEqual(x.alive(), ['mel']);
});
