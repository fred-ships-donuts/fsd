// The supervisor end to end, by process: the gathering (the exact state that reaches decide), each executed action (success and failure)
// and the round/loop/pin/status commands. Fake GitHub, board and claude (fake-gh, FSD_BOARD_FAKE, stub-claude); the code is the real one,
// in a copy of team/ where only decide (to see the state or send an action) and the called commands can be swapped.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  mkdtempSync,
  writeFileSync,
  readFileSync,
  mkdirSync,
  cpSync,
  existsSync,
  renameSync,
  symlinkSync,
  chmodSync,
  rmSync,
  readdirSync,
  utimesSync,
} from 'node:fs';
import { spawnSync, spawn } from 'node:child_process';
import { tmpdir, userInfo } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { REQUIRED_CI } from './fsd-lib.mjs';

const BIN = dirname(fileURLToPath(import.meta.url)),
  TEAM = join(BIN, '..');
const T0 = Date.parse('2026-11-21T12:00:00Z'),
  MIN = 60000;
const json = (f, d) => {
  try {
    return JSON.parse(readFileSync(f, 'utf8'));
  } catch {
    return d;
  }
};
const exe = (f, s) => writeFileSync(f, `#!/bin/sh\n${s}\n`, { mode: 0o755 });
const tmp = (p) => mkdtempSync(join(tmpdir(), p));

// world({ decide, cmds, agents, issues, prs, board, gh }) — decide: 'real' | 'dump' (saves the state, 0 actions) | [actions]
function world({ decide = 'real', cmds = {}, agents = () => {}, issues = {}, prs = {}, board = {}, gh } = {}) {
  const w = tmp('sup-'),
    team = join(w, 'team'),
    bin = join(team, 'bin'),
    st = join(w, 'st'),
    repo = join(w, 'repo'),
    home = join(w, 'home');
  for (const d of [st, repo, home]) {
    mkdirSync(d);
  }
  cpSync(BIN, bin, { recursive: true, filter: (s) => !s.endsWith('.test.mjs') });
  cpSync(join(TEAM, 'contracts'), join(team, 'contracts'), { recursive: true });
  const cfg = json(join(TEAM, 'agents.json'));
  agents(cfg);
  writeFileSync(join(team, 'agents.json'), JSON.stringify(cfg));
  if (decide !== 'real') {
    renameSync(join(bin, 'fsd-dispatch.mjs'), join(bin, 'real-decide.mjs'));
    writeFileSync(
      join(bin, 'fsd-dispatch.mjs'),
      `import { writeFileSync } from 'node:fs';\nexport * from ${JSON.stringify(join(bin, 'real-decide.mjs'))};\nexport const decide = (s) => { writeFileSync(${JSON.stringify(join(w, 'state.dump'))}, JSON.stringify(s)); return ${JSON.stringify(decide === 'dump' ? [] : decide)}; };\n`,
    );
  }
  for (const [c, body] of Object.entries({ 'fsd-alert': 'echo "fsd-alert: file"', 'fsd-cleanup': ':', ...cmds })) {
    exe(join(bin, c), `printf '%s|%s|%s\\n' "${c}" "$FSD_AGENT" "$*" >> ${join(w, 'calls')}\n${body}`);
  }
  writeFileSync(join(st, 'gh.json'), JSON.stringify({ issues, prs }));
  writeFileSync(join(st, 'board.json'), JSON.stringify(board));
  if (gh) {
    exe(join(w, 'gh'), `${gh}\nexec node ${join(TEAM, 'setup', 'fake-gh')} "$@"`);
  }
  const base = {
    ...process.env,
    FSD_STATE: st,
    FSD_GH: gh ? join(w, 'gh') : join(TEAM, 'setup', 'fake-gh'),
    FAKE_GH_STATE: join(st, 'gh.json'),
    FSD_BOARD_FAKE: join(st, 'board.json'),
    STUB_CLAUDE_DIR: w,
    FSD_CLAUDE: join(TEAM, 'setup', 'stub-claude'),
    FSD_REPO: repo,
    HOME: home,
    FSD_SESSION_ALLOW_UNISOLATED: '1',
    STUB_WORKING: '1',
    FSD_AGENT: '',
    FSD_RUNNER: 'session',
    FSD_NOW: String(T0),
    FSD_STATE_ROOT: '',
    FSD_SESSION_VIA: '',
    FSD_DRY: '',
    FSD_DISPATCH_LIVE: '',
    FSD_DISPATCH_FIXTURE: '',
    FSD_DISPATCH_ROUNDS: '',
    FSD_PIN_SHA: '',
    CLAUDE_CONFIG_DIR: '',
  };
  const run = (args, env = {}) =>
    spawnSync(join(bin, 'fsd-dispatch'), args, { encoding: 'utf8', env: { ...base, ...env } });
  const D = join(st, 'dispatch');
  mkdirSync(D);
  return {
    w,
    team,
    bin,
    st,
    repo,
    home,
    D,
    base,
    run,
    state: () => json(join(w, 'state.dump')),
    calls: (all) => {
      try {
        return readFileSync(join(w, 'calls'), 'utf8')
          .trim()
          .split('\n')
          .filter((c) => all || !c.startsWith('fsd-cleanup|'));
      } catch {
        return [];
      }
    },
    put: (f, v) => writeFileSync(join(D, f), typeof v === 'string' ? v : JSON.stringify(v)),
    get: (f) => json(join(D, f)),
    journal: () => {
      try {
        return readFileSync(join(D, 'journal.jsonl'), 'utf8')
          .trim()
          .split('\n')
          .map((l) => JSON.parse(l));
      } catch {
        return [];
      }
    },
    // What the role has to receive: the supervisor notices (which wake) and the inbox.
    inbox: (a) => {
      const out = [];
      try {
        for (const f of readdirSync(join(D, 'notices')).sort()) {
          const n = json(join(D, 'notices', f));
          if (n?.to === a) {
            out.push((n.urgent ? '[urgente] ' : '') + n.text);
          }
        }
      } catch {}
      try {
        out.push(
          ...readFileSync(join(st, 'inbox', a), 'utf8')
            .trim()
            .split('\n')
            .map((l) => JSON.parse(l).text),
        );
      } catch {}
      return out;
    },
    fixture: (g = {}) => {
      const f = join(w, 'fx.json');
      writeFileSync(f, JSON.stringify({ sessions: {}, cards: [], messages: [], deadlocks: [], ...g }));
      return { FSD_DISPATCH_FIXTURE: f };
    },
    live: (list) =>
      writeFileSync(
        join(w, 'state.json'),
        JSON.stringify({ sessions: list.map((s) => ({ alive: true, cwd: repo, ...s })), calls: [] }),
      ),
    stub: () => json(join(w, 'state.json')),
  };
}
const ok = (r, re) => {
  assert.equal(r.status, 0, r.stdout + r.stderr);
  if (re) {
    assert.match(r.stdout, re);
  }
  return r;
};
const issue = (n, o = {}) => ({
  number: n,
  title: `t${n}`,
  body: '- [ ] a',
  state: 'OPEN',
  labels: [{ name: 'size:S' }],
  comments: [],
  ...o,
});
const COL = (await import('./fsd-stages.mjs')).STAGE;
// A single action, really executed; returns the round and what is left in the journal.
const act = (a, o = {}) => {
  const x = world({ decide: [].concat(a), ...o });
  (o.before || (() => {}))(x);
  const r = x.run(['round'], { ...x.fixture(o.fx), ...(o.env || {}) });
  return { x, r, end: x.journal().at(-1) };
};

// ── A coleta ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
test('gather: cards with column, blocked, unsized, PR, head and who already reviewed this head', () => {
  const pr = (number, body, reviews = []) => ({
    number,
    title: 'p',
    body,
    state: 'OPEN',
    isDraft: false,
    baseRefName: 'develop',
    headRefName: 'b',
    headRefOid: 'h1',
    author: { login: 'app/fsd-stuart' },
    reviews,
    reviewRequests: [],
    statusCheckRollup: [],
    mergeable: 'MERGEABLE',
    mergeCommit: null,
    url: 'u',
  });
  const rv = (who, state, oid) => ({
    id: `${who}${state}`,
    author: { login: `fsd-${who}` },
    state,
    commit: oid ? { oid } : null,
  });
  const x = world({
    decide: 'dump',
    board: {
      1: COL.devReady,
      2: COL.review,
      3: COL.backlog,
      4: COL.backlog,
      5: 'Column that does not exist',
      6: COL.devReady,
      7: COL.review,
    },
    issues: {
      1: issue(1),
      2: issue(2),
      3: issue(3, { labels: [] }),
      4: issue(4),
      5: issue(5),
      6: issue(6, { labels: [{ name: 'blocked' }, { name: 'size:M' }] }),
      7: issue(7),
    },
    prs: {
      20: pr(20, 'Closes #2', [rv('mel', 'APPROVED', 'h1'), rv('bob', 'APPROVED', 'old')]),
      21: pr(21, 'Closes #7', [rv('mel', 'DISMISSED', 'h1'), rv('bob', 'CHANGES_REQUESTED', 'h1')]),
    },
  });
  ok(x.run(['round']), /0 action\(s\), 0 done\n/);
  const c = Object.fromEntries(x.state().cards.map((k) => [k.n, k]));
  assert.deepEqual(c[1], { n: 1, column: 'devReady', blocked: false });
  assert.deepEqual(c[2], {
    n: 2,
    column: 'review',
    blocked: false,
    pr: 20,
    head: 'h1',
    reviewedBy: ['mel'],
    author: 'stuart',
    reviewers: ['mel', 'bob'],
  }); // Bob's is from another head
  assert.deepEqual(c[7].reviewedBy, ['bob']); // DISMISSED does not count
  assert.deepEqual(c[3], { n: 3, column: 'backlog', blocked: false, unsized: true });
  assert.equal(c[4].unsized, undefined);
  assert.equal(c[5], undefined);
  assert.equal(c[6].blocked, true);
  const s = x.state();
  assert.equal(s.paused, false);
  assert.equal(s.budgetOk, true);
  assert.equal(s.maxConcurrent, json(join(TEAM, 'agents.json')).dispatch.maxConcurrent);
  assert.deepEqual(s.messages, []);
  assert.deepEqual(s.deadlocks, []);
});

test('gather: CI green after the two approvals → the supervisor takes the card to Ready to Merge; --dry, pending CI or one approval do not move it', () => {
  const ci = (over = {}) =>
    REQUIRED_CI.map((name) => ({
      workflowName: 'regression',
      name,
      status: 'COMPLETED',
      conclusion: 'SUCCESS',
      ...(name === 'paths' ? over : {}),
    }));
  const rv = (who) => ({
    id: who,
    author: { login: `fsd-${who}` },
    state: 'APPROVED',
    commit: { oid: 'h1' },
    submittedAt: '2026-11-21T11:00:00Z',
  });
  const mk = (over, whos = ['mel', 'bob']) =>
    world({
      decide: 'dump',
      board: { 2: COL.review },
      issues: { 2: issue(2) },
      prs: {
        20: {
          number: 20,
          title: 'p',
          body: 'Closes #2',
          state: 'OPEN',
          isDraft: false,
          baseRefName: 'develop',
          headRefName: 'b',
          headRefOid: 'h1',
          author: { login: 'app/fsd-stuart' },
          reviews: whos.map(rv),
          reviewRequests: [],
          statusCheckRollup: ci(over),
          mergeable: 'MERGEABLE',
          mergeCommit: null,
          url: 'u',
        },
      },
    });
  const at = (x) => json(join(x.st, 'board.json'))[2];
  const column = (x) => x.state().cards[0].column;
  let x = mk();
  ok(x.run(['round']));
  assert.equal(column(x), 'mergeReady');
  assert.equal(x.state().cards[0].blocked, false);
  assert.equal(at(x), COL.mergeReady);
  x = mk();
  ok(x.run(['round', '--dry']));
  assert.equal(at(x), COL.review);
  x = mk();
  const f = join(x.st, 'gh.json'),
    g = json(f);
  g.prs[20].reviewDecision = 'REVIEW_REQUIRED';
  writeFileSync(f, JSON.stringify(g)); // falta o code owner
  ok(x.run(['round']));
  assert.equal(at(x), COL.mergeReady);
  assert.equal(x.state().cards[0].blocked, true);
  for (const y of [mk({ status: 'IN_PROGRESS', conclusion: '' }), mk({ conclusion: 'FAILURE' }), mk({}, ['mel'])]) {
    ok(y.run(['round']));
    assert.equal(column(y), 'review');
    assert.equal(at(y), COL.review);
  }
});

test('gather: the round records the column changes and the cost of a closed turn; --dry records nothing; a failure there does not stop the round', () => {
  const mk = () => {
    const x = world({ decide: 'dump', board: { 2: COL.dev }, issues: { 2: issue(2) } });
    writeFileSync(join(x.st, 'cost.json'), JSON.stringify({ session: 's', model: 'm', usd: 0.2, ms: 1000 }));
    return x;
  };
  const log = (x, f) => {
    try {
      return readFileSync(join(x.st, f), 'utf8')
        .trim()
        .split('\n')
        .map((l) => JSON.parse(l));
    } catch {
      return [];
    }
  };
  let x = mk();
  ok(x.run(['round', '--dry']));
  assert.deepEqual([log(x, 'colunas.jsonl'), log(x, 'consumo.jsonl')], [[], []]);
  ok(x.run(['round']));
  ok(x.run(['round']));
  assert.deepEqual(
    log(x, 'colunas.jsonl').map((c) => [c.n, c.from, c.to]),
    [[2, null, 'dev']],
  );
  assert.ok(log(x, 'consumo.jsonl').every((c) => c.usd === 0.2 && c.model === 'm'));
  x = mk();
  mkdirSync(join(x.st, 'colunas.jsonl'));
  ok(x.run(['round']), /usage not recorded: EISDIR/);
});

test('gather: a PullRequest item is not a card; an empty answer of gh and an issue without labels are fine', () => {
  const x = world({
    decide: 'dump',
    gh: 'case "$*" in "issue list"*) echo null; exit 0;; esac',
    cmds: {
      'fsd-board': `echo '[{"column":"${COL.review}","number":9,"type":"PullRequest"},{"column":"${COL.backlog}","number":3,"type":"Issue"}]'`,
    },
  });
  ok(x.run(['round']));
  assert.deepEqual(x.state().cards, [{ n: 3, column: 'backlog', blocked: false, unsized: true }]);
  const y = world({
    decide: 'dump',
    gh: `case "$*" in "issue list"*) echo '[{"number":3}]'; exit 0;; esac`,
    board: { 3: COL.backlog },
  });
  ok(y.run(['round']));
  assert.equal(y.state().cards[0].unsized, true);
});

