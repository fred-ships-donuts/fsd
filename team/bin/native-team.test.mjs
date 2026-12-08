// Os agentes trabalhando: o supervisor de verdade (fsd-dispatch round, por processo), com agentes simulados (setup/fake-agent) que usam os
// comandos de verdade num repositório git de verdade, contra um GitHub, um quadro e um claude falsos. Cada cenário (S1 a S24 do TEST.md)
// confere o estado final: o card, o PR, quem foi avisado e o que não podia acontecer.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, readdirSync, existsSync, mkdirSync, rmSync } from 'node:fs';
import { spawnSync, spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { REQUIRED_CI } from './fsd-lib.mjs';
const BIN = dirname(fileURLToPath(import.meta.url)),
  SETUP = join(BIN, '..', 'setup'),
  MIN = 60000;
const { STAGE: COL } = await import('./fsd-stages.mjs');
const json = (f, d) => {
  try {
    return JSON.parse(readFileSync(f, 'utf8'));
  } catch {
    return d;
  }
};
const L = (...l) => l.map((name) => ({ name }));
const issue = (n, o = {}) => ({
  number: n,
  title: `Tarefa ${n}`,
  body: '## What\nx\n\n## Acceptance\n1. faz a\n2. faz b\n',
  state: 'OPEN',
  labels: L('size:S'),
  comments: [],
  ...o,
});
const PR = (number, who, o = {}) => ({
  number,
  title: `pr ${number}`,
  body: '',
  state: 'OPEN',
  isDraft: false,
  baseRefName: 'develop',
  headRefName: `docs/${number}`,
  headRefOid: 'a'.repeat(40),
  author: { login: who === 'fred' ? 'fredericojacobi' : `app/fsd-${who}` },
  files: [],
  diff: '',
  reviews: [],
  comments: [],
  reviewRequests: [],
  statusCheckRollup: REQUIRED_CI.map((name) => ({
    workflowName: 'regression',
    name,
    status: 'COMPLETED',
    conclusion: 'SUCCESS',
  })),
  mergeable: 'MERGEABLE',
  mergeCommit: null,
  url: 'u',
  ...o,
});

function team({ issues = {}, prs = {}, board = {}, plan = {}, ctx } = {}) {
  const w = mkdtempSync(join(tmpdir(), 'team-')),
    st = join(w, 'st'),
    home = join(w, 'home'),
    repo = join(w, 'repo'),
    stub = join(w, 'stub'),
    ag = join(w, 'agent');
  for (const d of [st, home, stub, ag, join(home, 'wt')]) {
    mkdirSync(d);
  }
  const g = (cwd, ...a) => {
    const r = spawnSync('git', ['-C', cwd, '-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { encoding: 'utf8' });
    if (r.status !== 0) {
      throw new Error(a.join(' ') + r.stderr);
    }
    return r.stdout.trim();
  };
  spawnSync('git', ['init', '-q', '--bare', '-b', 'develop', join(w, 'o.git')]);
  spawnSync('git', ['init', '-q', '-b', 'develop', repo]);
  writeFileSync(join(repo, 'base'), 'x');
  g(repo, 'add', '-A');
  g(repo, 'commit', '-q', '-m', 'a');
  g(repo, 'remote', 'add', 'origin', join(w, 'o.git'));
  g(repo, 'push', '-q', '-u', 'origin', 'develop');
  mkdirSync(join(repo, 'node_modules', '.bin'), { recursive: true });
  writeFileSync(join(repo, 'node_modules', '.bin', 'commitlint'), '#!/bin/sh\nexit 0\n', { mode: 0o755 });
  writeFileSync(join(repo, '.git', 'info', 'exclude'), 'node_modules\n');
  writeFileSync(join(st, 'gh.json'), JSON.stringify({ issues, prs }));
  writeFileSync(join(st, 'board.json'), JSON.stringify(board));
  writeFileSync(join(ag, 'plan.json'), JSON.stringify(plan));
  if (ctx) {
    writeFileSync(join(ag, 'ctx.json'), JSON.stringify(ctx));
  }
  const bin = join(w, 'bin');
  mkdirSync(bin);
  for (const c of ['notify-send', 'powershell.exe']) {
    writeFileSync(join(bin, c), '#!/bin/sh\nexit 1\n', { mode: 0o755 });
  } // nenhum aviso na área de trabalho de quem roda
  const env = {
    ...process.env,
    PATH: `${bin}:${process.env.PATH}`,
    HOME: home,
    FSD_STATE: st,
    FSD_GH: join(SETUP, 'fake-gh'),
    FAKE_GH_STATE: join(st, 'gh.json'),
    FAKE_GH_DOWN: join(w, 'down'),
    FSD_BOARD_FAKE: join(st, 'board.json'),
    STUB_CLAUDE_DIR: stub,
    FAKE_AGENT_DIR: ag,
    FSD_CLAUDE: join(SETUP, 'fake-agent'),
    FSD_REPO: repo,
    FSD_SESSION_ALLOW_UNISOLATED: '1',
    FSD_SESSION_POLL_MS: '1',
    FSD_RUNNER: 'session',
    FSD_AGENT: '',
    FSD_STATE_ROOT: '',
    FSD_SESSION_VIA: '',
    FSD_DRY: '',
    CLAUDE_CONFIG_DIR: '',
    FSD_CLEANUP_HOME: home,
    TMPDIR: w,
  };
  let now = Date.now();
  const cmd = (c, args = [], more = {}) =>
    spawnSync(join(BIN, c), args, { encoding: 'utf8', env: { ...env, FSD_NOW: String(now), ...more } });
  const x = {
    w,
    st,
    home,
    repo,
    g,
    ag,
    env,
    cmd,
    out: '',
    now: () => now,
    round: (dt = MIN) => {
      now += dt;
      const r = cmd('fsd-dispatch', ['round']);
      x.out += r.stdout + r.stderr;
      return r;
    },
    until: (ok, max = 25, dt = MIN) => {
      for (let i = 0; i < max; i++) {
        if (ok()) {
          return i;
        }
        x.round(dt);
      }
      assert.ok(ok(), `não chegou em ${max} rodadas\n${x.acts().join('\n')}\n${x.out.slice(-3000)}`);
      return max;
    },
    gh: () => json(join(st, 'gh.json')),
    setGh: (f) => {
      const s = x.gh();
      f(s);
      writeFileSync(join(st, 'gh.json'), JSON.stringify(s));
    },
    col: (n) => json(join(st, 'board.json'))[n],
    move: (n, c) => {
      const b = json(join(st, 'board.json'));
      b[n] = c;
      writeFileSync(join(st, 'board.json'), JSON.stringify(b));
    },
    acts: () => {
      try {
        return readFileSync(join(ag, 'acts'), 'utf8').trim().split('\n');
      } catch {
        return [];
      }
    },
    turns: (role, kind = '') => x.acts().filter((l) => l.startsWith(`${role} turno ${kind}`)).length,
    plan: (p) => writeFileSync(join(ag, 'plan.json'), JSON.stringify(p)),
    d: (f) => json(join(st, 'dispatch', f)),
    put: (f, v) => {
      mkdirSync(join(st, 'dispatch'), { recursive: true });
      writeFileSync(join(st, 'dispatch', f), typeof v === 'string' ? v : JSON.stringify(v));
    },
    hook: (r) => json(join(st, 'session-state', `${r}.json`)),
    journal: () =>
      readFileSync(join(st, 'dispatch', 'journal.jsonl'), 'utf8')
        .trim()
        .split('\n')
        .map((l) => JSON.parse(l)),
    prompts: (r) =>
      (json(join(stub, 'state.json'))?.sessions || []).filter((s) => s.agent === r).map((s) => s.prompts.at(-1)),
    alive: () => (json(join(stub, 'state.json'))?.sessions || []).filter((s) => s.alive && !s.dead).map((s) => s.agent),
    alerts: () => {
      try {
        return readFileSync(join(st, 'ALERT'), 'utf8').trim().split('\n');
      } catch {
        return [];
      }
    },
    down: (on) => (on ? writeFileSync(join(w, 'down'), '') : rmSync(join(w, 'down'), { force: true })),
  };
  return x;
}
const done = (x, n) => () => x.col(n) === COL.done;
const pr = (x, n) => Object.values(x.gh().prs).find((p) => new RegExp(`Closes #${n}\\b`).test(p.body));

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
  assert.deepEqual(
    ['stuart', 'mel', 'bob', 'kevin'].map((r) => x.turns(r)),
    [1, 1, 1, 0],
  );
  assert.doesNotMatch(x.out, /falhou|falharam/);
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
    ctx: { stuart: 125000 }, // acima do endOfDayAt, abaixo da faixa 🔴 (urgentAbove): o supervisor pede o fechamento (#216)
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