test('gather: the board fails → the round fails with the reason; garbage in the board is not an empty board', () => {
  for (const [body, re] of [
    ['echo "board down" >&2; exit 4', /fsd-board list failed: .*board down/],
    ['echo junk', /JSON|junk/],
  ]) {
    const x = world({ decide: 'dump', cmds: { 'fsd-board': body } });
    const r = x.run(['round']);
    assert.notEqual(r.status, 0);
    assert.match(r.stdout, re);
    assert.equal(x.state(), undefined);
  }
});

test('gather: PAUSE, and the account usage over the limit, reach decide', () => {
  const p = world({ decide: 'dump' });
  writeFileSync(join(p.st, 'PAUSE'), '');
  ok(p.run(['round']));
  assert.equal(p.state().paused, true);
  const u = world({ decide: 'dump' });
  writeFileSync(join(u.st, 'usage.json'), JSON.stringify({ fetchedAt: Date.now(), five_hour: { utilization: 95 } }));
  ok(u.run(['round']));
  assert.equal(u.state().budgetOk, false);
  const b = world({
    decide: 'dump',
    agents: (c) => {
      delete c.claude_common.usage;
    },
  });
  const r = b.run(['round']); // unreadable brake: the round fails, it does not go on without a brake
  assert.notEqual(r.status, 0);
  assert.match(r.stdout, /claude_common\.usage has no stopPct/);
  assert.equal(b.state(), undefined);
});

test('gather: the limit of the end of the day: dispatch.endOfDayAt, else context.restartAbove, else 0', () => {
  const at = (agents) => {
    const x = world({ decide: 'dump', agents });
    ok(x.run(['round']));
    return x.state().endOfDayAt;
  };
  assert.equal(
    at((c) => {
      c.dispatch.endOfDayAt = 777;
    }),
    777,
  );
  assert.equal(
    at((c) => {
      delete c.dispatch.endOfDayAt;
      c.claude_common.context.restartAbove = 555;
    }),
    555,
  );
  assert.equal(
    at((c) => {
      delete c.dispatch.endOfDayAt;
      delete c.claude_common.context;
    }),
    0,
  );
  assert.equal(
    at((c) => {
      delete c.dispatch.endOfDayAt;
      delete c.claude_common.context.restartAbove;
    }),
    0,
  );
});

test('gather: without "dispatch" in agents.json the round still runs', () => {
  const x = world({
    decide: 'dump',
    agents: (c) => {
      delete c.dispatch;
    },
  });
  ok(x.run(['round']));
  assert.equal(x.state().maxConcurrent, 1);
  assert.equal(x.state().offline, 'byUrgency');
});

test('gather: sessions on, working and off; context from the hook, else from the transcript; end-of-day marks', () => {
  const x = world({ decide: 'dump' });
  x.put('sessions.json', {
    kevin: { sessionId: 'sk' },
    mel: { sessionId: 'sm' },
    stuart: { sessionId: 'ss' },
    bob: { sessionId: 'sb' },
  });
  x.live([
    { id: 'aa1', name: 'kevin', sessionId: 'sk' },
    { id: 'aa2', name: 'mel', sessionId: 'sm' },
    { id: 'aa3', name: 'stuart', sessionId: 'ss' },
  ]);
  const hs = join(x.st, 'session-state');
  mkdirSync(hs);
  writeFileSync(join(hs, 'kevin.json'), JSON.stringify({ state: 'working', session_id: 'sk', ctx: 1234 }));
  writeFileSync(join(hs, 'mel.json'), JSON.stringify({ state: 'idle', session_id: 'other', ctx: 9 }));
  const pj = join(x.home, '.claude', 'projects');
  mkdirSync(join(pj, 'a'), { recursive: true });
  mkdirSync(join(pj, 'b'));
  writeFileSync(
    join(pj, 'b', 'sm.jsonl'),
    JSON.stringify({ type: 'assistant', message: { usage: { input_tokens: 40, output_tokens: 2 } } }) + '\n',
  );
  x.put('eod.json', { mel: { asks: 1 }, stuart: { gaveUp: true } });
  ok(x.run(['round']));
  const s = x.state().sessions;
  assert.deepEqual(s.kevin, { state: 'working', id: 'aa1', sessionId: 'sk', ctx: 1234 });
  assert.deepEqual(s.mel, { state: 'idle', id: 'aa2', sessionId: 'sm', eod: true, ctx: 42 });
  assert.deepEqual(s.stuart, { state: 'idle', id: 'aa3', sessionId: 'ss', eodHold: true }); // no transcript
  assert.deepEqual(s.bob, { state: 'off', sessionId: 'sb' });
  // the transcripts folder also comes from CLAUDE_CONFIG_DIR; no folder, no context and no error
  const cc = join(x.w, 'cc');
  mkdirSync(join(cc, 'projects', 'p'), { recursive: true });
  writeFileSync(
    join(cc, 'projects', 'p', 'sm.jsonl'),
    JSON.stringify({ type: 'assistant', message: { usage: { input_tokens: 7 } } }) + '\n',
  );
  ok(x.run(['round'], { CLAUDE_CONFIG_DIR: cc }));
  assert.equal(x.state().sessions.mel.ctx, 7);
  ok(x.run(['round'], { CLAUDE_CONFIG_DIR: join(x.w, 'nothing') }));
  assert.equal(x.state().sessions.mel.ctx, undefined);
});

test('gather (R25): a live copy that is not the stored conversation is stopped and does not count; --dry only says so', () => {
  const mk = () => {
    const x = world({ decide: 'dump' });
    x.put('sessions.json', { mel: { sessionId: 'right' } });
    x.live([
      { id: 'bad1', name: 'mel', sessionId: 'orfa' },
      { id: 'ok1', name: 'mel', sessionId: 'right' },
      { id: 'out1', name: 'someone', sessionId: 'z' },
      { id: 'kev1', name: 'kevin', sessionId: 'not-saved' },
    ]);
    return x;
  };
  const d = mk();
  ok(d.run(['round', '--dry']), /orphan copy of mel \(bad1\) would be stopped/);
  assert.equal(d.stub().sessions.find((s) => s.id === 'bad1').alive, true);
  const x = mk();
  ok(x.run(['round']), /orphan copy of mel \(bad1\) stopped/);
  assert.deepEqual(
    x
      .stub()
      .sessions.filter((s) => !s.alive)
      .map((s) => s.id),
    ['bad1'],
  );
  assert.equal(x.state().sessions.mel.id, 'ok1');
});

test('gather: the card of a closed issue without an open PR is not work, whatever its column; with an open PR it still is', () => {
  const pr = {
    number: 20,
    title: 'p',
    body: 'Closes #3',
    state: 'OPEN',
    isDraft: false,
    baseRefName: 'develop',
    headRefName: 'b',
    headRefOid: 'h1',
    author: { login: 'app/fsd-stuart' },
    reviews: [],
    reviewRequests: [],
    statusCheckRollup: [],
    mergeable: 'MERGEABLE',
    mergeCommit: null,
    url: 'u',
  };
  const x = world({
    decide: 'dump',
    board: { 1: COL.review, 2: COL.review, 3: COL.review },
    issues: { 1: issue(1), 2: issue(2, { state: 'CLOSED' }), 3: issue(3, { state: 'CLOSED' }) },
    prs: { 20: pr },
  });
  ok(x.run(['round']));
  assert.deepEqual(
    x
      .state()
      .cards.map((c) => [c.n, c.pr ?? null])
      .sort(),
    [
      [1, null],
      [3, 20],
    ],
  );
});
// The 2026-11-24 case: the daemon retired the idle Stuart and the row stayed (blocked, no pid). It counted as running, the turn did a stop,
// which always fails, and the card did not go out for 3 hours (151 failures).
const DEAD = { id: 'ef62', name: 'stuart', sessionId: 'ss', dead: true, prompts: ['a'], context: [] };
test('gather: a row without pid and status is off, keeps the context the hook saved, and as an orphan is left alone', () => {
  const x = world({ decide: 'dump' });
  x.put('sessions.json', { stuart: { sessionId: 'ss' } });
  x.live([DEAD]);
  mkdirSync(join(x.st, 'session-state'));
  writeFileSync(
    join(x.st, 'session-state', 'stuart.json'),
    JSON.stringify({ state: 'idle', session_id: 'ss', ctx: 149003 }),
  );
  ok(x.run(['round']));
  assert.deepEqual(x.state().sessions.stuart, { state: 'off', sessionId: 'ss', ctx: 149003 });
  x.put('sessions.json', { stuart: { sessionId: 'other' } });
  assert.doesNotMatch(ok(x.run(['round'])).stdout, /orphan/);
  assert.equal(x.state().sessions.stuart.ctx, undefined);
});
test('turn: a dead row does not block it (no stop); fresh opens a new conversation that reads the handoff and clears the end-of-day mark', () => {
  for (const fresh of [false, true]) {
    const { x, r } = act(
      {
        type: 'turn',
        to: 'stuart',
        how: 'wake',
        ...(fresh ? { fresh } : {}),
        task: { key: 'fix:#1', kind: 'fix', n: 1 },
        ids: [],
      },
      {
        issues: { 1: issue(1) },
        before: (w) => {
          w.put('sessions.json', { stuart: { sessionId: 'ss', active: true } });
          w.put('eod.json', { stuart: { asks: 1 }, mel: { asks: 2 } });
          w.live([DEAD]);
        },
      },
    );
    ok(r, /1 done/);
    const all = x.stub();
    assert.ok(!all.calls.some((c) => c[0] === 'stop'));
    const s = all.sessions.at(-1);
    assert.equal(s.copyOf, fresh ? undefined : 'ss');
    assert.equal(/New session/.test(s.prompts.at(-1)), fresh);
    assert.equal(x.get('sessions.json').stuart.sessionId, s.sessionId);
    assert.deepEqual(x.get('eod.json'), fresh ? { mel: { asks: 2 } } : { stuart: { asks: 1 }, mel: { asks: 2 } });
  }
});

test('gather: a Backlog card carries its size and held (reserved, standing, decision); readyMin comes from dispatch', () => {
  const l = (...n) => n.map((name) => ({ name }));
  const x = world({
    decide: 'dump',
    board: { 4: COL.backlog, 5: COL.backlog, 6: COL.backlog, 7: COL.backlog, 39: COL.backlog, 8: COL.devReady },
    issues: {
      4: issue(4, { labels: l('size:M') }),
      5: issue(5, { title: 'Alerts (standing issue, never closes)' }),
      6: issue(6, { labels: l('size:L', 'decision') }),
      7: issue(7, { labels: [] }),
      39: issue(39, { labels: l('size:L') }),
      8: issue(8),
    },
  });
  ok(x.run(['round']));
  const c = Object.fromEntries(x.state().cards.map((k) => [k.n, [k.size, k.held, k.unsized]]));
  assert.deepEqual(c, {
    4: ['M', undefined, undefined],
    5: ['S', true, undefined],
    6: ['L', true, undefined],
    7: [undefined, undefined, true],
    39: ['L', true, undefined],
    8: [undefined, undefined, undefined],
  });
  assert.equal(x.state().readyMin, 2);
  const z = world({
    decide: 'dump',
    agents: (a) => {
      delete a.dispatch.readyMin;
    },
  });
  ok(z.run(['round']));
  assert.equal(z.state().readyMin, 0);
});
test('pull: moves the card on the board; a board that does not move it is a failed action', () => {
  const { x, end } = act(
    { type: 'pull', n: 5, column: 'devReady' },
    { board: { 5: COL.backlog }, issues: { 5: issue(5) } },
  );
  assert.equal(end.phase, 'done');
  assert.equal(json(join(x.st, 'board.json'))[5], COL.devReady);
  const bad = act({ type: 'pull', n: 5, column: 'devReady' }, { cmds: { 'fsd-board': 'echo down >&2; exit 4' } });
  assert.equal(bad.end.phase, 'failed');
});

test('gather: an interactive session of the same name is not touched', () => {
  const x = world({ decide: 'dump' });
  exe(join(x.w, 'claude'), `echo '[{"id":"i1","kind":"interactive","name":"mel","sessionId":"orfa"}]'`);
  x.put('sessions.json', { mel: { sessionId: 'right' } });
  const r = ok(x.run(['round'], { FSD_CLAUDE: join(x.w, 'claude') }));
  assert.doesNotMatch(r.stdout, /orphan/);
  assert.equal(x.state().sessions.mel.state, 'off');
});

test('gather (R12): PAUSE.request of a role becomes the PAUSE of the team; --dry leaves it; a failure keeps the request for the next round', () => {
  const mk = () => {
    const x = world({ decide: 'dump' });
    const root = join(x.w, 'root');
    for (const r of ['kevin', 'mel', 'stuart', 'bob']) {
      mkdirSync(join(root, r), { recursive: true });
    }
    writeFileSync(join(root, 'bob', 'PAUSE.request'), 'x');
    return { x, root, req: join(root, 'bob', 'PAUSE.request'), env: { FSD_STATE_ROOT: root } };
  };
  const d = mk();
  ok(d.x.run(['round', '--dry'], d.env));
  assert.ok(existsSync(d.req));
  assert.equal(existsSync(join(d.root, 'PAUSE')), false);
  const a = mk();
  ok(a.x.run(['round'], a.env), /bob hit the account limit: team PAUSE/);
  assert.equal(existsSync(a.req), false);
  assert.ok(existsSync(join(a.root, 'PAUSE')));
  assert.equal(a.x.state().paused, true);
  const f = mk();
  symlinkSync(join(f.root, 'nao', 'existe'), join(f.root, 'PAUSE'));
  ok(f.x.run(['round'], f.env), /pause asked by bob failed: ENOENT/);
  assert.ok(existsSync(f.req));
});

// The sender is the file owner: running as fsd-<role>, all the test files would belong to that role.
test(
  'gather: messages of the outbox reach decide; a bad one is refused, with or without a known sender',
  { skip: /^fsd-/.test(userInfo().username) },
  () => {
    const x = world({ decide: 'dump' });
    const box = (r, f, v) => {
      mkdirSync(join(x.st, 'outbox', r), { recursive: true });
      writeFileSync(join(x.st, 'outbox', r, f), typeof v === 'string' ? v : JSON.stringify(v));
    };
    box('mel', '1.json', { to: 'stuart', text: 'hi', urgent: true });
    box('mel', '2.json', { to: 'mel', text: 'myself' });
    box('mel', '3.json', '{junk');
    box('zeca', '4.json', { to: 'mel', text: 'x' });
    const r = ok(x.run(['round']));
    assert.deepEqual(
      x.state().messages.map((m) => [m.id, m.from, m.to, m.text, m.urgent]),
      [['1', 'mel', 'stuart', 'hi', true]],
    );
    assert.match(r.stdout, /message refused \(mel\): .*message to yourself/);
    assert.match(r.stdout, /message refused \(\?\): unreadable/);
    assert.match(r.stdout, /message refused \(\?\): unknown sender/);
  },
);

const lease = (x, a, f, ref, ago) => {
  mkdirSync(join(x.st, 'leases'), { recursive: true });
  writeFileSync(
    join(x.st, 'leases', `${a}.json`),
    JSON.stringify({
      agent: a,
      for: f,
      what: 'w',
      ref,
      since: new Date(T0 - ago * MIN).toISOString(),
      until: new Date(T0 + 60 * MIN).toISOString(),
    }),
  );
};
const quiet = `case "$*" in "api repos/"*) echo '{"updated_at":"2026-11-20T00:00:00Z"}'; exit 0;; esac`;
test('gather: a cycle of waits is a deadlock for decide; a stalled wait tells Kevin once, and again if it comes back', () => {
  const x = world({ decide: 'dump', gh: quiet });
  lease(x, 'mel', 'bob', '#5', 120);
  lease(x, 'bob', 'mel', '#5', 120);
  ok(x.run(['round']));
  assert.deepEqual(
    x.state().deadlocks.map((d) => d.ref),
    ['#5'],
  );
  const y = world({ decide: 'dump', gh: quiet });
  lease(y, 'mel', 'bob', '#6', 120);
  ok(y.run(['round', '--dry']));
  assert.deepEqual(y.inbox('kevin'), []);
  assert.equal(y.get('stalled.json'), undefined);
  ok(y.run(['round']));
  ok(y.run(['round']));
  assert.equal(y.inbox('kevin').length, 1);
  assert.match(y.inbox('kevin')[0], /STALLED #6.*\(stalled; nobody in a cycle\)/);
  rmSync(join(y.st, 'leases', 'mel.json'));
  ok(y.run(['round']));
  assert.deepEqual(y.get('stalled.json'), {});
  lease(y, 'mel', 'bob', '#6', 120);
  ok(y.run(['round']));
  assert.equal(y.inbox('kevin').length, 2);
});

// The judge's result (R28).
const judging = (st = 'running', agoMin = 1) => ({ '#5': { at: T0 - agoMin * MIN, state: st } });
const judged = ({ out, done, j = judging(), dry = false, agents }) => {
  const x = world({ decide: 'dump', agents });
  x.put('judging.json', j);
  mkdirSync(join(x.D, 'judge'));
  if (out !== undefined) {
    writeFileSync(join(x.D, 'judge', '5.out'), out);
  }
  if (done !== undefined) {
    writeFileSync(join(x.D, 'judge', '5.done'), done);
  }
  ok(x.run(dry ? ['round', '--dry'] : ['round']));
  return x;
};
test('judge result: decided → judged, Kevin told, files gone, never sent again', () => {
  const x = judged({ out: 'fsd-judge: ok', done: '0\n' });
  assert.deepEqual(x.get('judged.json'), ['#5']);
  assert.deepEqual(x.get('judging.json'), {});
  assert.match(x.inbox('kevin')[0], /^#5: the judge decided/);
  assert.equal(existsSync(join(x.D, 'judge', '5.done')), false);
  assert.equal(existsSync(join(x.D, 'judge', '5.out')), false);
  assert.deepEqual(x.state().judged, ['#5']);
  assert.match(judged({ done: '0\n' }).inbox('kevin')[0], /the judge decided/); // without the .out
});
test('judge result: author decision → Kevin gets the comment to post, whole even without the marker', () => {
  const a = judged({
    out: 'fsd-judge: author decision needed\nrest\n**Deadlock: author decision needed**\nbody',
    done: '0',
  });
  assert.match(
    a.inbox('kevin')[0],
    /^\[urgente\] #5: the judge asks for the author's decision.*\n\*\*Deadlock: author decision needed\*\*\nbody$/,
  );
  assert.doesNotMatch(a.inbox('kevin')[0], /resto/);
  const b = judged({ out: 'fsd-judge: author decision needed\nsem marcador XYZ', done: '0' });
  assert.match(b.inbox('kevin')[0], /fsd-judge: author decision needed\nsem marcador XYZ$/);
  assert.equal(
    judged({ out: `fsd-judge: author decision needed\n**Deadlock ${'x'.repeat(6000)}`, done: '0' }).inbox('kevin')[0]
      .length,
    4000,
  );
});
test('judge result: failed → Kevin told with the first line, the ref waits 30 min and goes back', () => {
  const x = judged({ out: 'broke\nmore', done: '3\n' });
  assert.equal(x.get('judging.json')['#5'].state, 'failed');
  assert.match(x.inbox('kevin')[0], /\[urgente\] #5: the judge failed \(exit 3\): broke$/);
  assert.equal(x.get('judged.json'), undefined);
  assert.deepEqual(x.state().judged, ['#5']);
  assert.deepEqual(judged({ j: judging('failed', 29) }).get('judging.json'), judging('failed', 29));
  assert.deepEqual(judged({ j: judging('failed', 31) }).get('judging.json'), {});
});
test('judge result: a .done still empty or unreadable is not a decision: it waits', () => {
  for (const done of ['', '\n', 'junk']) {
    const x = judged({ out: 'halfway', done });
    assert.equal(x.get('judged.json'), undefined);
    assert.deepEqual(x.get('judging.json'), judging());
    assert.deepEqual(x.inbox('kevin'), []);
    assert.ok(existsSync(join(x.D, 'judge', '5.out')));
  }
});
test('judge result: still running waits; past twice the deadline it fails and Kevin is told; the deadline comes from the config', () => {
  const none = judged({});
  assert.deepEqual(none.get('judging.json'), judging());
  assert.deepEqual(none.inbox('kevin'), []);
  const late = judged({ j: judging('running', 21) });
  assert.equal(late.get('judging.json')['#5'].state, 'failed');
  assert.match(late.inbox('kevin')[0], /the judge did not finish in time/);
  assert.equal(judged({ done: 'junk', j: judging('running', 21) }).get('judging.json')['#5'].state, 'failed'); // an unreadable .done also expires
  const cfg0 = (c) => {
    c.timing.judge.timeoutMin = 30;
  };
  assert.equal(judged({ j: judging('running', 59), agents: cfg0 }).get('judging.json')['#5'].state, 'running');
  assert.equal(judged({ j: judging('running', 61), agents: cfg0 }).get('judging.json')['#5'].state, 'failed');
});
test('judge result: --dry changes nothing', () => {
  const x = judged({ out: 'fsd-judge: ok', done: '0', dry: true });
  assert.equal(x.get('judged.json'), undefined);
  assert.deepEqual(x.get('judging.json'), judging());
  assert.ok(existsSync(join(x.D, 'judge', '5.done')));
  assert.deepEqual(x.inbox('kevin'), []);
});

// ── The actions ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
const msg = (x, id, to, text, o = {}) => {
  const d = join(x.st, 'outbox', 'mel');
  mkdirSync(d, { recursive: true });
  const file = join(d, `${id}.json`);
  writeFileSync(file, '{}');
  return { id, file, from: 'mel', to, text, ...o };
};
const withMsgs = (a, ids, cmds) => {
  const x = world({ decide: [a], cmds, issues: { 5: issue(5) } });
  const messages = ids.map((i) => msg(x, i, a.to, `texto ${i}`));
  const r = x.run(['round'], x.fixture({ messages }));
  return { x, r, end: x.journal().at(-1), left: messages.filter((m) => existsSync(m.file)).map((m) => m.id) };
};
test('exec inbox: delivers only the messages of the action and takes them out of the outbox', () => {
  const { x, r, end } = withMsgs({ type: 'inbox', to: 'bob', ids: ['1', '2'] }, ['1', '2', '3'], {});
  ok(r, /1 action\(s\), 1 done\n/);
  assert.deepEqual(x.inbox('bob'), ['texto 1', 'texto 2']);
  assert.equal(end.result, '2 in the inbox of bob');
  assert.ok(existsSync(join(x.st, 'outbox', 'mel', '3.json')));
});
test('exec hold (R5): delivers nothing', () => {
  const { x, end, left } = withMsgs({ type: 'hold', to: 'bob', ids: ['1'], why: 'PAUSE' }, ['1'], {});
  assert.deepEqual(left, ['1']);
  assert.deepEqual(x.inbox('bob'), []);
  assert.equal(end.result, '1 waiting for bob (PAUSE)');
});
test('exec turn with messages: they go in the prompt and leave the outbox only if the turn opened', () => {
  const a = { type: 'turn', to: 'bob', how: 'wake', ids: ['1'] };
  const y = withMsgs(a, ['1'], { 'fsd-session': 'echo opened' });
  assert.deepEqual(y.left, []);
  assert.equal(y.end.result, 'opened');
  assert.match(y.x.calls().join('\n'), /fsd-session\|\|turn bob [\s\S]*texto 1/);
  const n = withMsgs(a, ['1'], { 'fsd-session': 'echo "preflight recusou" >&2; exit 1' });
  ok(n.r, /1 failed/);
  assert.deepEqual(n.left, ['1']);
  assert.equal(n.end.phase, 'failed');
  assert.equal(n.end.error, 'preflight recusou');
});
const task = {
  type: 'turn',
  to: 'stuart',
  how: 'wake',
  task: { key: 'code-delivery:#5', kind: 'code-delivery', n: 5 },
  ids: [],
};
test('exec turn with a task: the card is saved before the call; a refused turn restores the card of before and the task goes back', () => {
  const y = act(task, { cmds: { 'fsd-session': 'echo opened' }, issues: { 5: issue(5) } });
  ok(y.r);
  assert.equal(y.x.get('tasks.json').stuart.n, 5);
  assert.match(y.x.calls()[0], /fsd-session\|\|turn stuart/);
  const T = (x) => {
    const r = spawnSync(
      process.execPath,
      [
        '--input-type=module',
        '-e',
        `const T=await import(${JSON.stringify(join(x.bin, 'fsd-task.mjs'))});console.log(JSON.stringify(T.snapshot('stuart')))`,
      ],
      { encoding: 'utf8', env: x.base },
    );
    return JSON.parse(r.stdout);
  };
  assert.match(T(y.x).card, /#5/);
  const x = world({ decide: [task], cmds: { 'fsd-session': 'echo recusado; exit 1' }, issues: { 5: issue(5) } });
  const before = T(x);
  ok(x.run(['round'], x.fixture()), /1 failed/);
  assert.deepEqual(T(x), before);
  assert.equal(x.get('tasks.json').stuart, undefined);
  x.put('tasks.json', { stuart: { key: 'k', kind: 'fix', n: 4, at: T0 } });
  ok(x.run(['round'], x.fixture({ sessions: { stuart: { state: 'working' } } })));
  assert.equal(x.get('tasks.json').stuart.n, 4); // gives the previous one back
  const none = act(task, { cmds: { 'fsd-session': 'echo opened' }, issues: { 5: issue(5, { body: 'no criteria' }) } });
  ok(none.r);
  assert.equal(none.end.phase, 'done');
});

test('exec endofday: marks, asks and counts; a refused turn takes the mark back', () => {
  const a = { type: 'endofday', to: 'mel', id: 'a1' };
  const y = act(a, { cmds: { 'fsd-session': 'exit 0' } });
  assert.equal(y.end.result, 'end of day asked');
  assert.match(y.x.calls()[0], /turn mel \[fsd-end-of-day\]/);
  assert.ok(existsSync(join(y.x.st, 'session-state', 'mel.eod')));
  assert.deepEqual(y.x.get('eod.json').mel, { sessionId: null, at: T0, asks: 1 });
  const z = act(a, {
    cmds: { 'fsd-session': 'exit 0' },
    before: (x) => {
      x.put('eod.json', { mel: { asks: 2 } });
      x.put('sessions.json', { mel: { sessionId: 'sm' } });
    },
  });
  assert.deepEqual(z.x.get('eod.json').mel, { sessionId: 'sm', at: T0, asks: 3 });
  const n = act(a, { cmds: { 'fsd-session': 'echo ocupado >&2; exit 1' } });
  assert.equal(n.end.error, 'ocupado');
  assert.equal(existsSync(join(n.x.st, 'session-state', 'mel.eod')), false);
  assert.equal(n.x.get('eod.json'), undefined);
});

// Repository with the role's worktree (Mel, by default): dirty (uncommitted change) and/or with an unpushed commit. Returns the path.
const git = (cwd, ...a) => {
  const r = spawnSync('git', ['-C', cwd, '-c', 'user.name=s', '-c', 'user.email=s@s', ...a], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
};
const wt = (x, { dirty, ahead, off, role = 'mel' }) => {
  const p = join(x.w, `roles-${role}`, 'wt');
  mkdirSync(dirname(p));
  git(x.repo, 'init', '-q', '-b', 'develop');
  git(x.repo, 'commit', '-q', '--allow-empty', '-m', 'a');
  git(x.w, 'clone', '-q', '--bare', x.repo, join(x.w, 'o.git'));
  git(x.repo, 'remote', 'add', 'origin', join(x.w, 'o.git'));
  git(x.repo, 'fetch', '-q', 'origin');
  git(x.repo, 'worktree', 'add', '-q', '-b', 'fix/1-a', p);
  if (ahead) {
    git(p, 'commit', '-q', '--allow-empty', '-m', 'b');
  }
  if (dirty) {
    writeFileSync(join(p, 'f'), 'x');
  }
  if (off) {
    rmSync(p, { recursive: true });
  }
  return p;
};
const RET = { type: 'retire', to: 'mel', id: 'a1' };
const retire = (s, o = {}) =>
  act(RET, {
    ...o,
    cmds: { 'fsd-session': 'echo done', ...(o.cmds || {}) },
    before: (x) => {
      x.base.FSD_ROLE_HOME_PREFIX = `${x.w}/roles-`;
      if (s) {
        wt(x, s);
      }
      x.put('eod.json', { mel: { asks: 1 }, bob: { asks: 1 } });
      x.put('tasks.json', { mel: { key: 'k', n: 1, at: T0 }, bob: { key: 'b', n: 2, at: T0 } });
      mkdirSync(join(x.st, 'session-state'));
      writeFileSync(join(x.st, 'session-state', 'mel.eod'), 'x');
      (o.more || (() => {}))(x);
    },
  });
test('exec retire: nothing left on the disk → retired; the marks and the task of the role are cleared, the others stay', () => {
  const { x, end } = retire({}, {});
  assert.equal(end.result, 'retired');
  assert.deepEqual(x.calls(), ['fsd-session||retire mel']);
  assert.deepEqual(x.get('eod.json'), { bob: { asks: 1 } });
  assert.deepEqual(Object.keys(x.get('tasks.json')), ['bob']);
  assert.equal(existsSync(join(x.st, 'session-state', 'mel.eod')), false);
  const f = retire({}, { cmds: { 'fsd-session': 'echo "did not work"; exit 1' } });
  assert.equal(f.end.error, 'did not work');
  assert.deepEqual(Object.keys(f.x.get('eod.json')), ['mel', 'bob']);
  assert.ok(f.x.get('tasks.json').mel);
});
test('exec retire: work only on the disk → not retired, asked again (up to 3), then Kevin once', () => {
  for (const [s, re] of [
    [{ dirty: 1 }, /fix\/1-a \(1 uncommitted change\(s\)\)/],
    [{ ahead: 1 }, /fix\/1-a \(1 unpushed commit\(s\)\)/],
    [{ dirty: 1, ahead: 1 }, /1 uncommitted change\(s\), 1 unpushed commit\(s\)/],
    [{ off: 1 }, /no access to check/],
  ]) {
    const { x, end } = retire(s);
    assert.match(end.result, /^not retired: /);
    assert.match(end.result, re);
    assert.match(x.calls().join('\n'), /turn mel \[fsd-end-of-day\]/);
    assert.match(x.calls().join('\n'), /Still only on disk: /);
    assert.equal(x.get('eod.json').mel.asks, 2);
    assert.ok(x.get('tasks.json').mel);
  }
  const no = retire({ dirty: 1 }, { more: (x) => x.put('eod.json', {}) });
  assert.equal(no.x.get('eod.json').mel.asks, 1);
  const bad = retire({ dirty: 1 }, { cmds: { 'fsd-session': 'echo ocupada; exit 1' } });
  assert.match(bad.end.result, /^not retired: .* \(request failed\)$/);
  assert.doesNotMatch(retire({ dirty: 1 }).end.result, /request failed/);
  const dead = retire({ dirty: 1 }, { cmds: { 'fsd-session': 'kill -9 $$' } });
  assert.match(dead.end.result, /\(request failed\)$/);
  const up = retire({ dirty: 1 }, { more: (x) => x.put('eod.json', { mel: { asks: 3 } }) });
  assert.deepEqual(up.x.calls(), []);
  assert.equal(up.x.get('eod.json').mel.gaveUp, true);
  assert.match(up.x.inbox('kevin')[0], /mel cannot wrap up the day: fix\/1-a/);
  const again = retire({ dirty: 1 }, { more: (x) => x.put('eod.json', { mel: { asks: 3, gaveUp: true } }) });
  assert.deepEqual(again.x.inbox('kevin'), []);
});
// #340: stuck above the limit (held), the conversation is retired even with something only on disk; Kevin knows what is left and the task comes back.
test('exec retire held (#340): retired with work only on the disk; Kevin hears what is left; the task comes back', () => {
  const { x, end } = act(
    { ...RET, held: true },
    {
      cmds: { 'fsd-session': 'echo done' },
      before: (y) => {
        y.base.FSD_ROLE_HOME_PREFIX = `${y.w}/roles-`;
        wt(y, { dirty: 1 });
        y.put('eod.json', { mel: { asks: 3, gaveUp: true } });
        y.put('tasks.json', { mel: { key: 'k', n: 1, at: T0 } });
      },
    },
  );
  assert.equal(end.result, 'retired');
  assert.deepEqual(x.calls(), ['fsd-session||retire mel']);
  assert.match(
    x.inbox('kevin')[0],
    /mel went past the context limit .* Still only on disk: fix\/1-a \(1 uncommitted change\(s\)\)/,
  );
  assert.deepEqual(x.get('tasks.json'), {});
  assert.deepEqual(x.get('eod.json'), {});
});
const sudo = (x, body) => {
  exe(join(x.w, 'sudo'), `printf 'sudo|%s|%s\\n' "$FSD_AGENT" "$*" >> ${join(x.w, 'calls')}\n${body}`);
};
test('exec retire in the container (R11): the role itself says what is unsaved; an unreadable answer never retires', () => {
  const via = (unsaved) => {
    const x = world({ decide: [RET], cmds: { 'fsd-session': 'echo done' } });
    sudo(x, `case "$*" in *unsaved*) ${unsaved};; *) echo "[]";; esac`);
    x.put('eod.json', { mel: { asks: 1 } });
    x.run(['round'], { ...x.fixture(), FSD_SESSION_VIA: 'sudo', PATH: `${x.w}:${process.env.PATH}` });
    return x;
  };
  assert.equal(via('echo "[]"').journal().at(-1).result, 'retired');
  for (const b of ['echo junk', 'exit 1']) {
    assert.match(via(b).journal().at(-1).result, /not retired: \? \(no access to check\)/);
  }
  assert.match(
    via('echo \'[{"branch":"b","dirty":2,"ahead":0}]\'')
      .calls()
      .find((c) => /unsaved/.test(c)),
    /sudo\|\|-n -u fsd-mel .*fsd-session-exec unsaved/,
  );
});

test('exec merge: as Kevin; 0 and 3 are answers, 1 is a refusal of the gate (soft) and anything else is a failure', () => {
  const m = (code) => act({ type: 'merge', n: 80 }, { cmds: { 'fsd-merge': `echo "resposta ${code}"; exit ${code}` } });
  for (const c of [0, 3]) {
    const { x, end } = m(c);
    assert.equal(end.phase, 'done');
    assert.equal(end.result, `resposta ${c}`);
    assert.deepEqual(x.calls(), ['fsd-merge|kevin|80']);
  }
  for (const c of [1, 2, 4]) {
    const { x, r, end } = m(c);
    ok(r, /1 failed/);
    assert.equal(Object.values(x.get('failures.json'))[0].soft === true, c === 1);
    assert.equal(end.phase, 'failed');
    assert.equal(end.error, `resposta ${c}`);
  }
});
const waitFor = (f) => {
  for (let i = 0; i < 100 && !existsSync(f); i++) {
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 50);
  }
  return readFileSync(f, 'utf8').trim();
};
test('exec judge: as Kevin, with only the waits of the ref; output and exit are kept, old ones gone, and the next round reads them', () => {
  const x = world({
    decide: [{ type: 'judge', ref: '#5' }],
    cmds: { 'fsd-judge': 'echo "fsd-judge: ok"; cat "$FSD_JUDGE_WAITS_FILE"; exit 0' },
  });
  lease(x, 'mel', 'bob', '#5', 60);
  lease(x, 'kevin', 'bob', '#9', 60);
  mkdirSync(join(x.D, 'judge'));
  writeFileSync(join(x.D, 'judge', '5.done'), '9');
  ok(x.run(['round'], x.fixture()));
  assert.equal(x.journal().at(-1).result, 'judge called');
  assert.equal(x.get('judging.json')['#5'].state, 'running');
  assert.equal(waitFor(join(x.D, 'judge', '5.done')), '0');
  const out = readFileSync(join(x.D, 'judge', '5.out'), 'utf8');
  assert.match(out, /"ref":"#5"/);
  assert.doesNotMatch(out, /#9/);
  assert.deepEqual(x.calls(), ['fsd-judge|kevin|5']);
  ok(x.run(['round']));
  assert.deepEqual(x.get('judged.json'), ['#5']);
});
test('exec judge in the container: by the wrapper, as fsd-kevin', () => {
  const x = world({ decide: [{ type: 'judge', ref: '#5' }] });
  sudo(x, 'exit 4');
  ok(x.run(['round'], { ...x.fixture(), FSD_SESSION_VIA: 'sudo', PATH: `${x.w}:${process.env.PATH}` }));
  assert.equal(waitFor(join(x.D, 'judge', '5.done')), '4');
  assert.match(
    x.calls()[0],
    /^sudo\|kevin\|-n -u fsd-kevin \/usr\/local\/sbin\/fsd-session-exec judge 5 .*waits\.json$/,
  );
});
test('exec: an unknown action fails by name; the actions after it still run', () => {
  const { x, r } = act([
    { type: 'nothing', to: 'mel' },
    { type: 'hold', to: 'bob', ids: [], why: 'y' },
  ]);
  ok(r, /2 action\(s\), 1 done, 1 failed/);
  assert.deepEqual(
    x.journal().map((e) => e.phase),
    ['intent', 'failed', 'intent', 'done'],
  );
  assert.match(x.journal()[1].error, /unknown action: nothing/);
});
test('--dry and FSD_DRY print the actions and run none', () => {
  for (const [args, env] of [
    [['round', '--dry'], {}],
    [['round'], { FSD_DRY: '1' }],
  ]) {
    const x = world({ decide: [{ type: 'merge', n: 8 }], cmds: { 'fsd-merge': 'exit 0', 'fsd-admit': 'exit 0' } });
    ok(x.run(args, { ...x.fixture(), ...env }), /\[dry\] \{"type":"merge","n":8\}/);
    assert.deepEqual(x.calls(), []);
  }
});

// ── admit, pin, status, loop ────────────────────────────────────────────────────────────────────────────────────────────────────
test('admit (R30): every admitEveryMin, on its own clock; its answer goes to the log except "nothing to do"; not in --dry', () => {
  const x = world({ decide: 'dump', cmds: { 'fsd-admit': 'echo "admitted #1"; echo "more" >&2' } });
  ok(x.run(['round'], { FSD_DRY: '1' }));
  assert.deepEqual(x.calls(), []);
  ok(x.run(['round']), /fsd-admit: admitted #1 \| more/);
  ok(x.run(['round'], { FSD_NOW: String(T0 + 4 * MIN) }));
  assert.equal(x.calls().length, 1);
  ok(x.run(['round'], { FSD_NOW: String(T0 + 6 * MIN) }));
  assert.equal(x.calls().length, 2);
  assert.equal(readFileSync(join(x.D, 'admit.at'), 'utf8'), String(T0 + 6 * MIN));
  x.put('admit.at', 'junk');
  ok(x.run(['round']));
  assert.equal(x.calls().length, 3);
  for (const body of ['echo "fsd-admit: nothing to do"', 'exit 0']) {
    const y = world({ decide: 'dump', cmds: { 'fsd-admit': body } });
    assert.doesNotMatch(ok(y.run(['round'])).stdout, /fsd-admit/);
  }
  const z = world({
    decide: 'dump',
    cmds: { 'fsd-admit': 'exit 0' },
    agents: (c) => {
      delete c.dispatch.admitEveryMin;
    },
  });
  ok(z.run(['round']));
  ok(z.run(['round'], { FSD_NOW: String(T0 + 4 * MIN) }));
  assert.equal(z.calls().length, 1);
  const e = world({ decide: 'dump', cmds: { 'fsd-admit': 'echo hi' } });
  mkdirSync(join(e.D, 'admit.at'));
  ok(e.run(['round']), /fsd-admit: hi/); // unable to save the time, the round goes on
  const g = world({ decide: 'dump' });
  rmSync(join(g.bin, 'fsd-admit'));
  ok(g.run(['round'])); // missing command: the round goes on
});
test('pin: from FSD_PIN_SHA or from the HEAD of the repo; a bad sha is refused; status shows the pin, tasks and judge', () => {
  const x = world();
  ok(x.run(['status']));
  assert.equal(JSON.parse(x.run(['status']).stdout).pin, null);
  ok(x.run(['pin'], { FSD_PIN_SHA: 'abcdef1234' }), /pinned copy abcdef1 at .*abcdef1234.*\nrun: .*fsd-dispatch loop/);
  git(x.repo, 'init', '-q');
  git(x.repo, 'commit', '-q', '--allow-empty', '-m', 'a');
  ok(x.run(['pin']), /pinned copy [0-9a-f]{7}/);
  const y = world();
  const r = y.run(['pin']);
  assert.notEqual(r.status, 0);
  assert.match(r.stdout, /invalid sha/);
  git(y.w, 'init', '-q');
  git(y.w, 'commit', '-q', '--allow-empty', '-m', 'a');
  ok(y.run(['pin'], { FSD_REPO: '' }), /pinned copy [0-9a-f]{7}/); // without FSD_REPO, the clone where team/ lives
  x.put('tasks.json', { mel: { n: 1 } });
  x.put('judged.json', ['#1']);
  x.put('judging.json', { '#2': 1 });
  const s = JSON.parse(ok(x.run(['status'])).stdout);
  assert.match(s.pin.sha, /^[0-9a-f]{40}$/);
  assert.deepEqual([s.tasks, s.judged, s.judging], [{ mel: { n: 1 } }, ['#1'], { '#2': 1 }]);
});
test('no command or an unknown one: usage, exit 2', () => {
  const x = world();
  for (const a of [[], ['nothing']]) {
    const r = x.run(a);
    assert.equal(r.status, 2);
    assert.match(r.stdout, /usage: fsd-dispatch/);
  }
});
const LIVE = { FSD_DISPATCH_LIVE: '1', FSD_DISPATCH_ROUNDS: '1' };
test('loop: only from the pinned copy; the message says which one is in use', () => {
  const x = world({ decide: 'dump' });
  const a = x.run(['loop']);
  assert.equal(a.status, 1);
  assert.match(a.stdout, /in use: none/);
  ok(x.run(['pin'], { FSD_PIN_SHA: 'abcdef1' }));
  const b = x.run(['loop']);
  assert.equal(b.status, 1);
  assert.match(b.stdout, /in use: .*abcdef1/);
});
test('loop: one at a time; the pid file is freed at the end; a pid file that cannot be written is said', () => {
  const x = world({
    decide: 'dump',
    cmds: { 'fsd-session': 'echo "boot ok"', 'fsd-admit': 'exit 0' },
    agents: (c) => {
      c.dispatch.loopSeconds = 60;
    },
  });
  const p = spawn(join(x.bin, 'fsd-dispatch'), ['loop'], {
    env: { ...x.base, FSD_DISPATCH_LIVE: '1' },
    stdio: 'ignore',
  });
  try {
    const f = join(x.D, 'dispatch.pid');
    waitFor(join(x.w, 'state.dump'));
    const r = x.run(['loop'], LIVE);
    assert.equal(r.status, 0);
    assert.match(r.stdout, new RegExp(`already running \\(pid ${p.pid}\\)`));
    assert.ok(existsSync(f));
  } finally {
    p.kill('SIGKILL');
  }
  const z = world({ decide: 'dump' });
  mkdirSync(join(z.D, 'dispatch.pid'));
  const q = z.run(['loop'], LIVE);
  assert.equal(q.status, 0);
  assert.match(q.stdout, /could not get the pid file/);
  const y = world({ decide: 'dump', cmds: { 'fsd-session': 'exit 0', 'fsd-admit': 'exit 0' } });
  ok(y.run(['loop'], LIVE));
  assert.equal(existsSync(join(y.D, 'dispatch.pid')), false);
});
test('loop: SIGTERM, SIGINT and SIGHUP end it with 128+n and free the pid file', async () => {
  for (const [sig, n] of [
    ['SIGTERM', 15],
    ['SIGINT', 2],
    ['SIGHUP', 1],
  ]) {
    const x = world({ decide: 'dump', cmds: { 'fsd-session': 'exit 0', 'fsd-admit': 'exit 0' } });
    const p = spawn(join(x.bin, 'fsd-dispatch'), ['loop'], {
      env: { ...x.base, FSD_DISPATCH_LIVE: '1' },
      stdio: 'ignore',
    });
    const end = new Promise((r) => p.on('exit', (c) => r(c)));
    waitFor(join(x.w, 'state.dump'));
    p.kill(sig);
    assert.equal(await end, 128 + n, sig);
    assert.equal(existsSync(join(x.D, 'dispatch.pid')), false);
  }
});
test('loop: boot of the roles before the first round (R32): the first line, stderr, or "no output"; not in --dry nor with a fixture', () => {
  const b = (body, env = {}) => {
    const x = world({ decide: 'dump', cmds: { 'fsd-session': body, 'fsd-admit': 'exit 0' } });
    return { x, r: ok(x.run(['loop'], { ...LIVE, ...env })) };
  };
  const a = b('echo "relaunched mel"; echo more');
  assert.match(a.r.stdout, /^relaunched mel\n/);
  assert.doesNotMatch(a.r.stdout, /more/);
  assert.match(a.x.calls()[0], /fsd-session\|\|boot/);
  assert.match(b('echo erro >&2').r.stdout, /^erro\n/);
  assert.match(b('exit 0').r.stdout, /fsd-session boot: no output/);
  assert.deepEqual(b('exit 0', { FSD_DRY: '1' }).x.calls(), []);
  const f = world({ decide: 'dump', cmds: { 'fsd-session': 'exit 0' } });
  ok(f.run(['loop'], { ...LIVE, ...f.fixture() }));
  assert.deepEqual(f.calls(), []);
  const g = world({ decide: 'dump', cmds: { 'fsd-admit': 'exit 0' } });
  rmSync(join(g.bin, 'fsd-session'));
  ok(g.run(['loop'], LIVE), /fsd-session boot: no output/);
});
test('loop: what the loop before left without an end is said and marked abandoned', () => {
  const x = world({ decide: 'dump', cmds: { 'fsd-session': 'exit 0', 'fsd-admit': 'exit 0' } });
  x.put('journal.jsonl', '{"t":1,"id":"a","phase":"intent","action":{"type":"merge","n":1}}\n');
  ok(x.run(['loop'], LIVE), /1 action\(s\) of the previous loop never finished/);
  assert.equal(x.journal().at(-1).phase, 'abandoned');
});
test('loop: loopSeconds between rounds (60 without it)', () => {
  const x = world({
    decide: 'dump',
    cmds: { 'fsd-session': 'exit 0', 'fsd-admit': 'exit 0' },
    agents: (c) => {
      c.dispatch.loopSeconds = 0.3;
    },
  });
  const t = Date.now();
  ok(x.run(['loop'], { ...LIVE, FSD_DISPATCH_ROUNDS: '3' }));
  assert.ok(Date.now() - t >= 600);
  const y = world({
    decide: 'dump',
    cmds: { 'fsd-session': 'exit 0', 'fsd-admit': 'exit 0' },
    agents: (c) => {
      delete c.dispatch.loopSeconds;
    },
  });
  const r = spawnSync('timeout', ['3', join(y.bin, 'fsd-dispatch'), 'loop'], {
    encoding: 'utf8',
    env: { ...y.base, FSD_DISPATCH_LIVE: '1', FSD_DISPATCH_ROUNDS: '2' },
  });
  assert.equal(r.status, 124); // still waiting for the 2nd
});

test('exec: a called command that says nothing, dies or is missing fails with a reason, for every action that calls one', () => {
  const acts = {
    turn: [{ type: 'turn', to: 'bob', how: 'wake', ids: [] }, 'fsd-session'],
    task: [task, 'fsd-session'],
    endofday: [{ type: 'endofday', to: 'mel' }, 'fsd-session'],
    retire: [RET, 'fsd-session'],
    merge: [{ type: 'merge', n: 8 }, 'fsd-merge'],
  };
  for (const [k, [a, cmd]] of Object.entries(acts)) {
    for (const [how, re] of [
      ['exit 9', /^no output \(exit 9\)$/],
      ['kill -9 $$', /^no output \(SIGKILL\)$/],
      [null, /^no output \(ENOENT\)$/],
    ]) {
      const { r, end } = act(a, {
        issues: { 5: issue(5) },
        cmds: how ? { [cmd]: how } : {},
        before: (x) => {
          if (!how) {
            rmSync(join(x.bin, cmd));
          }
          git(x.repo, 'init', '-q');
        },
      });
      ok(r, /1 failed/);
      assert.equal(end.phase, 'failed', k);
      assert.match(end.error, re, `${k} ${how}`);
    }
  }
});
test('exec merge: every exit code from 0 to 255 is an answer (0, 3) or a failure', () => {
  const x = world({
    decide: Array.from({ length: 256 }, (_, n) => ({ type: 'merge', n })),
    cmds: { 'fsd-merge': 'echo r; exit $1' },
  });
  ok(x.run(['round'], x.fixture()), /256 action\(s\), 2 done, 254 failed/);
  assert.deepEqual(
    x
      .journal()
      .filter((e) => e.phase === 'done')
      .map((e) => e.action.n),
    [0, 3],
  );
});

test('a task with its delivery made does not expire (R44), by the contract of its kind; without it, after the lease, it goes out again', () => {
  for (const [kind, contract] of [
    ['fix', 'code-delivery'],
    ['review', 'review'],
  ]) {
    for (const made of [true, false]) {
      const x = world({ decide: 'dump' });
      x.put('tasks.json', { mel: { key: 'k', kind, n: 1, at: T0 - 121 * MIN } });
      if (made) {
        const d = join(x.st, 'entregas', contract);
        mkdirSync(d, { recursive: true });
        writeFileSync(join(d, '1-a.json'), '{}');
      }
      ok(x.run(['round'], x.fixture({ sessions: { mel: { state: 'idle' } } })));
      assert.equal(x.state().sessions.mel.task?.key, made ? 'k' : undefined, `${kind} ${made}`);
    }
  }
});
test('exec: no messages in the state and no ids in the action are the same as none', () => {
  for (const fx of [{}, { messages: undefined }]) {
    const { end } = act({ type: 'turn', to: 'bob', how: 'wake' }, { fx, cmds: { 'fsd-session': 'echo opened' } });
    assert.equal(end.result, 'opened');
  }
  const { end } = act(
    { type: 'turn', to: 'bob', how: 'wake' },
    { fx: { messages: [{ id: '1', to: 'bob', file: '/nope' }] }, cmds: { 'fsd-session': 'echo opened' } },
  );
  assert.equal(end.result, 'opened');
});
test('exec retire: without FSD_REPO, the clone the team/ lives in', () => {
  const x = world({ decide: [RET], cmds: { 'fsd-session': 'echo done' } });
  git(x.w, 'init', '-q');
  x.run(['round'], { ...x.fixture(), FSD_REPO: '' });
  assert.equal(x.journal().at(-1).result, 'retired');
});
test('loop: a round that throws anything (Error, text, nothing) is said in one line and the next one runs', () => {
  for (const [what, re] of [
    ["new Error('one\\ntwo')", /round failed: one\n/],
    ["'text'", /round failed: text\n/],
    ['undefined', /round failed: undefined\n/],
  ]) {
    const x = world({
      decide: 'dump',
      cmds: { 'fsd-session': 'exit 0', 'fsd-admit': 'exit 0' },
      agents: (c) => {
        c.dispatch.loopSeconds = 0.01;
      },
    });
    writeFileSync(
      join(x.bin, 'fsd-dispatch.mjs'),
      `export * from ${JSON.stringify(join(x.bin, 'real-decide.mjs'))};\nexport const decide = () => { throw ${what}; };\n`,
    );
    const r = ok(x.run(['loop'], { ...LIVE, FSD_DISPATCH_ROUNDS: '2' }), re);
    assert.equal(r.stdout.match(/round failed/g).length, 2);
    assert.doesNotMatch(r.stdout, /two/);
  }
});

// ── Native migration, stage 1: watch ──────────────────────────────────────────────────────────────────────────────────────────────
const alerts = (x) => x.calls().filter((c) => c.startsWith('fsd-alert|'));
const notice = (x, n) => {
  const d = join(x.D, 'notices');
  mkdirSync(d, { recursive: true });
  writeFileSync(
    join(d, `${n.id || 1}.json`),
    typeof n.raw === 'string'
      ? n.raw
      : JSON.stringify({ from: 'supervisor', to: 'kevin', text: 'hi', urgent: false, ...n }),
  );
};
const working = (x, role, at, o = {}) => {
  const id = `id-${role}`;
  x.put('sessions.json', { ...(x.get('sessions.json') || {}), [role]: { sessionId: id } });
  const prev = json(join(x.w, 'state.json'), { sessions: [] }).sessions || [];
  x.live([...prev, { id: `aa${role.length}bb`, name: role, sessionId: id, prompts: [], ...(o.session || {}) }]);
  const hs = join(x.st, 'session-state');
  mkdirSync(hs, { recursive: true });
  writeFileSync(
    join(hs, `${role}.json`),
    typeof at === 'string' && at.startsWith('raw:')
      ? at.slice(4)
      : JSON.stringify({ state: 'working', at, session_id: id }),
  );
};
const tool = (x, role, name, t, root = x.st) => {
  const d = join(root, role, 'live');
  mkdirSync(d, { recursive: true });
  writeFileSync(join(d, name), typeof t === 'string' ? t : JSON.stringify(t));
};
const ISO = (ms) => new Date(ms).toISOString();

test('a notice of the supervisor wakes Kevin who is off, and goes to the box of who works', () => {
  let x = world();
  notice(x, { text: 'acorde' });
  ok(x.run(['round']), /1 action\(s\), 1 done/);
  const s = x.stub().sessions.find((y) => y.agent === 'kevin');
  assert.match(s.prompts[0], /supervisor: acorde/);
  assert.deepEqual(readdirSync(join(x.D, 'notices')), []);
  x = world();
  notice(x, { text: 'acorde' });
  working(x, 'kevin', ISO(T0));
  ok(x.run(['round']));
  assert.equal(json(join(x.st, 'inbox', 'kevin')).text, 'acorde');
  assert.deepEqual(readdirSync(join(x.D, 'notices')), []);
});
test('a broken notice is refused, said and gone; the round goes on', () => {
  const x = world({ decide: 'dump' });
  notice(x, { id: 1, raw: '{half' });
  notice(x, { id: 2, to: 'nobody' });
  notice(x, { id: 3, text: '  ' });
  notice(x, { id: 4, raw: 'null' });
  notice(x, { id: 5 });
  const r = ok(x.run(['round']));
  assert.equal(r.stdout.match(/notice refused/g).length, 4);
  assert.equal(x.state().messages.length, 1);
  assert.deepEqual(readdirSync(join(x.D, 'notices')), ['5.json']);
});
test('a message left in the box of a role that is not working comes back to the queue and wakes it; --dry leaves it there', () => {
  const mk = () => {
    const x = world();
    mkdirSync(join(x.st, 'inbox'));
    writeFileSync(join(x.st, 'inbox', 'mel'), JSON.stringify({ t: ISO(T0), from: 'bob', text: 'viu?' }) + '\nlixo\n');
    return x;
  };
  const d = mk();
  ok(d.run(['round', '--dry']));
  assert.ok(existsSync(join(d.st, 'inbox', 'mel')));
  const x = mk();
  ok(x.run(['round']), /1 message\(s\) stuck in the inbox of mel/);
  assert.match(x.stub().sessions.find((y) => y.agent === 'mel').prompts[0], /bob: viu\?/);
  const w = mk();
  working(w, 'mel', ISO(T0));
  ok(w.run(['round']));
  assert.ok(existsSync(join(w.st, 'inbox', 'mel'))); // working: her hook delivers
});
test('stuck turn: the session is stopped, the task goes back, Kevin is told; alive ones are left alone', () => {
  const task = { stuart: { key: 'code-delivery:#5', kind: 'code-delivery', n: 5, at: T0 - 60 * MIN } };
  const mk = (at, more = () => {}) => {
    const x = world({ board: { 5: COL.dev }, issues: { 5: issue(5) } });
    x.put('tasks.json', task);
    working(x, 'stuart', at);
    more(x);
    return x;
  };
  const live = (x) => x.stub().sessions[0].alive;
  const run = (x, env = {}) => ok(x.run(['round'], env));
  let x = mk(ISO(T0 - 31 * MIN));
  run(x);
  assert.equal(live(x), false);
  assert.equal(x.get('tasks.json').stuart, undefined);
  assert.match(
    x.inbox('kevin')[0],
    /stuart got stuck \(no signal, 31 min without a signal\) on code-delivery #5.*the task comes back/,
  );
  assert.deepEqual(alerts(x), []);
  assert.deepEqual(
    { ...x.get('stuck.json')['code-delivery:#5'], last: 0 },
    { n: 1, last: 0, role: 'stuart', card: 5, column: 'dev', head: null, held: false },
  );
  x = mk(ISO(T0 - 30 * MIN));
  run(x);
  assert.equal(live(x), true);
  assert.ok(x.get('tasks.json').stuart);
  x = mk(ISO(T0 - 31 * MIN));
  writeFileSync(join(x.st, 'PAUSE'), '');
  run(x);
  assert.equal(live(x), false); // under PAUSE too
  x = mk(ISO(T0 - 31 * MIN));
  ok(x.run(['round', '--dry']), /"type":"unstick"/);
  assert.equal(live(x), true);
  for (const bad of ['raw:{half', 'raw:{"state":"working"}', 'raw:{"state":"working","at":"never"}']) {
    x = mk(bad);
    run(x);
    assert.equal(live(x), true, bad);
  } // no time: counts from the first time
  x = mk('raw:{"state":"working","at":"never"}');
  run(x);
  run(x, { FSD_NOW: String(T0 + 31 * MIN) });
  assert.equal(live(x), false);
  x = mk(ISO(T0 + 600 * MIN));
  run(x);
  assert.equal(live(x), true);
  run(x, { FSD_NOW: String(T0 + 31 * MIN) });
  assert.equal(live(x), false); // a time in the future does not protect
});
test('stuck turn with tools in progress (state root): Bash within its timeout and a recent subagent are alive; garbage is ignored', () => {
  const mk = (tools, at = ISO(T0 - 50 * MIN)) => {
    const x = world({ board: {}, issues: {} });
    const root = join(x.w, 'root');
    for (const r of ['kevin', 'mel', 'stuart', 'bob']) {
      mkdirSync(join(root, r, 'session-state'), { recursive: true });
    }
    working(x, 'stuart', at);
    writeFileSync(
      join(root, 'stuart', 'session-state', 'stuart.json'),
      JSON.stringify({ state: 'working', at, session_id: 'id-stuart' }),
    );
    tools.forEach((t, i) => tool(x, 'stuart', `t${i}`, t, root));
    ok(x.run(['round'], { FSD_STATE_ROOT: root }));
    return { x, root, live: x.stub().sessions[0].alive };
  };
  assert.equal(mk([{ tool: 'Bash', started: T0 - 50 * MIN, timeoutMs: 49 * MIN }]).live, true);
  assert.equal(mk([{ tool: 'Bash', started: T0 - 50 * MIN, timeoutMs: 40 * MIN }]).live, false);
  assert.equal(mk([{ tool: 'Agent', started: T0 - 29 * MIN, timeoutMs: 0 }]).live, true);
  const dead = mk([{ tool: 'Agent', started: T0 - 31 * MIN, timeoutMs: 0 }, 'junk', 'null']);
  assert.equal(dead.live, false);
  assert.equal(existsSync(join(dead.root, 'stuart', 'live')), false);
  const st = mk([], ISO(T0 - 50 * MIN));
  assert.equal(st.live, false);
});
test('the same task stuck maxUnstick times: author alerted, task held until the card moves; the other roles go on', () => {
  const x = world({
    board: { 5: COL.dev, 6: COL.archReady },
    issues: { 5: issue(5), 6: issue(6, { labels: [{ name: 'size:M' }] }) },
  });
  x.put('stuck.json', {
    'code-delivery:#5': { n: 2, last: T0, role: 'stuart', card: 5, column: 'dev', head: null, held: false },
  });
  x.put('tasks.json', { stuart: { key: 'code-delivery:#5', kind: 'code-delivery', n: 5, at: T0 } });
  working(x, 'stuart', ISO(T0 - 40 * MIN));
  ok(x.run(['round']));
  assert.equal(alerts(x).length, 1);
  assert.match(alerts(x)[0], /stuart stuck turn .*3 times: the task is held/);
  assert.match(x.inbox('kevin')[0], /held after 3 times/);
  ok(x.run(['round']));
  const on = (a) => x.stub().sessions.filter((s) => s.agent === a).length;
  assert.equal(on('stuart'), 0);
  assert.equal(on('mel') + on('kevin') > 0, true);
  const b = json(join(x.st, 'board.json'));
  b[5] = COL.devReady;
  writeFileSync(join(x.st, 'board.json'), JSON.stringify(b));
  writeFileSync(join(x.st, 'session-state', 'kevin.json'), '{"state":"idle"}');
  x.live([]);
  rmSync(join(x.D, 'notices'), { recursive: true, force: true });
  x.put('sessions.json', {});
  x.put('tasks.json', {});
  ok(x.run(['round']));
  assert.equal(x.stub().sessions.filter((s) => s.agent === 'stuart').length, 1);
  assert.deepEqual(x.get('stuck.json'), {});
});
test('stuck without a session id, or a stop that fails: a failure that is said, and the task stays', () => {
  const u = act({ type: 'unstick', to: 'mel', why: 'w', quietMin: 9 });
  ok(u.r, /1 failed/);
  assert.match(u.end.error, /mel stuck with no session id/);
  const f = act(
    { type: 'unstick', to: 'mel', id: 'naotem', why: 'w', quietMin: 9 },
    { before: (x) => x.put('tasks.json', { mel: { key: 'k', kind: 'review', n: 1, at: T0 } }) },
  );
  ok(f.r, /1 failed/);
  assert.ok(f.x.get('tasks.json').mel);
  const k = act(
    { type: 'unstick', to: 'kevin', id: 'kk', why: 'w', quietMin: 9 },
    { before: (x) => x.live([{ id: 'kk', name: 'kevin', sessionId: 's' }]) },
  );
  ok(k.r, /1 done/);
  assert.deepEqual(k.x.inbox('kevin'), []); // Kevin does not tell himself
});
test('a turn that always fails: Kevin at the 3rd, the author at the 10th, with waits between them; the others work meanwhile', () => {
  const x = world({
    board: { 5: COL.devReady, 6: COL.archReady },
    issues: { 5: issue(5), 6: issue(6, { labels: [{ name: 'size:M' }] }) },
    cmds: {
      'fsd-session': 'case "$*" in "turn stuart"*) echo "preflight refused"; exit 3;; esac; echo "with a new turn"',
    },
  });
  x.put('tasks.json', {});
  let t = T0;
  const turns = () => x.calls().filter((c) => /^fsd-session\|\|turn stuart/.test(c)).length;
  const round = (dt) => {
    t += dt;
    ok(x.run(['round'], { FSD_NOW: String(t) }));
  };
  round(0);
  assert.equal(turns(), 1);
  round(MIN);
  assert.equal(turns(), 2);
  round(30000);
  assert.equal(turns(), 2); // 2nd failure: waits 1 min
  assert.equal(
    x.calls().some((c) => /turn mel/.test(c)),
    true,
  ); // Mel got the slot while Stuart waits
  round(60000);
  assert.equal(turns(), 3);
  assert.match(
    x
      .calls()
      .filter((c) => /turn kevin/.test(c))
      .join() + x.inbox('kevin').join(),
    /turn stuart code-delivery:#5 failed 3 times in a row: preflight refused/,
  );
  const due = () => Object.values(x.get('failures.json')).find((e) => e.role === 'stuart').retryAt;
  for (let i = 0; i < 20 && turns() < 10; i++) {
    round(Math.max(1, due() - t));
  }
  assert.equal(turns(), 10);
  assert.equal(alerts(x).length, 1);
  assert.match(alerts(x)[0], /stuart repeated failure .*failed 10 times/);
  const f = Object.values(x.get('failures.json')).find((e) => e.role === 'stuart');
  assert.equal(f.n, 10);
  assert.equal(f.retryAt - f.last, 30 * MIN);
});
test('when the turn of Kevin is the one that fails, the author is told at the 3rd', () => {
  const x = world({ cmds: { 'fsd-session': 'exit 9' } });
  notice(x, {});
  for (let i = 0; i < 4; i++) {
    ok(x.run(['round'], { FSD_NOW: String(T0 + i * 5 * MIN) }));
  }
  assert.equal(alerts(x).length, 1);
  assert.match(alerts(x)[0], /kevin repeated failure/);
});
test('a merge the gate refuses goes to Kevin at the 3rd time and never to the author; a success forgets it', () => {
  const x = world({
    decide: [{ type: 'merge', n: 80 }],
    cmds: { 'fsd-merge': 'echo "#80 cannot go in: 1/2"; exit 1' },
  });
  for (let i = 0; i < 14; i++) {
    ok(x.run(['round'], { ...x.fixture(), FSD_NOW: String(T0 + i * 40 * MIN) }));
  }
  assert.equal(x.inbox('kevin').length, 1);
  assert.deepEqual(alerts(x), []);
  assert.equal(Object.values(x.get('failures.json'))[0].n, 14);
  exe(join(x.bin, 'fsd-merge'), 'echo ok');
  ok(x.run(['round'], { ...x.fixture(), FSD_NOW: String(T0 + 600 * MIN) }));
  assert.deepEqual(x.get('failures.json'), {});
});
test('ten rounds that fail in a row alert the author once; a good one clears it and the next streak alerts again', () => {
  const x = world({
    decide: 'dump',
    cmds: { 'fsd-board': 'test -e "$FSD_STATE/ok" && { echo "[]"; exit 0; }; echo down >&2; exit 4' },
    agents: (c) => {
      c.dispatch.loopSeconds = 0.001;
    },
  });
  const loop = (n) => ok(x.run(['loop'], { FSD_DISPATCH_LIVE: '1', FSD_DISPATCH_ROUNDS: String(n) }));
  loop(9);
  assert.deepEqual(alerts(x), []);
  loop(12);
  assert.equal(alerts(x).length, 1);
  assert.match(alerts(x)[0], /supervisor round failing 10 rounds in a row: .*down/);
  loop(10);
  assert.equal(alerts(x).length, 1);
  writeFileSync(join(x.st, 'ok'), '');
  loop(1);
  rmSync(join(x.st, 'ok'));
  loop(10);
  assert.equal(alerts(x).length, 2);
});
test('usage: over the limit turns the PAUSE on and alerts once; only the author turns it off (fsd-resume); a manual PAUSE stays', () => {
  const at = (x, t) => ok(x.run(['round'], { FSD_NOW: String(t) }));
  const P = (x) => existsSync(join(x.st, 'PAUSE')),
    M = (x) => existsSync(join(x.st, 'PAUSE.usage'));
  const use = (x, pct, resets, t = T0) =>
    writeFileSync(
      join(x.st, 'usage.json'),
      JSON.stringify({ fetchedAt: t, five_hour: { utilization: pct, resets_at: resets } }),
    );
  const resume = (x, t, ...a) =>
    spawnSync(process.execPath, [join(BIN, 'fsd-usage.mjs'), 'resume', ...a], {
      env: { ...x.base, FSD_USAGE_NOW: String(t), FSD_DRY: '1' },
      encoding: 'utf8',
    });
  for (const resets of [(T0 + 60 * MIN) / 1000, T0 + 60 * MIN, ISO(T0 + 60 * MIN)]) {
    const x = world({ decide: 'dump' });
    use(x, 95, resets);
    ok(x.run(['round', '--dry']));
    assert.equal(P(x), false);
    at(x, T0);
    assert.equal(P(x) && M(x), true);
    assert.equal(x.state().paused, true);
    at(x, T0 + MIN);
    assert.equal(alerts(x).length, 1);
    assert.match(alerts(x)[0], /usage limit 95% of the 5h window.*fsd-resume/);
    at(x, T0 + 60 * MIN);
    at(x, T0 + 300 * MIN);
    assert.equal(P(x) && M(x), true, 'the window turning over does not resume the team');
    assert.equal(x.state().paused, true);
    assert.equal(resume(x, T0 + 301 * MIN).status, 0);
    at(x, T0 + 302 * MIN);
    assert.equal(P(x) || M(x), false);
    assert.equal(x.state().paused, false);
    use(x, 96, ISO(T0 + 400 * MIN), T0 + 310 * MIN);
    at(x, T0 + 310 * MIN);
    assert.equal(alerts(x).length, 2); // new window, new alert
  }
  const m = world({ decide: 'dump' });
  writeFileSync(join(m.st, 'PAUSE'), 'author');
  use(m, 95, ISO(T0 + 60 * MIN));
  at(m, T0);
  at(m, T0 + 61 * MIN);
  assert.equal(P(m), true);
  assert.equal(readFileSync(join(m.st, 'PAUSE'), 'utf8'), 'author');
  const n = world({ decide: 'dump' });
  use(n, 95, null);
  at(n, T0);
  assert.equal(P(n), true);
  at(n, T0 + 301 * MIN);
  assert.equal(P(n), true); // no return time: goes on until the author
});
test('team stalled: told once after stallMin, not again for the same board, again when the board changes; never under PAUSE', () => {
  const x = world({ decide: 'dump', board: { 5: COL.dev }, issues: { 5: issue(5) } });
  const at = (m) => ok(x.run(['round'], { FSD_NOW: String(T0 + m * MIN) }));
  at(0);
  at(19);
  assert.deepEqual(x.inbox('kevin'), []);
  at(20);
  assert.equal(x.inbox('kevin').length, 1);
  assert.match(x.inbox('kevin')[0], /team stalled for 20 min with 1 open card\(s\): #5 in Developing \(stuart\)/);
  rmSync(join(x.D, 'notices'), { recursive: true });
  at(60);
  assert.deepEqual(x.inbox('kevin'), []);
  at(260);
  assert.equal(x.inbox('kevin').length, 1);
  rmSync(join(x.D, 'notices'), { recursive: true });
  writeFileSync(join(x.st, 'board.json'), JSON.stringify({ 5: COL.changes }));
  at(261);
  assert.equal(x.inbox('kevin').length, 1);
  rmSync(join(x.D, 'notices'), { recursive: true });
  writeFileSync(join(x.st, 'PAUSE'), '');
  writeFileSync(join(x.st, 'board.json'), JSON.stringify({ 5: COL.dev }));
  at(300);
  at(400);
  assert.deepEqual(x.inbox('kevin'), []);
  const e = world({
    decide: 'dump',
    board: { 5: COL.backlog, 6: COL.done, 7: COL.dev },
    issues: { 5: issue(5), 7: issue(7, { labels: [{ name: 'blocked' }] }) },
  });
  for (const m of [0, 30]) {
    ok(e.run(['round'], { FSD_NOW: String(T0 + m * MIN) }));
  }
  assert.deepEqual(e.inbox('kevin'), []);
});
test('an old card is told once per movement; an old PAUSE alerts the author once', () => {
  const x = world({
    decide: 'dump',
    board: { 5: COL.dev },
    issues: { 5: issue(5, { updatedAt: ISO(T0 - 241 * MIN) }) },
  });
  ok(x.run(['round']));
  ok(x.run(['round']));
  assert.deepEqual(x.inbox('kevin'), ['stalled: #5 in Developing for 241 min, owner: stuart']);
  const p = world({ decide: 'dump' });
  writeFileSync(join(p.st, 'PAUSE'), '');
  const old = new Date(T0 - 121 * MIN);
  utimesSync(join(p.st, 'PAUSE'), old, old);
  ok(p.run(['round']));
  ok(p.run(['round']));
  assert.equal(alerts(p).length, 1);
  assert.match(alerts(p)[0], /supervisor PAUSE PAUSE on for 121 min/);
  rmSync(join(p.st, 'PAUSE'));
  ok(p.run(['round']));
  writeFileSync(join(p.st, 'PAUSE'), '');
  utimesSync(join(p.st, 'PAUSE'), old, old);
  ok(p.run(['round']));
  assert.equal(alerts(p).length, 2);
});
test('corrupt state files of the watch do not stop the round', () => {
  for (const f of ['failures.json', 'stuck.json', 'vigil.json', 'alerts.json', 'tasks.json', 'card-stalls.json']) {
    for (const v of ['{half', 'null', '[]', '"x"', '7']) {
      const x = world({ decide: 'dump', board: { 5: COL.dev }, issues: { 5: issue(5) } });
      if (f === 'card-stalls.json') {
        writeFileSync(join(x.st, f), v);
      } else {
        x.put(f, v);
      }
      ok(x.run(['round']), /0 action/);
    }
  }
});

// ── Native migration, stage 2: move on its own ───────────────────────────────────────────────────────────────────────────────────────
const PR = (number, who, o = {}) => ({
  number,
  title: `pr ${number}`,
  body: '',
  state: 'OPEN',
  isDraft: false,
  baseRefName: 'develop',
  headRefName: 'b',
  headRefOid: 'h1',
  author: { login: who === 'fred' ? 'fredericojacobi' : `app/fsd-${who}` },
  reviews: [],
  reviewRequests: [],
  statusCheckRollup: [],
  mergeable: 'MERGEABLE',
  mergeCommit: null,
  url: 'u',
  ...o,
});
const RV = (who, state = 'APPROVED', oid = 'h1') => ({
  id: `${who}${state}`,
  author: { login: `fsd-${who}` },
  state,
  commit: { oid },
  submittedAt: '2026-11-21T11:00:00Z',
});
const GREEN = REQUIRED_CI.map((name) => ({
  workflowName: 'regression',
  name,
  status: 'COMPLETED',
  conclusion: 'SUCCESS',
}));
const turns = (x) => x.stub()?.sessions?.map((s) => s.agent) || [];
const card = (x, n) => x.state().cards.find((c) => c.n === n);
const col = (x, n) => json(join(x.st, 'board.json'))[n];

test('conflict: the card in review or ready to merge goes back to the author of the PR, with the reason in the task', () => {
  for (const from of [COL.review, COL.mergeReady]) {
    const x = world({
      board: { 2: from },
      issues: { 2: issue(2) },
      prs: {
        20: PR(20, 'stuart', {
          body: 'Closes #2',
          mergeable: 'CONFLICTING',
          reviews: [RV('mel'), RV('bob')],
          statusCheckRollup: GREEN,
        }),
      },
    });
    ok(x.run(['round']), /PR #20 conflicts with develop, back to stuart/);
    assert.equal(col(x, 2), COL.changes);
    assert.deepEqual(turns(x), ['stuart']);
    assert.match(x.stub().sessions[0].prompts[0], /fix · #2[\s\S]*PR #20 conflicts with develop: fsd-dev sync/);
    assert.equal(x.get('tasks.json').stuart.key, 'fix:#2@h1!conflito');
  }
  const d = world({
    decide: 'dump',
    board: { 2: COL.review },
    issues: { 2: issue(2) },
    prs: { 20: PR(20, 'stuart', { body: 'Closes #2', mergeable: 'CONFLICTING' }) },
  });
  ok(d.run(['round', '--dry']));
  assert.equal(col(d, 2), COL.review);
  const h = world({
    decide: 'dump',
    board: { 2: COL.review },
    issues: { 2: issue(2) },
    prs: { 20: PR(20, 'fred', { body: 'Closes #2', mergeable: 'CONFLICTING' }) },
  });
  ok(h.run(['round']));
  assert.equal(col(h, 2), COL.review);
  assert.equal(card(h, 2).blocked, true); // conflict on a human's PR: waits for the person
  const f = world({
    decide: 'dump',
    board: { 2: COL.review },
    issues: { 2: issue(2) },
    prs: { 20: PR(20, 'stuart', { body: 'Closes #2', mergeable: 'CONFLICTING' }) },
    cmds: {
      'fsd-board': `case "$1" in list) echo '[{"column":"${COL.review}","number":2,"type":"Issue"}]';; *) echo "out of service" >&2; exit 4;; esac`,
    },
  });
  ok(f.run(['round']), /#2: board not updated/);
  assert.equal(card(f, 2).column, 'review');
});
test('conflict: while GitHub computes (UNKNOWN) the task stays the same; solved, it is gone', () => {
  const x = world({
    board: { 2: COL.review },
    issues: { 2: issue(2) },
    prs: { 20: PR(20, 'stuart', { body: 'Closes #2', mergeable: 'CONFLICTING' }) },
  });
  const set = (o) => {
    const f = join(x.st, 'gh.json'),
      g = json(f);
    Object.assign(g.prs[20], o);
    writeFileSync(f, JSON.stringify(g));
  };
  ok(x.run(['round']));
  assert.deepEqual(x.get('conflicts.json'), { 20: 'h1' });
  writeFileSync(join(x.st, 'session-state-x'), '');
  mkdirSync(join(x.st, 'session-state'), { recursive: true });
  writeFileSync(join(x.st, 'session-state', 'stuart.json'), '{"state":"idle"}');
  set({ mergeable: 'UNKNOWN' });
  ok(x.run(['round']));
  assert.deepEqual(turns(x), ['stuart']);
  set({ mergeable: 'MERGEABLE', headRefOid: 'h2' });
  ok(x.run(['round']));
  assert.deepEqual(x.get('conflicts.json'), {});
});
test('PR of a reviewer: the other reviewer and Kevin review it, never the author; the correction goes to the author', () => {
  const mk = (who, o = {}, column = COL.review) => {
    const x = world({
      board: { 2: column },
      issues: { 2: issue(2) },
      prs: { 20: PR(20, who, { body: 'Closes #2', ...o }) },
      agents: (c) => {
        c.dispatch.maxConcurrent = 4;
      },
    });
    ok(x.run(['round']));
    return x;
  };
  const kinds = (x) => Object.fromEntries(Object.entries(x.get('tasks.json') || {}).map(([r, t]) => [r, t.kind]));
  assert.deepEqual(kinds(mk('mel')), { bob: 'qa', kevin: 'review' });
  assert.deepEqual(kinds(mk('bob')), { mel: 'review', kevin: 'review' });
  assert.deepEqual(kinds(mk('kevin')), { mel: 'review', bob: 'qa' });
  assert.deepEqual(kinds(mk('stuart')), { mel: 'review', bob: 'qa' });
  assert.deepEqual(kinds(mk('mel', { reviews: [RV('bob')] })), { kevin: 'review' });
  assert.deepEqual(kinds(mk('mel', { reviews: [RV('bob', 'CHANGES_REQUESTED')] }, COL.changes)), { mel: 'fix' });
  assert.deepEqual(kinds(mk('fred', { reviews: [RV('bob', 'CHANGES_REQUESTED')] }, COL.changes)), {});
});
test('a correction of Mel does not hold the new card of Stuart', () => {
  const x = world({
    board: { 2: COL.changes, 3: COL.devReady },
    issues: { 2: issue(2), 3: issue(3) },
    prs: { 20: PR(20, 'mel', { body: 'Closes #2', reviews: [RV('bob', 'CHANGES_REQUESTED')] }) },
    agents: (c) => {
      c.dispatch.maxConcurrent = 4;
    },
  });
  ok(x.run(['round']));
  assert.deepEqual(Object.keys(x.get('tasks.json')).sort(), ['mel', 'stuart']);
});
test('PR without a card: reviewed by the PR, with one item of acceptance; merged with the gate open; drafts and main are left alone', () => {
  const x = world({ prs: { 20: PR(20, 'fred', { body: 'no issue' }) } });
  ok(x.run(['round']));
  const s = x.stub().sessions[0];
  assert.equal(s.agent, 'mel');
  assert.match(
    s.prompts[0],
    /review · #20 \(PR without issue\) pr 20 · head h1[\s\S]*Acceptance \(1 items[\s\S]*--acceptance 1/,
  );
  assert.equal(json(join(x.st, 'session-state', 'mel.task.json')).acceptance, 1);
  const m = world({
    prs: { 20: PR(20, 'mel', { reviews: [RV('bob'), RV('kevin')], statusCheckRollup: GREEN }) },
    cmds: { 'fsd-merge': 'echo "#$1 mesclado"' },
  });
  ok(m.run(['round']));
  assert.deepEqual(m.calls(), ['fsd-merge|kevin|20']);
  for (const o of [{ isDraft: true }, { baseRefName: 'main' }, { state: 'CLOSED' }]) {
    const y = world({ decide: 'dump', prs: { 20: PR(20, 'fred', o) } });
    ok(y.run(['round']));
    assert.deepEqual(y.state().cards, []);
  }
  const gone = act({
    type: 'turn',
    to: 'mel',
    how: 'wake',
    task: { key: 'k', kind: 'review', n: 99, pr: 99 },
    ids: [],
  });
  ok(gone.r, /1 failed/);
  assert.match(gone.end.error, /PR #99 not found/);
  const rec = world({ decide: 'dump', prs: { 20: PR(20, 'fred') } });
  ok(rec.run(['round']));
  assert.equal(existsSync(join(rec.st, 'colunas.jsonl')), false); // a PR is not a card: it does not count as a column
});
test('blocked solved and decision asked wake Kevin once; a decision Kevin sent to the author does not', () => {
  const L = (...l) => l.map((name) => ({ name }));
  const x = world({
    decide: 'dump',
    issues: {
      5: issue(5, {
        labels: L('blocked', 'size:S'),
        comments: [{ author: { login: 'fsd-mel' }, body: 'Blocked by #6: merge' }],
      }),
      6: issue(6, { state: 'CLOSED' }),
      7: issue(7, { labels: L('decision') }),
      8: issue(8, {
        labels: L('decision'),
        comments: [{ author: { login: 'fsd-kevin' }, body: 'Deadlock: author decision needed\n\nx' }],
      }),
      39: issue(39, { labels: L('decision') }),
      9: issue(9, {
        labels: L('decision'),
        comments: [{ body: 'Deadlock: author decision needed' }, { body: 'Decision (author, 2026-11-21): no' }],
      }),
    },
  });
  const at = (m) => ok(x.run(['round'], { FSD_NOW: String(T0 + m * MIN) }));
  at(0);
  assert.deepEqual(
    x
      .inbox('kevin')
      .map((t) => t.slice(0, 22))
      .sort(),
    ['#7 asks for a decision', '#9 asks for a decision', 'unblocked: #5 (#6 clos'],
  );
  rmSync(join(x.D, 'notices'), { recursive: true });
  at(1);
  at(6);
  assert.deepEqual(x.inbox('kevin'), []);
  const f = join(x.st, 'gh.json'),
    g = json(f);
  g.issues[7].labels = [];
  writeFileSync(f, JSON.stringify(g));
  at(12);
  g.issues[7].labels = L('decision');
  writeFileSync(f, JSON.stringify(g));
  at(13);
  assert.deepEqual(x.inbox('kevin'), []);
  at(18);
  assert.equal(x.inbox('kevin').length, 1);
  const b = world({
    decide: 'dump',
    issues: { 5: issue(5, { labels: L('blocked'), comments: [{ body: 'Blocked by #6: x' }] }), 6: issue(6) },
  });
  ok(b.run(['round']));
  assert.deepEqual(b.inbox('kevin'), []);
  const e = world({
    decide: 'dump',
    gh: 'case "$*" in "issue list --label blocked"*) echo down >&2; exit 1;; esac',
    issues: { 5: issue(5, { labels: L('blocked') }) },
  });
  ok(e.run(['round']), /triggers not checked: .*down/);
  assert.ok(e.state());
  const half = world({
    decide: 'dump',
    gh: 'case "$*" in "issue view 7"*) test -e "$FSD_STATE/ok" || { echo down >&2; exit 1; };; esac',
    issues: { 7: issue(7, { labels: L('decision') }) },
  });
  ok(half.run(['round']), /triggers not checked/);
  writeFileSync(join(half.st, 'ok'), '');
  ok(half.run(['round']));
  assert.equal(half.inbox('kevin').length, 1);
  const d = world({ decide: 'dump', issues: { 7: issue(7, { labels: L('decision') }) } });
  ok(d.run(['round', '--dry']));
  assert.equal(existsSync(join(d.st, 'decisions.json')), false);
});
test('a wait with a condition: met or impossible, it ends and the one who waits is told; not yet, it stays', () => {
  const wait = (cond, pr, o = {}) => {
    const x = world({ decide: 'dump', prs: pr ? { 20: pr } : {}, issues: o.issues || {}, gh: o.gh });
    mkdirSync(join(x.st, 'leases'));
    writeFileSync(
      join(x.st, 'leases', 'stuart.json'),
      JSON.stringify({
        agent: 'stuart',
        for: 'mel',
        what: 'review',
        ref: '#20',
        since: ISO(T0),
        until: ISO(T0 + 60 * MIN),
        ...(cond ? { cond } : {}),
      }),
    );
    const r = ok(x.run(['round', ...(o.dry ? ['--dry'] : [])]));
    return { r, on: existsSync(join(x.st, 'leases', 'stuart.json')), got: x.inbox('stuart') };
  };
  const C = (on) => ({ pr: 20, on, ...(on === 'new-head' ? { head: 'h0' } : {}) });
  assert.deepEqual(wait(C('new-head'), PR(20, 'mel')).got, [
    '#20 new commit h1. Your wait for mel ("review") is over.',
  ]);
  assert.deepEqual(wait(C('merged'), PR(20, 'mel', { state: 'MERGED' })).got, [
    '#20 merged. Your wait for mel ("review") is over.',
  ]);
  const imp = wait(C('approved'), PR(20, 'mel', { state: 'CLOSED' }));
  assert.equal(imp.on, false);
  assert.match(imp.got[0], /is already closed: approved can no longer happen.*no longer applies/);
  assert.deepEqual(
    [wait(C('approved'), PR(20, 'mel')).on, wait(C('merged'), PR(20, 'mel'), { dry: true }).on],
    [true, true],
  );
  const miss = wait(C('merged'), null);
  assert.equal(miss.on, true);
  assert.match(miss.r.stdout, /wait of stuart on #20 not checked: PR #20 not found/);
  // no condition: the PR or issue that already closed releases the wait (#162)
  const other = { 1: issue(1) };
  assert.match(
    wait(null, PR(20, 'mel', { state: 'MERGED' }), { issues: other }).got[0],
    /#20 is already closed.*no longer applies/,
  );
  assert.equal(wait(null, PR(20, 'mel'), { issues: other }).on, true);
  assert.equal(wait(null, null, { issues: { ...other, 20: issue(20) } }).on, true);
  assert.equal(wait(null, null, { issues: { ...other, 20: issue(20, { state: 'CLOSED' }) } }).on, false);
  assert.equal(wait(null, null).on, true); // an empty list does not say which closed
});

// ── Native migration, stage 3: notices, waits and new conversation ──────────────────────────────────────────────────────────────────────
test('a quiet message opens no turn and goes with the next one; with a loud one it goes along', () => {
  const x = world();
  notice(x, { id: 1, text: 'calma', quiet: true });
  const r = ok(x.run(['round']));
  assert.deepEqual(turns(x), []);
  assert.equal(x.journal().at(-1).result, '1 waiting for kevin (no rush: goes on the next turn)');
  assert.match(r.stdout, /1 done/);
  notice(x, { id: 2, text: 'acorde' });
  ok(x.run(['round']));
  assert.match(x.stub().sessions[0].prompts[0], /calma[\s\S]*acorde/);
  assert.deepEqual(readdirSync(join(x.D, 'notices')), []);
  const t = world({ board: { 5: COL.devReady }, issues: { 5: issue(5) } });
  notice(t, { to: 'stuart', text: 'calma', quiet: true });
  ok(t.run(['round']));
  assert.match(t.stub().sessions[0].prompts[0], /code-delivery · #5[\s\S]*calma/);
});
test('fsd-restart: idle → retired with nothing left on the disk; off → the next task opens a new conversation; the request is used once', () => {
  const ask = (x, r) => {
    mkdirSync(join(x.st, 'session-state'), { recursive: true });
    writeFileSync(join(x.st, 'session-state', `${r}.restart`), '{}');
  };
  const there = (x, r) => existsSync(join(x.st, 'session-state', `${r}.restart`));
  const x = world();
  working(x, 'mel', ISO(T0));
  ask(x, 'mel');
  ok(x.run(['round']));
  assert.equal(x.stub().sessions[0].alive, true);
  assert.ok(there(x, 'mel')); // working: waits for the end of the turn
  writeFileSync(join(x.st, 'session-state', 'mel.json'), JSON.stringify({ state: 'idle' }));
  ok(x.run(['round']));
  assert.equal(x.stub().sessions[0].alive, false);
  assert.equal(there(x, 'mel'), false);
  assert.equal(x.get('sessions.json').mel.sessionId, undefined);
  const o = world({ board: { 5: COL.devReady }, issues: { 5: issue(5) } });
  o.put('sessions.json', { stuart: { sessionId: 'old' } });
  ask(o, 'stuart');
  ok(o.run(['round']));
  assert.match(o.stub().sessions[0].prompts[0], /New session/);
  assert.equal(there(o, 'stuart'), false);
});
// #342, end to end with the real code: above the limit the role only saves through fsd-handoff, and the conversation closes with nothing on disk.
test('over the context limit (#342): the guard lets fsd-handoff through, fsd-handoff saves the branch without a PR and asks the restart, the round retires and the next task opens a new conversation', () => {
  for (const role of ['kevin', 'mel', 'stuart', 'bob']) {
    const x = world();
    x.base.FSD_ROLE_HOME_PREFIX = `${x.w}/roles-`;
    const p = wt(x, { ahead: 1, role }); // one unpushed commit, no PR
    working(x, role, ISO(T0));
    const above = Number(
      spawnSync(process.execPath, [join(x.bin, 'fsd-context.mjs'), role, 'restartAbove'], {
        encoding: 'utf8',
        env: x.base,
      }).stdout,
    );
    assert.ok(above > 0, role);
    // The transcript of this conversation (the role's newest, and the saved session's), above the limit.
    const tr = join(x.home, '.claude', 'projects', 'p', `id-${role}.jsonl`);
    mkdirSync(dirname(tr), { recursive: true });
    writeFileSync(
      tr,
      JSON.stringify({
        type: 'assistant',
        message: { model: 'x', usage: { input_tokens: above + 1000, output_tokens: 1 }, content: [] },
      }) + '\n',
    );
    const env = { ...x.base, FSD_AGENT: role };
    // (a) the guard: fsd-handoff and the handover pass, Read does not.
    const guard = (tool_name, tool_input = {}) => {
      const r = spawnSync(join(x.bin, 'fsd-context-guard'), [], {
        encoding: 'utf8',
        env,
        input: JSON.stringify({
          hook_event_name: 'PreToolUse',
          tool_name,
          tool_input,
          transcript_path: tr,
          session_id: `id-${role}`,
        }),
      });
      return r.stdout ? JSON.parse(r.stdout).hookSpecificOutput?.permissionDecision : undefined;
    };
    assert.equal(guard('Bash', { command: 'fsd-handoff' }), undefined, role);
    assert.equal(guard('mcp__ai-memory__memory_handoff_begin', { title: 'x' }), undefined, role);
    assert.equal(guard('Read', { file_path: '/x' }), 'deny', role);
    // (b) the real fsd-handoff, without flags: push of the branch without a PR and the request for a new conversation.
    const h = spawnSync(join(x.bin, 'fsd-handoff'), [], { encoding: 'utf8', env, cwd: p });
    assert.equal(h.status, 0, `${role}: ${h.stdout}${h.stderr}`);
    const head = spawnSync('git', ['-C', p, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).stdout.trim();
    const remote = spawnSync('git', ['-C', join(x.w, 'o.git'), 'rev-parse', 'refs/heads/fix/1-a'], {
      encoding: 'utf8',
    });
    assert.equal(remote.stdout.trim(), head, `${role}: ${h.stdout}`);
    assert.ok(existsSync(join(x.st, 'session-state', `${role}.restart`)), `${role}: ${h.stdout}`);
    assert.deepEqual(json(join(x.st, 'gh.json')).prs, {}, role);
    // (c) the end of the turn: idle, nothing only on disk → retired; the next task opens a new session.
    writeFileSync(join(x.st, 'session-state', `${role}.json`), JSON.stringify({ state: 'idle' }));
    ok(x.run(['round']));
    assert.equal(x.journal().at(-1).result, 'retired', role);
    assert.equal(x.get('sessions.json')[role].sessionId, undefined, role);
    assert.equal(existsSync(join(x.st, 'session-state', `${role}.restart`)), false, role);
    notice(x, { to: role, text: 'next task' });
    ok(x.run(['round']));
    const s = x.stub().sessions.at(-1);
    assert.equal(s.agent, role);
    assert.match(s.prompts[0], /New session[\s\S]*next task/, role);
  }
});
test('red CI wakes the author of the PR once per head; green, draft, or of a person, no', () => {
  const RED = GREEN.map((c, i) => (i ? c : { ...c, conclusion: 'FAILURE' }));
  const x = world({
    decide: 'dump',
    prs: {
      20: PR(20, 'stuart', { statusCheckRollup: RED }),
      21: PR(21, 'fred', { statusCheckRollup: RED }),
      22: PR(22, 'mel', { statusCheckRollup: RED, isDraft: true }),
      23: PR(23, 'mel', { statusCheckRollup: GREEN }),
    },
  });
  ok(x.run(['round']));
  ok(x.run(['round']));
  assert.equal(x.inbox('stuart').length, 1);
  assert.match(x.inbox('stuart')[0], /Regression CI red on PR #20 \(h1\)/);
  assert.deepEqual(x.inbox('mel'), []);
  rmSync(join(x.D, 'notices'), { recursive: true });
  const f = join(x.st, 'gh.json'),
    g = json(f);
  g.prs[20].headRefOid = 'h2';
  writeFileSync(f, JSON.stringify(g));
  ok(x.run(['round']));
  assert.equal(x.inbox('stuart').length, 1);
});

// ── Native migration, stage 4: what the tmux catalog still covered ───────────────────────────────────────────────────────────────
const hookState = (x, role, o) => {
  mkdirSync(join(x.st, 'session-state'), { recursive: true });
  writeFileSync(join(x.st, 'session-state', `${role}.json`), JSON.stringify(o));
};
test('overflow: the blown conversation is retired without asking anything in it, and the task goes to a new one', () => {
  const x = world({ board: { 5: COL.dev }, issues: { 5: issue(5) } });
  working(x, 'stuart', ISO(T0));
  hookState(x, 'stuart', {
    state: 'idle',
    at: ISO(T0),
    session_id: 'id-stuart',
    blown: true,
    error: 'invalid_request',
  });
  x.put('tasks.json', { stuart: { key: 'code-delivery:#5', kind: 'code-delivery', n: 5, at: T0 } });
  ok(x.run(['round']));
  assert.equal(x.stub().sessions[0].alive, false);
  assert.equal(x.get('sessions.json').stuart.sessionId, undefined);
  assert.equal(x.get('tasks.json').stuart, undefined);
  assert.match(x.inbox('kevin')[0], /stuart blew the context/);
  rmSync(join(x.D, 'notices'), { recursive: true });
  ok(x.run(['round']));
  const s = x.stub().sessions.at(-1);
  assert.equal(s.agent, 'stuart');
  assert.equal(s.copyOf, undefined);
  assert.match(s.prompts[0], /New session[\s\S]*code-delivery · #5/);
});
test('nudge: an idle role with a task and no delivery gets it again after idleMin, up to maxNudges; a wait, a delivery or a stop hold it', () => {
  const mk = (more = () => {}) => {
    const x = world({ board: { 5: COL.dev }, issues: { 5: issue(5) } });
    working(x, 'stuart', ISO(T0));
    hookState(x, 'stuart', { state: 'idle', at: ISO(T0), session_id: 'id-stuart', error: 'overloaded' });
    x.put('tasks.json', { stuart: { key: 'code-delivery:#5', kind: 'code-delivery', n: 5, at: T0 } });
    more(x);
    return x;
  };
  const n = (x) => x.stub().sessions.filter((s) => s.agent === 'stuart').length,
    at = (x, m) => x.run(['round'], { FSD_NOW: String(T0 + m * MIN) });
  let x = mk();
  ok(at(x, 4));
  assert.equal(n(x), 0);
  ok(at(x, 5), /stuart stopped without delivering code-delivery #5 \(overloaded\): task again \(time 1\)/);
  assert.equal(n(x), 1);
  const idle = (m) =>
    hookState(x, 'stuart', {
      state: 'idle',
      at: ISO(T0 + m * MIN),
      session_id: x.get('sessions.json').stuart.sessionId,
    });
  idle(6);
  ok(at(x, 8));
  assert.equal(n(x), 1);
  ok(at(x, 12), /time 2/);
  idle(13);
  ok(at(x, 20), /time 3/);
  assert.match(x.inbox('kevin').join(), /This is the last one; after that only in 120 min/);
  idle(21);
  ok(at(x, 60));
  assert.equal(n(x), 3);
  x = mk((y) => {
    mkdirSync(join(y.st, 'leases'));
    writeFileSync(
      join(y.st, 'leases', 'stuart.json'),
      JSON.stringify({ agent: 'stuart', for: 'mel', what: 'x', ref: null, since: ISO(T0), until: ISO(T0 + 90 * MIN) }),
    );
  });
  ok(at(x, 30));
  assert.equal(n(x), 0);
  x = mk((y) => y.put('stopped.json', { stuart: { at: 1 } }));
  ok(at(x, 30));
  assert.equal(n(x), 0);
  x = mk((y) => {
    const d = join(y.st, 'entregas', 'code-delivery');
    mkdirSync(d, { recursive: true });
    writeFileSync(join(d, '5-a.json'), '{}');
  });
  ok(at(x, 30));
  assert.equal(n(x), 0);
});
test('a review asked again on the same head is the task of that reviewer again', () => {
  const mk = (asked) => {
    const x = world({
      board: { 2: COL.review },
      issues: { 2: issue(2) },
      prs: {
        20: PR(20, 'stuart', {
          body: 'Closes #2',
          reviews: [RV('mel', 'CHANGES_REQUESTED'), RV('bob')],
          reviewRequests: asked,
        }),
      },
    });
    ok(x.run(['round']));
    return turns(x);
  };
  assert.deepEqual(mk([]), []);
  assert.deepEqual(mk([{ login: 'fsd-mel' }]), ['mel']);
});

test('cleanup: the supervisor calls it every cleanup.loopSeconds, in a process of its own; never in --dry', () => {
  const x = world({
      decide: 'dump',
      agents: (c) => {
        c.timing.cleanup.loopSeconds = 600;
      },
    }),
    n = () => {
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 400);
      return x.calls(true).filter((c) => c === 'fsd-cleanup||--once').length;
    };
  ok(x.run(['round', '--dry']));
  assert.equal(n(), 0);
  ok(x.run(['round']));
  assert.equal(n(), 1);
  ok(x.run(['round'], { FSD_NOW: String(T0 + 9 * MIN) }));
  assert.equal(n(), 1);
  ok(x.run(['round'], { FSD_NOW: String(T0 + 10 * MIN) }));
  assert.equal(n(), 2);
  const b = world({ decide: 'dump' });
  rmSync(join(b.bin, 'fsd-cleanup'));
  ok(b.run(['round']), /cleanup did not start: ENOENT/);
});

test('a correction that was sent leaves Changes Requested even if the card stayed there; asked changes and conflicts keep it', () => {
  const mk = (o) => {
    const x = world({
      decide: 'dump',
      board: { 2: COL.changes },
      issues: { 2: issue(2) },
      prs: { 20: PR(20, 'stuart', { body: 'Closes #2', ...o }) },
    });
    ok(x.run(['round']));
    return [card(x, 2).column, col(x, 2)];
  };
  assert.deepEqual(mk({ headRefOid: 'h2', reviews: [RV('bob', 'CHANGES_REQUESTED', 'h1')] }), ['review', COL.review]);
  assert.deepEqual(mk({ reviews: [RV('bob', 'CHANGES_REQUESTED')] }), ['changes', COL.changes]);
  assert.deepEqual(mk({ mergeable: 'CONFLICTING' }), ['changes', COL.changes]);
  assert.deepEqual(mk({ isDraft: true }), ['changes', COL.changes]);
  const d = world({
    decide: 'dump',
    board: { 2: COL.changes },
    issues: { 2: issue(2) },
    prs: { 20: PR(20, 'stuart', { body: 'Closes #2' }) },
  });
  ok(d.run(['round', '--dry']));
  assert.equal(col(d, 2), COL.changes);
});
