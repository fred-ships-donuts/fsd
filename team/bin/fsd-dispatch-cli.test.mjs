// O supervisor de ponta a ponta, por processo: a coleta (o estado exato que chega ao decide), cada ação executada (sucesso e falha) e os
// comandos round/loop/pin/status. GitHub, quadro e claude falsos (fake-gh, FSD_BOARD_FAKE, stub-claude); o código é o de verdade, numa
// cópia do team/ em que só o decide (para ver o estado ou mandar uma ação) e os comandos chamados podem ser trocados.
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

// world({ decide, cmds, agents, issues, prs, board, gh }) — decide: 'real' | 'dump' (grava o estado, 0 ação) | [ações]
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
    // O que o papel tem para receber: os avisos do supervisor (que acordam) e a caixa.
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
// Uma ação só, executada de verdade; devolve a rodada e o que ficou no diário.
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
      5: 'Coluna que não existe',
      6: COL.devReady,
      7: COL.changes, // #188: com a mudança pedida no head, Changes Requested é a coluna certa (senão o supervisor a move)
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
      20: pr(20, 'Closes #2', [rv('mel', 'APPROVED', 'h1'), rv('bob', 'APPROVED', 'velho')]),
      21: pr(21, 'Closes #7', [rv('mel', 'DISMISSED', 'h1'), rv('bob', 'CHANGES_REQUESTED', 'h1')]),
    },
  });
  ok(x.run(['round']), /0 ação\(ões\), 0 feita\(s\)\n/);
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
  }); // a do Bob é de outro head
  assert.deepEqual(c[7].reviewedBy, ['bob']); // DISMISSED não conta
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
  ok(x.run(['round']), /consumo não registrado: EISDIR/);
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
    ['echo "quadro fora" >&2; exit 4', /fsd-board list falhou: .*quadro fora/],
    ['echo lixo', /JSON|lixo/],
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
  const r = b.run(['round']); // freio ilegível: a rodada falha, não segue sem freio
  assert.notEqual(r.status, 0);
  assert.match(r.stdout, /claude_common\.usage sem stopPct/);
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
  writeFileSync(join(hs, 'mel.json'), JSON.stringify({ state: 'idle', session_id: 'outra', ctx: 9 }));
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
  assert.deepEqual(s.stuart, { state: 'idle', id: 'aa3', sessionId: 'ss', eodHold: true }); // sem transcript
  assert.deepEqual(s.bob, { state: 'off', sessionId: 'sb' });
  // a pasta dos transcripts também vem do CLAUDE_CONFIG_DIR; sem a pasta, sem contexto e sem erro
  const cc = join(x.w, 'cc');
  mkdirSync(join(cc, 'projects', 'p'), { recursive: true });
  writeFileSync(
    join(cc, 'projects', 'p', 'sm.jsonl'),
    JSON.stringify({ type: 'assistant', message: { usage: { input_tokens: 7 } } }) + '\n',
  );
  ok(x.run(['round'], { CLAUDE_CONFIG_DIR: cc }));
  assert.equal(x.state().sessions.mel.ctx, 7);
  ok(x.run(['round'], { CLAUDE_CONFIG_DIR: join(x.w, 'nada') }));
  assert.equal(x.state().sessions.mel.ctx, undefined);
});

test('gather (R25): a live copy that is not the stored conversation is stopped and does not count; --dry only says so', () => {
  const mk = () => {
    const x = world({ decide: 'dump' });
    x.put('sessions.json', { mel: { sessionId: 'certa' } });
    x.live([
      { id: 'bad1', name: 'mel', sessionId: 'orfa' },
      { id: 'ok1', name: 'mel', sessionId: 'certa' },
      { id: 'out1', name: 'alguem', sessionId: 'z' },
      { id: 'kev1', name: 'kevin', sessionId: 'sem-gravada' },
    ]);
    return x;
  };
  const d = mk();
  ok(d.run(['round', '--dry']), /cópia órfã de mel \(bad1\) seria parada/);
  assert.equal(d.stub().sessions.find((s) => s.id === 'bad1').alive, true);
  const x = mk();
  ok(x.run(['round']), /cópia órfã de mel \(bad1\) parada/);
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
// O caso de 2026-11-24: o daemon aposentou o Stuart ocioso e a linha ficou (blocked, sem pid). Contava como ligada, o turno fazia stop,
// que falha sempre, e o card não saiu por 3 horas (151 falhas).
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
  x.put('sessions.json', { stuart: { sessionId: 'outra' } });
  assert.doesNotMatch(ok(x.run(['round'])).stdout, /órfã/);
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
        task: { key: 'correcao:#1', kind: 'correcao', n: 1 },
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
    ok(r, /1 feita/);
    const all = x.stub();
    assert.ok(!all.calls.some((c) => c[0] === 'stop'));
    const s = all.sessions.at(-1);
    assert.equal(s.copyOf, fresh ? undefined : 'ss');
    assert.equal(/Sessão nova/.test(s.prompts.at(-1)), fresh);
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
  const bad = act({ type: 'pull', n: 5, column: 'devReady' }, { cmds: { 'fsd-board': 'echo fora >&2; exit 4' } });
  assert.equal(bad.end.phase, 'failed');
});

test('gather: an interactive session of the same name is not touched', () => {
  const x = world({ decide: 'dump' });
  exe(join(x.w, 'claude'), `echo '[{"id":"i1","kind":"interactive","name":"mel","sessionId":"orfa"}]'`);
  x.put('sessions.json', { mel: { sessionId: 'certa' } });
  const r = ok(x.run(['round'], { FSD_CLAUDE: join(x.w, 'claude') }));
  assert.doesNotMatch(r.stdout, /órfã/);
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
  ok(a.x.run(['round'], a.env), /bob bateu no limite da conta: PAUSE do time/);
  assert.equal(existsSync(a.req), false);
  assert.ok(existsSync(join(a.root, 'PAUSE')));
  assert.equal(a.x.state().paused, true);
  const f = mk();
  symlinkSync(join(f.root, 'nao', 'existe'), join(f.root, 'PAUSE'));
  ok(f.x.run(['round'], f.env), /pausa pedida por bob falhou: ENOENT/);
  assert.ok(existsSync(f.req));
});

// O remetente é o dono do arquivo: rodando como fsd-<papel>, todos os arquivos do teste seriam desse papel.
test(
  'gather: messages of the outbox reach decide; a bad one is refused, with or without a known sender',
  { skip: /^fsd-/.test(userInfo().username) },
  () => {
    const x = world({ decide: 'dump' });
    const box = (r, f, v) => {
      mkdirSync(join(x.st, 'outbox', r), { recursive: true });
      writeFileSync(join(x.st, 'outbox', r, f), typeof v === 'string' ? v : JSON.stringify(v));
    };
    box('mel', '1.json', { to: 'stuart', text: 'oi', urgent: true });
    box('mel', '2.json', { to: 'mel', text: 'eu mesma' });
    box('mel', '3.json', '{lixo');
    box('zeca', '4.json', { to: 'mel', text: 'x' });
    const r = ok(x.run(['round']));
    assert.deepEqual(
      x.state().messages.map((m) => [m.id, m.from, m.to, m.text, m.urgent]),
      [['1', 'mel', 'stuart', 'oi', true]],
    );
    assert.match(r.stdout, /mensagem recusada \(mel\): .*para si mesmo/);
    assert.match(r.stdout, /mensagem recusada \(\?\): ilegível/);
    assert.match(r.stdout, /mensagem recusada \(\?\): remetente desconhecido/);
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
  assert.match(y.inbox('kevin')[0], /STALLED #6.*\(parado; ninguém em ciclo\)/);
  rmSync(join(y.st, 'leases', 'mel.json'));
  ok(y.run(['round']));
  assert.deepEqual(y.get('stalled.json'), {});
  lease(y, 'mel', 'bob', '#6', 120);
  ok(y.run(['round']));
  assert.equal(y.inbox('kevin').length, 2);
});

// O resultado do juiz (R28).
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
  assert.match(x.inbox('kevin')[0], /^#5: o juiz decidiu/);
  assert.equal(existsSync(join(x.D, 'judge', '5.done')), false);
  assert.equal(existsSync(join(x.D, 'judge', '5.out')), false);
  assert.deepEqual(x.state().judged, ['#5']);
  assert.match(judged({ done: '0\n' }).inbox('kevin')[0], /o juiz decidiu/); // sem o .out
});
test('judge result: author decision → Kevin gets the comment to post, whole even without the marker', () => {
  const a = judged({
    out: 'fsd-judge: author decision needed\nresto\n**Deadlock: author decision needed**\ncorpo',
    done: '0',
  });
  assert.match(
    a.inbox('kevin')[0],
    /^\[urgente\] #5: o juiz pede a decisão do autor.*\n\*\*Deadlock: author decision needed\*\*\ncorpo$/,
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
  const x = judged({ out: 'quebrou\nmais', done: '3\n' });
  assert.equal(x.get('judging.json')['#5'].state, 'failed');
  assert.match(x.inbox('kevin')[0], /\[urgente\] #5: o juiz falhou \(exit 3\): quebrou$/);
  assert.equal(x.get('judged.json'), undefined);
  assert.deepEqual(x.state().judged, ['#5']);
  assert.deepEqual(judged({ j: judging('failed', 29) }).get('judging.json'), judging('failed', 29));
  assert.deepEqual(judged({ j: judging('failed', 31) }).get('judging.json'), {});
});
test('judge result: a .done still empty or unreadable is not a decision: it waits', () => {
  for (const done of ['', '\n', 'lixo']) {
    const x = judged({ out: 'a meio', done });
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
  assert.match(late.inbox('kevin')[0], /o juiz não terminou no prazo/);
  assert.equal(judged({ done: 'lixo', j: judging('running', 21) }).get('judging.json')['#5'].state, 'failed'); // .done ilegível também vence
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

// ── As ações ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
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
  ok(r, /1 ação\(ões\), 1 feita\(s\)\n/);
  assert.deepEqual(x.inbox('bob'), ['texto 1', 'texto 2']);
  assert.equal(end.result, '2 na caixa de bob');
  assert.ok(existsSync(join(x.st, 'outbox', 'mel', '3.json')));
});
test('exec hold (R5): delivers nothing', () => {
  const { x, end, left } = withMsgs({ type: 'hold', to: 'bob', ids: ['1'], why: 'PAUSE' }, ['1'], {});
  assert.deepEqual(left, ['1']);
  assert.deepEqual(x.inbox('bob'), []);
  assert.equal(end.result, '1 esperando bob (PAUSE)');
});
test('exec turn with messages: they go in the prompt and leave the outbox only if the turn opened', () => {
  const a = { type: 'turn', to: 'bob', how: 'wake', ids: ['1'] };
  const y = withMsgs(a, ['1'], { 'fsd-session': 'echo aberto' });
  assert.deepEqual(y.left, []);
  assert.equal(y.end.result, 'aberto');
  assert.match(y.x.calls().join('\n'), /fsd-session\|\|turn bob [\s\S]*texto 1/);
  const n = withMsgs(a, ['1'], { 'fsd-session': 'echo "preflight recusou" >&2; exit 1' });
  ok(n.r, /1 falharam/);
  assert.deepEqual(n.left, ['1']);
  assert.equal(n.end.phase, 'failed');
  assert.equal(n.end.error, 'preflight recusou');
});
const task = {
  type: 'turn',
  to: 'stuart',
  how: 'wake',
  task: { key: 'entrega-codigo:#5', kind: 'entrega-codigo', n: 5 },
  ids: [],
};
test('exec turn with a task: the card is saved before the call; a refused turn restores the card of before and the task goes back', () => {
  const y = act(task, { cmds: { 'fsd-session': 'echo aberto' }, issues: { 5: issue(5) } });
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
  ok(x.run(['round'], x.fixture()), /1 falharam/);
  assert.deepEqual(T(x), before);
  assert.equal(x.get('tasks.json').stuart, undefined);
  x.put('tasks.json', { stuart: { key: 'k', kind: 'correcao', n: 4, at: T0 } });
  ok(x.run(['round'], x.fixture({ sessions: { stuart: { state: 'working' } } })));
  assert.equal(x.get('tasks.json').stuart.n, 4); // devolve a anterior
  const none = act(task, { cmds: { 'fsd-session': 'echo aberto' }, issues: { 5: issue(5, { body: 'sem critério' }) } });
  ok(none.r);
  assert.equal(none.end.phase, 'done');
});

test('exec endofday: marks, asks and counts; a refused turn takes the mark back', () => {
  const a = { type: 'endofday', to: 'mel', id: 'a1' };
  const y = act(a, { cmds: { 'fsd-session': 'exit 0' } });
  assert.equal(y.end.result, 'fim do dia pedido');
  assert.match(y.x.calls()[0], /turn mel \[fsd-fim-do-dia\]/);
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

// Repositório com o worktree do papel (a Mel, por padrão): sujo (mudança sem commit) e/ou com commit sem push. Devolve o caminho.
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
    cmds: { 'fsd-session': 'echo feito', ...(o.cmds || {}) },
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
  assert.equal(end.result, 'aposentado');
  assert.deepEqual(x.calls(), ['fsd-session||retire mel']);
  assert.deepEqual(x.get('eod.json'), { bob: { asks: 1 } });
  assert.deepEqual(Object.keys(x.get('tasks.json')), ['bob']);
  assert.equal(existsSync(join(x.st, 'session-state', 'mel.eod')), false);
  const f = retire({}, { cmds: { 'fsd-session': 'echo "não deu"; exit 1' } });
  assert.equal(f.end.error, 'não deu');
  assert.deepEqual(Object.keys(f.x.get('eod.json')), ['mel', 'bob']);
  assert.ok(f.x.get('tasks.json').mel);
});
test('exec retire: work only on the disk → not retired, asked again (up to 3), then Kevin once', () => {
  for (const [s, re] of [
    [{ dirty: 1 }, /fix\/1-a \(1 mudança\(s\) sem commit\)/],
    [{ ahead: 1 }, /fix\/1-a \(1 commit\(s\) sem push\)/],
    [{ dirty: 1, ahead: 1 }, /1 mudança\(s\) sem commit, 1 commit\(s\) sem push/],
    [{ off: 1 }, /sem acesso para conferir/],
  ]) {
    const { x, end } = retire(s);
    assert.match(end.result, /^não aposentado: /);
    assert.match(end.result, re);
    assert.match(x.calls().join('\n'), /turn mel \[fsd-fim-do-dia\]/);
    assert.match(x.calls().join('\n'), /Ainda só no disco: /);
    assert.equal(x.get('eod.json').mel.asks, 2);
    assert.ok(x.get('tasks.json').mel);
  }
  const no = retire({ dirty: 1 }, { more: (x) => x.put('eod.json', {}) });
  assert.equal(no.x.get('eod.json').mel.asks, 1);
  const bad = retire({ dirty: 1 }, { cmds: { 'fsd-session': 'echo ocupada; exit 1' } });
  assert.match(bad.end.result, /^não aposentado: .* \(pedido falhou\)$/);
  assert.doesNotMatch(retire({ dirty: 1 }).end.result, /pedido falhou/);
  const dead = retire({ dirty: 1 }, { cmds: { 'fsd-session': 'kill -9 $$' } });
  assert.match(dead.end.result, /\(pedido falhou\)$/);
  const up = retire({ dirty: 1 }, { more: (x) => x.put('eod.json', { mel: { asks: 3 } }) });
  assert.deepEqual(up.x.calls(), []);
  assert.equal(up.x.get('eod.json').mel.gaveUp, true);
  assert.match(up.x.inbox('kevin')[0], /mel não consegue fechar o dia: fix\/1-a/);
  const again = retire({ dirty: 1 }, { more: (x) => x.put('eod.json', { mel: { asks: 3, gaveUp: true } }) });
  assert.deepEqual(again.x.inbox('kevin'), []);
});
const sudo = (x, body) => {
  exe(join(x.w, 'sudo'), `printf 'sudo|%s|%s\\n' "$FSD_AGENT" "$*" >> ${join(x.w, 'calls')}\n${body}`);
};
test('exec retire in the container (R11): the role itself says what is unsaved; an unreadable answer never retires', () => {
  const via = (unsaved) => {
    const x = world({ decide: [RET], cmds: { 'fsd-session': 'echo feito' } });
    sudo(x, `case "$*" in *unsaved*) ${unsaved};; *) echo "[]";; esac`);
    x.put('eod.json', { mel: { asks: 1 } });
    x.run(['round'], { ...x.fixture(), FSD_SESSION_VIA: 'sudo', PATH: `${x.w}:${process.env.PATH}` });
    return x;
  };
  assert.equal(via('echo "[]"').journal().at(-1).result, 'aposentado');
  for (const b of ['echo lixo', 'exit 1']) {
    assert.match(via(b).journal().at(-1).result, /não aposentado: \? \(sem acesso para conferir\)/);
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
    ok(r, /1 falharam/);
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
  assert.equal(x.journal().at(-1).result, 'juiz chamado');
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
    { type: 'nada', to: 'mel' },
    { type: 'hold', to: 'bob', ids: [], why: 'y' },
  ]);
  ok(r, /2 ação\(ões\), 1 feita\(s\), 1 falharam/);
  assert.deepEqual(
    x.journal().map((e) => e.phase),
    ['intent', 'failed', 'intent', 'done'],
  );
  assert.match(x.journal()[1].error, /ação desconhecida: nada/);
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
  const x = world({ decide: 'dump', cmds: { 'fsd-admit': 'echo "admitido #1"; echo "mais" >&2' } });
  ok(x.run(['round'], { FSD_DRY: '1' }));
  assert.deepEqual(x.calls(), []);
  ok(x.run(['round']), /fsd-admit: admitido #1 \| mais/);
  ok(x.run(['round'], { FSD_NOW: String(T0 + 4 * MIN) }));
  assert.equal(x.calls().length, 1);
  ok(x.run(['round'], { FSD_NOW: String(T0 + 6 * MIN) }));
  assert.equal(x.calls().length, 2);
  assert.equal(readFileSync(join(x.D, 'admit.at'), 'utf8'), String(T0 + 6 * MIN));
  x.put('admit.at', 'lixo');
  ok(x.run(['round']));
  assert.equal(x.calls().length, 3);
  for (const body of ['echo "nada a fazer"', 'exit 0']) {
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
  const e = world({ decide: 'dump', cmds: { 'fsd-admit': 'echo oi' } });
  mkdirSync(join(e.D, 'admit.at'));
  ok(e.run(['round']), /fsd-admit: oi/); // sem poder gravar a hora, a rodada segue
  const g = world({ decide: 'dump' });
  rmSync(join(g.bin, 'fsd-admit'));
  ok(g.run(['round'])); // comando ausente: a rodada segue
});
test('pin: from FSD_PIN_SHA or from the HEAD of the repo; a bad sha is refused; status shows the pin, tasks and judge', () => {
  const x = world();
  ok(x.run(['status']));
  assert.equal(JSON.parse(x.run(['status']).stdout).pin, null);
  ok(
    x.run(['pin'], { FSD_PIN_SHA: 'abcdef1234' }),
    /cópia fixada abcdef1 em .*abcdef1234.*\nrode: .*fsd-dispatch loop/,
  );
  git(x.repo, 'init', '-q');
  git(x.repo, 'commit', '-q', '--allow-empty', '-m', 'a');
  ok(x.run(['pin']), /cópia fixada [0-9a-f]{7}/);
  const y = world();
  const r = y.run(['pin']);
  assert.notEqual(r.status, 0);
  assert.match(r.stdout, /sha inválido/);
  git(y.w, 'init', '-q');
  git(y.w, 'commit', '-q', '--allow-empty', '-m', 'a');
  ok(y.run(['pin'], { FSD_REPO: '' }), /cópia fixada [0-9a-f]{7}/); // sem FSD_REPO, o clone em que o team/ mora
  x.put('tasks.json', { mel: { n: 1 } });
  x.put('judged.json', ['#1']);
  x.put('judging.json', { '#2': 1 });
  const s = JSON.parse(ok(x.run(['status'])).stdout);
  assert.match(s.pin.sha, /^[0-9a-f]{40}$/);
  assert.deepEqual([s.tasks, s.judged, s.judging], [{ mel: { n: 1 } }, ['#1'], { '#2': 1 }]);
});
test('no command or an unknown one: usage, exit 2', () => {
  const x = world();
  for (const a of [[], ['nada']]) {
    const r = x.run(a);
    assert.equal(r.status, 2);
    assert.match(r.stdout, /uso: fsd-dispatch/);
  }
});
const LIVE = { FSD_DISPATCH_LIVE: '1', FSD_DISPATCH_ROUNDS: '1' };
test('loop: only from the pinned copy; the message says which one is in use', () => {
  const x = world({ decide: 'dump' });
  const a = x.run(['loop']);
  assert.equal(a.status, 1);
  assert.match(a.stdout, /em uso: nenhuma/);
  ok(x.run(['pin'], { FSD_PIN_SHA: 'abcdef1' }));
  const b = x.run(['loop']);
  assert.equal(b.status, 1);
  assert.match(b.stdout, /em uso: .*abcdef1/);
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
    assert.match(r.stdout, new RegExp(`já rodando \\(pid ${p.pid}\\)`));
    assert.ok(existsSync(f));
  } finally {
    p.kill('SIGKILL');
  }
  const z = world({ decide: 'dump' });
  mkdirSync(join(z.D, 'dispatch.pid'));
  const q = z.run(['loop'], LIVE);
  assert.equal(q.status, 0);
  assert.match(q.stdout, /não consegui o pid file/);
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
  const a = b('echo "religou mel"; echo mais');
  assert.match(a.r.stdout, /^religou mel\n/);
  assert.doesNotMatch(a.r.stdout, /mais/);
  assert.match(a.x.calls()[0], /fsd-session\|\|boot/);
  assert.match(b('echo erro >&2').r.stdout, /^erro\n/);
  assert.match(b('exit 0').r.stdout, /fsd-session boot: sem saída/);
  assert.deepEqual(b('exit 0', { FSD_DRY: '1' }).x.calls(), []);
  const f = world({ decide: 'dump', cmds: { 'fsd-session': 'exit 0' } });
  ok(f.run(['loop'], { ...LIVE, ...f.fixture() }));
  assert.deepEqual(f.calls(), []);
  const g = world({ decide: 'dump', cmds: { 'fsd-admit': 'exit 0' } });
  rmSync(join(g.bin, 'fsd-session'));
  ok(g.run(['loop'], LIVE), /fsd-session boot: sem saída/);
});
test('loop: what the loop before left without an end is said and marked abandoned', () => {
  const x = world({ decide: 'dump', cmds: { 'fsd-session': 'exit 0', 'fsd-admit': 'exit 0' } });
  x.put('journal.jsonl', '{"t":1,"id":"a","phase":"intent","action":{"type":"merge","n":1}}\n');
  ok(x.run(['loop'], LIVE), /1 ação\(ões\) do laço anterior ficaram sem fim/);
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
  assert.equal(r.status, 124); // ainda esperando a 2ª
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
      ['exit 9', /^sem saída \(exit 9\)$/],
      ['kill -9 $$', /^sem saída \(SIGKILL\)$/],
      [null, /^sem saída \(ENOENT\)$/],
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
      ok(r, /1 falharam/);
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
  ok(x.run(['round'], x.fixture()), /256 ação\(ões\), 2 feita\(s\), 254 falharam/);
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
    ['correcao', 'entrega-codigo'],
    ['revisao', 'revisao'],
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
    const { end } = act({ type: 'turn', to: 'bob', how: 'wake' }, { fx, cmds: { 'fsd-session': 'echo aberto' } });
    assert.equal(end.result, 'aberto');
  }
  const { end } = act(
    { type: 'turn', to: 'bob', how: 'wake' },
    { fx: { messages: [{ id: '1', to: 'bob', file: '/nao' }] }, cmds: { 'fsd-session': 'echo aberto' } },
  );
  assert.equal(end.result, 'aberto');
});
test('exec retire: without FSD_REPO, the clone the team/ lives in', () => {
  const x = world({ decide: [RET], cmds: { 'fsd-session': 'echo feito' } });
  git(x.w, 'init', '-q');
  x.run(['round'], { ...x.fixture(), FSD_REPO: '' });
  assert.equal(x.journal().at(-1).result, 'aposentado');
});
test('loop: a round that throws anything (Error, text, nothing) is said in one line and the next one runs', () => {
  for (const [what, re] of [
    ["new Error('um\\ndois')", /rodada falhou: um\n/],
    ["'texto'", /rodada falhou: texto\n/],
    ['undefined', /rodada falhou: undefined\n/],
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
    assert.equal(r.stdout.match(/rodada falhou/g).length, 2);
    assert.doesNotMatch(r.stdout, /dois/);
  }
});

// ── Migração nativa, etapa 1: vigiar ──────────────────────────────────────────────────────────────────────────────────────────────
const alerts = (x) => x.calls().filter((c) => c.startsWith('fsd-alert|'));
const notice = (x, n) => {
  const d = join(x.D, 'notices');
  mkdirSync(d, { recursive: true });
  writeFileSync(
    join(d, `${n.id || 1}.json`),
    typeof n.raw === 'string'
      ? n.raw
      : JSON.stringify({ from: 'supervisor', to: 'kevin', text: 'oi', urgent: false, ...n }),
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
  ok(x.run(['round']), /1 ação\(ões\), 1 feita/);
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
  notice(x, { id: 1, raw: '{meio' });
  notice(x, { id: 2, to: 'ninguem' });
  notice(x, { id: 3, text: '  ' });
  notice(x, { id: 4, raw: 'null' });
  notice(x, { id: 5 });
  const r = ok(x.run(['round']));
  assert.equal(r.stdout.match(/aviso recusado/g).length, 4);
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
  ok(x.run(['round']), /1 mensagem\(ns\) parada\(s\) na caixa de mel/);
  assert.match(x.stub().sessions.find((y) => y.agent === 'mel').prompts[0], /bob: viu\?/);
  const w = mk();
  working(w, 'mel', ISO(T0));
  ok(w.run(['round']));
  assert.ok(existsSync(join(w.st, 'inbox', 'mel'))); // trabalhando: o hook dela entrega
});
test('stuck turn: the session is stopped, the task goes back, Kevin is told; alive ones are left alone', () => {
  const task = { stuart: { key: 'entrega-codigo:#5', kind: 'entrega-codigo', n: 5, at: T0 - 60 * MIN } };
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
    /stuart travou \(sem sinal, 31 min sem sinal\) em entrega-codigo #5.*a tarefa volta/,
  );
  assert.deepEqual(alerts(x), []);
  assert.deepEqual(
    { ...x.get('stuck.json')['entrega-codigo:#5'], last: 0 },
    { n: 1, last: 0, role: 'stuart', card: 5, column: 'dev', head: null, held: false },
  );
  x = mk(ISO(T0 - 30 * MIN));
  run(x);
  assert.equal(live(x), true);
  assert.ok(x.get('tasks.json').stuart);
  x = mk(ISO(T0 - 31 * MIN));
  writeFileSync(join(x.st, 'PAUSE'), '');
  run(x);
  assert.equal(live(x), false); // sob PAUSE também
  x = mk(ISO(T0 - 31 * MIN));
  ok(x.run(['round', '--dry']), /"type":"unstick"/);
  assert.equal(live(x), true);
  for (const bad of ['raw:{meio', 'raw:{"state":"working"}', 'raw:{"state":"working","at":"nunca"}']) {
    x = mk(bad);
    run(x);
    assert.equal(live(x), true, bad);
  } // sem hora: conta da primeira vez
  x = mk('raw:{"state":"working","at":"nunca"}');
  run(x);
  run(x, { FSD_NOW: String(T0 + 31 * MIN) });
  assert.equal(live(x), false);
  x = mk(ISO(T0 + 600 * MIN));
  run(x);
  assert.equal(live(x), true);
  run(x, { FSD_NOW: String(T0 + 31 * MIN) });
  assert.equal(live(x), false); // hora no futuro não protege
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
  const dead = mk([{ tool: 'Agent', started: T0 - 31 * MIN, timeoutMs: 0 }, 'lixo', 'null']);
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
    'entrega-codigo:#5': { n: 2, last: T0, role: 'stuart', card: 5, column: 'dev', head: null, held: false },
  });
  x.put('tasks.json', { stuart: { key: 'entrega-codigo:#5', kind: 'entrega-codigo', n: 5, at: T0 } });
  working(x, 'stuart', ISO(T0 - 40 * MIN));
  ok(x.run(['round']));
  assert.equal(alerts(x).length, 1);
  assert.match(alerts(x)[0], /stuart turno travado .*3 vezes: a tarefa fica retida/);
  assert.match(x.inbox('kevin')[0], /retida depois de 3 vezes/);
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
  ok(u.r, /1 falharam/);
  assert.match(u.end.error, /mel travado sem id/);
  const f = act(
    { type: 'unstick', to: 'mel', id: 'naotem', why: 'w', quietMin: 9 },
    { before: (x) => x.put('tasks.json', { mel: { key: 'k', kind: 'revisao', n: 1, at: T0 } }) },
  );
  ok(f.r, /1 falharam/);
  assert.ok(f.x.get('tasks.json').mel);
  const k = act(
    { type: 'unstick', to: 'kevin', id: 'kk', why: 'w', quietMin: 9 },
    { before: (x) => x.live([{ id: 'kk', name: 'kevin', sessionId: 's' }]) },
  );
  ok(k.r, /1 feita/);
  assert.deepEqual(k.x.inbox('kevin'), []); // o Kevin não avisa a si mesmo
});
test('a turn that always fails: Kevin at the 3rd, the author at the 10th, with waits between them; the others work meanwhile', () => {
  const x = world({
    board: { 5: COL.devReady, 6: COL.archReady },
    issues: { 5: issue(5), 6: issue(6, { labels: [{ name: 'size:M' }] }) },
    cmds: {
      'fsd-session': 'case "$*" in "turn stuart"*) echo "preflight recusou"; exit 3;; esac; echo "com turno novo"',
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
  assert.equal(turns(), 2); // 2ª falha: espera 1 min
  assert.equal(
    x.calls().some((c) => /turn mel/.test(c)),
    true,
  ); // a Mel ganhou a vez enquanto o Stuart espera
  round(60000);
  assert.equal(turns(), 3);
  assert.match(
    x
      .calls()
      .filter((c) => /turn kevin/.test(c))
      .join() + x.inbox('kevin').join(),
    /turn stuart entrega-codigo:#5 falhou 3 vezes seguidas: preflight recusou/,
  );
  const due = () => Object.values(x.get('failures.json')).find((e) => e.role === 'stuart').retryAt;
  for (let i = 0; i < 20 && turns() < 10; i++) {
    round(Math.max(1, due() - t));
  }
  assert.equal(turns(), 10);
  assert.equal(alerts(x).length, 1);
  assert.match(alerts(x)[0], /stuart falha repetida .*falhou 10 vezes/);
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
  assert.match(alerts(x)[0], /kevin falha repetida/);
});
test('a merge the gate refuses goes to Kevin at the 3rd time and never to the author; a success forgets it', () => {
  const x = world({
    decide: [{ type: 'merge', n: 80 }],
    cmds: { 'fsd-merge': 'echo "#80 não pode entrar: 1/2"; exit 1' },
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
    cmds: { 'fsd-board': 'test -e "$FSD_STATE/ok" && { echo "[]"; exit 0; }; echo fora >&2; exit 4' },
    agents: (c) => {
      c.dispatch.loopSeconds = 0.001;
    },
  });
  const loop = (n) => ok(x.run(['loop'], { FSD_DISPATCH_LIVE: '1', FSD_DISPATCH_ROUNDS: String(n) }));
  loop(9);
  assert.deepEqual(alerts(x), []);
  loop(12);
  assert.equal(alerts(x).length, 1);
  assert.match(alerts(x)[0], /supervisor rodada falhando 10 rodadas seguidas: .*fora/);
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
    assert.match(alerts(x)[0], /limite de uso 95% da janela de 5h.*fsd-resume/);
    at(x, T0 + 60 * MIN);
    at(x, T0 + 300 * MIN);
    assert.equal(P(x) && M(x), true, 'a janela virar não retoma o time');
    assert.equal(x.state().paused, true);
    assert.equal(resume(x, T0 + 301 * MIN).status, 0);
    at(x, T0 + 302 * MIN);
    assert.equal(P(x) || M(x), false);
    assert.equal(x.state().paused, false);
    use(x, 96, ISO(T0 + 400 * MIN), T0 + 310 * MIN);
    at(x, T0 + 310 * MIN);
    assert.equal(alerts(x).length, 2); // janela nova, alerta novo
  }
  const m = world({ decide: 'dump' });
  writeFileSync(join(m.st, 'PAUSE'), 'autor');
  use(m, 95, ISO(T0 + 60 * MIN));
  at(m, T0);
  at(m, T0 + 61 * MIN);
  assert.equal(P(m), true);
  assert.equal(readFileSync(join(m.st, 'PAUSE'), 'utf8'), 'autor');
  const n = world({ decide: 'dump' });
  use(n, 95, null);
  at(n, T0);
  assert.equal(P(n), true);
  at(n, T0 + 301 * MIN);
  assert.equal(P(n), true); // sem hora de volta: continua até o autor
});
test('team stalled: told once after stallMin, not again for the same board, again when the board changes; never under PAUSE', () => {
  const x = world({ decide: 'dump', board: { 5: COL.dev }, issues: { 5: issue(5) } });
  const at = (m) => ok(x.run(['round'], { FSD_NOW: String(T0 + m * MIN) }));
  at(0);
  at(19);
  assert.deepEqual(x.inbox('kevin'), []);
  at(20);
  assert.equal(x.inbox('kevin').length, 1);
  assert.match(x.inbox('kevin')[0], /time parado há 20 min com 1 card\(s\) aberto\(s\): #5 em Developing \(stuart\)/);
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
  assert.deepEqual(x.inbox('kevin'), ['parado: #5 em Developing há 241 min, dono: stuart']);
  const p = world({ decide: 'dump' });
  writeFileSync(join(p.st, 'PAUSE'), '');
  const old = new Date(T0 - 121 * MIN);
  utimesSync(join(p.st, 'PAUSE'), old, old);
  ok(p.run(['round']));
  ok(p.run(['round']));
  assert.equal(alerts(p).length, 1);
  assert.match(alerts(p)[0], /supervisor PAUSE PAUSE ligado há 121 min/);
  rmSync(join(p.st, 'PAUSE'));
  ok(p.run(['round']));
  writeFileSync(join(p.st, 'PAUSE'), '');
  utimesSync(join(p.st, 'PAUSE'), old, old);
  ok(p.run(['round']));
  assert.equal(alerts(p).length, 2);
});
test('corrupt state files of the watch do not stop the round', () => {
  for (const f of ['failures.json', 'stuck.json', 'vigil.json', 'alerts.json', 'tasks.json', 'card-stalls.json']) {
    for (const v of ['{meio', 'null', '[]', '"x"', '7']) {
      const x = world({ decide: 'dump', board: { 5: COL.dev }, issues: { 5: issue(5) } });
      if (f === 'card-stalls.json') {
        writeFileSync(join(x.st, f), v);
      } else {
        x.put(f, v);
      }
      ok(x.run(['round']), /0 ação/);
    }
  }
});

// ── Migração nativa, etapa 2: mover sozinho ───────────────────────────────────────────────────────────────────────────────────────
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
    ok(x.run(['round']), /PR #20 em conflito com a develop, volta a stuart/);
    assert.equal(col(x, 2), COL.changes);
    assert.deepEqual(turns(x), ['stuart']);
    assert.match(
      x.stub().sessions[0].prompts[0],
      /correcao · #2[\s\S]*PR #20 está em conflito com a develop: fsd-dev sync/,
    );
    assert.equal(x.get('tasks.json').stuart.key, 'correcao:#2@h1!conflito');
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
  assert.equal(card(h, 2).blocked, true); // conflito em PR de gente: espera a pessoa
  const f = world({
    decide: 'dump',
    board: { 2: COL.review },
    issues: { 2: issue(2) },
    prs: { 20: PR(20, 'stuart', { body: 'Closes #2', mergeable: 'CONFLICTING' }) },
    cmds: {
      'fsd-board': `case "$1" in list) echo '[{"column":"${COL.review}","number":2,"type":"Issue"}]';; *) echo "fora do ar" >&2; exit 4;; esac`,
    },
  });
  ok(f.run(['round']), /#2: quadro não atualizado/);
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
  assert.deepEqual(kinds(mk('mel')), { bob: 'qa', kevin: 'revisao' });
  assert.deepEqual(kinds(mk('bob')), { mel: 'revisao', kevin: 'revisao' });
  assert.deepEqual(kinds(mk('kevin')), { mel: 'revisao', bob: 'qa' });
  assert.deepEqual(kinds(mk('stuart')), { mel: 'revisao', bob: 'qa' });
  assert.deepEqual(kinds(mk('mel', { reviews: [RV('bob')] })), { kevin: 'revisao' });
  assert.deepEqual(kinds(mk('mel', { reviews: [RV('bob', 'CHANGES_REQUESTED')] }, COL.changes)), { mel: 'correcao' });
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
  const x = world({ prs: { 20: PR(20, 'fred', { body: 'sem issue' }) } });
  ok(x.run(['round']));
  const s = x.stub().sessions[0];
  assert.equal(s.agent, 'mel');
  assert.match(s.prompts[0], /revisao · #20 \(PR sem issue\) pr 20 · head h1[\s\S]*Aceite \(1 itens[\s\S]*--aceite 1/);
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
    task: { key: 'k', kind: 'revisao', n: 99, pr: 99 },
    ids: [],
  });
  ok(gone.r, /1 falharam/);
  assert.match(gone.end.error, /PR #99 não encontrado/);
  const rec = world({ decide: 'dump', prs: { 20: PR(20, 'fred') } });
  ok(rec.run(['round']));
  assert.equal(existsSync(join(rec.st, 'colunas.jsonl')), false); // PR não é card: não conta como coluna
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
    ['#7 pede decisão (label', '#9 pede decisão (label', 'desbloqueado: #5 (#6 f'],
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
    gh: 'case "$*" in "issue list --label blocked"*) echo fora >&2; exit 1;; esac',
    issues: { 5: issue(5, { labels: L('blocked') }) },
  });
  ok(e.run(['round']), /gatilhos não conferidos: .*fora/);
  assert.ok(e.state());
  const half = world({
    decide: 'dump',
    gh: 'case "$*" in "issue view 7"*) test -e "$FSD_STATE/ok" || { echo fora >&2; exit 1; };; esac',
    issues: { 7: issue(7, { labels: L('decision') }) },
  });
  ok(half.run(['round']), /gatilhos não conferidos/);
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
        what: 'revisão',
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
    '#20 commit novo h1. Sua espera por mel ("revisão") acabou.',
  ]);
  assert.deepEqual(wait(C('merged'), PR(20, 'mel', { state: 'MERGED' })).got, [
    '#20 mesclado. Sua espera por mel ("revisão") acabou.',
  ]);
  const imp = wait(C('approved'), PR(20, 'mel', { state: 'CLOSED' }));
  assert.equal(imp.on, false);
  assert.match(imp.got[0], /já está fechado: approved não acontece mais.*não vale mais/);
  assert.deepEqual(
    [wait(C('approved'), PR(20, 'mel')).on, wait(C('merged'), PR(20, 'mel'), { dry: true }).on],
    [true, true],
  );
  const miss = wait(C('merged'), null);
  assert.equal(miss.on, true);
  assert.match(miss.r.stdout, /espera de stuart em #20 não conferida: PR #20 não encontrado/);
  // sem condição: o PR ou issue que já fechou solta a espera (#162)
  const other = { 1: issue(1) };
  assert.match(
    wait(null, PR(20, 'mel', { state: 'MERGED' }), { issues: other }).got[0],
    /#20 já está fechado.*não vale mais/,
  );
  assert.equal(wait(null, PR(20, 'mel'), { issues: other }).on, true);
  assert.equal(wait(null, null, { issues: { ...other, 20: issue(20) } }).on, true);
  assert.equal(wait(null, null, { issues: { ...other, 20: issue(20, { state: 'CLOSED' }) } }).on, false);
  assert.equal(wait(null, null).on, true); // lista vazia não diz quem fechou
});

// ── Migração nativa, etapa 3: avisos, espera e conversa nova ──────────────────────────────────────────────────────────────────────
test('a quiet message opens no turn and goes with the next one; with a loud one it goes along', () => {
  const x = world();
  notice(x, { id: 1, text: 'calma', quiet: true });
  const r = ok(x.run(['round']));
  assert.deepEqual(turns(x), []);
  assert.equal(x.journal().at(-1).result, '1 esperando kevin (sem pressa: vai no próximo turno)');
  assert.match(r.stdout, /1 feita/);
  notice(x, { id: 2, text: 'acorde' });
  ok(x.run(['round']));
  assert.match(x.stub().sessions[0].prompts[0], /calma[\s\S]*acorde/);
  assert.deepEqual(readdirSync(join(x.D, 'notices')), []);
  const t = world({ board: { 5: COL.devReady }, issues: { 5: issue(5) } });
  notice(t, { to: 'stuart', text: 'calma', quiet: true });
  ok(t.run(['round']));
  assert.match(t.stub().sessions[0].prompts[0], /entrega-codigo · #5[\s\S]*calma/);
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
  assert.ok(there(x, 'mel')); // trabalhando: espera o fim do turno
  writeFileSync(join(x.st, 'session-state', 'mel.json'), JSON.stringify({ state: 'idle' }));
  ok(x.run(['round']));
  assert.equal(x.stub().sessions[0].alive, false);
  assert.equal(there(x, 'mel'), false);
  assert.equal(x.get('sessions.json').mel.sessionId, undefined);
  const o = world({ board: { 5: COL.devReady }, issues: { 5: issue(5) } });
  o.put('sessions.json', { stuart: { sessionId: 'velha' } });
  ask(o, 'stuart');
  ok(o.run(['round']));
  assert.match(o.stub().sessions[0].prompts[0], /Sessão nova/);
  assert.equal(there(o, 'stuart'), false);
});
// #342, de ponta a ponta com o código de verdade: acima do limite o papel só salva pelo fsd-handoff, e a conversa fecha sem nada no disco.
test('over the context limit (#342): the guard lets fsd-handoff through, fsd-handoff saves the branch without a PR and asks the restart, the round retires and the next task opens a new conversation', () => {
  for (const role of ['kevin', 'mel', 'stuart', 'bob']) {
    const x = world();
    x.base.FSD_ROLE_HOME_PREFIX = `${x.w}/roles-`;
    const p = wt(x, { ahead: 1, role }); // um commit sem push, nenhum PR
    working(x, role, ISO(T0));
    const above = Number(
      spawnSync(process.execPath, [join(x.bin, 'fsd-context.mjs'), role, 'restartAbove'], {
        encoding: 'utf8',
        env: x.base,
      }).stdout,
    );
    assert.ok(above > 0, role);
    // O transcript desta conversa (o mais novo do papel, e o da sessão guardada), acima do limite.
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
    // (a) o guard: fsd-handoff e a passagem passam, Read não.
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
    // (b) o fsd-handoff de verdade, sem flags: push do branch sem PR e o pedido de conversa nova.
    const h = spawnSync(join(x.bin, 'fsd-handoff'), [], { encoding: 'utf8', env, cwd: p });
    assert.equal(h.status, 0, `${role}: ${h.stdout}${h.stderr}`);
    const head = spawnSync('git', ['-C', p, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).stdout.trim();
    const remote = spawnSync('git', ['-C', join(x.w, 'o.git'), 'rev-parse', 'refs/heads/fix/1-a'], {
      encoding: 'utf8',
    });
    assert.equal(remote.stdout.trim(), head, `${role}: ${h.stdout}`);
    assert.ok(existsSync(join(x.st, 'session-state', `${role}.restart`)), `${role}: ${h.stdout}`);
    assert.deepEqual(json(join(x.st, 'gh.json')).prs, {}, role);
    // (c) o fim do turno: ocioso, nada só no disco → aposentado; a próxima tarefa abre uma sessão nova.
    writeFileSync(join(x.st, 'session-state', `${role}.json`), JSON.stringify({ state: 'idle' }));
    ok(x.run(['round']));
    assert.equal(x.journal().at(-1).result, 'aposentado', role);
    assert.equal(x.get('sessions.json')[role].sessionId, undefined, role);
    assert.equal(existsSync(join(x.st, 'session-state', `${role}.restart`)), false, role);
    notice(x, { to: role, text: 'próxima tarefa' });
    ok(x.run(['round']));
    const s = x.stub().sessions.at(-1);
    assert.equal(s.agent, role);
    assert.match(s.prompts[0], /Sessão nova[\s\S]*próxima tarefa/, role);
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
  assert.match(x.inbox('stuart')[0], /CI da regressão vermelho no PR #20 \(h1\)/);
  assert.deepEqual(x.inbox('mel'), []);
  rmSync(join(x.D, 'notices'), { recursive: true });
  const f = join(x.st, 'gh.json'),
    g = json(f);
  g.prs[20].headRefOid = 'h2';
  writeFileSync(f, JSON.stringify(g));
  ok(x.run(['round']));
  assert.equal(x.inbox('stuart').length, 1);
});

// ── Migração nativa, etapa 4: o que o catálogo do tmux ainda cobria ───────────────────────────────────────────────────────────────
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
  x.put('tasks.json', { stuart: { key: 'entrega-codigo:#5', kind: 'entrega-codigo', n: 5, at: T0 } });
  ok(x.run(['round']));
  assert.equal(x.stub().sessions[0].alive, false);
  assert.equal(x.get('sessions.json').stuart.sessionId, undefined);
  assert.equal(x.get('tasks.json').stuart, undefined);
  assert.match(x.inbox('kevin')[0], /stuart estourou o contexto/);
  rmSync(join(x.D, 'notices'), { recursive: true });
  ok(x.run(['round']));
  const s = x.stub().sessions.at(-1);
  assert.equal(s.agent, 'stuart');
  assert.equal(s.copyOf, undefined);
  assert.match(s.prompts[0], /Sessão nova[\s\S]*entrega-codigo · #5/);
});
test('nudge: an idle role with a task and no delivery gets it again after idleMin, up to maxNudges; a wait, a delivery or a stop hold it', () => {
  const mk = (more = () => {}) => {
    const x = world({ board: { 5: COL.dev }, issues: { 5: issue(5) } });
    working(x, 'stuart', ISO(T0));
    hookState(x, 'stuart', { state: 'idle', at: ISO(T0), session_id: 'id-stuart', error: 'overloaded' });
    x.put('tasks.json', { stuart: { key: 'entrega-codigo:#5', kind: 'entrega-codigo', n: 5, at: T0 } });
    more(x);
    return x;
  };
  const n = (x) => x.stub().sessions.filter((s) => s.agent === 'stuart').length,
    at = (x, m) => x.run(['round'], { FSD_NOW: String(T0 + m * MIN) });
  let x = mk();
  ok(at(x, 4));
  assert.equal(n(x), 0);
  ok(at(x, 5), /stuart parou sem entregar entrega-codigo #5 \(overloaded\): tarefa de novo \(1ª vez\)/);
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
  ok(at(x, 12), /2ª vez/);
  idle(13);
  ok(at(x, 20), /3ª vez/);
  assert.match(x.inbox('kevin').join(), /É a última; depois só em 120 min/);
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
    const d = join(y.st, 'entregas', 'entrega-codigo');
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
  // Sem o pedido de novo, a mudança pedida leva o card a Changes Requested (#188): a vez é do autor, não da Mel.
  assert.deepEqual(mk([]), ['stuart']);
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
  ok(b.run(['round']), /limpeza não subiu: ENOENT/);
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

// ── #188: o card com PR aberto vai à coluna que cardColumn calcula ──────────────────────────────────────────────────────────────────
const column188 = (cards, o = {}) =>
  world({
    decide: 'dump',
    board: Object.fromEntries(cards.map(([n, c]) => [n, c])),
    issues: Object.fromEntries(cards.map(([n]) => [n, issue(n)])),
    prs: Object.fromEntries(
      cards.map(([n, , pr = {}]) => [n * 10, PR(n * 10, 'stuart', { body: `Closes #${n}`, ...pr })]),
    ),
    ...o,
  });
const ghCalls = (x) => json(join(x.st, 'gh.json')).calls.length;
const roles = ['kevin', 'mel', 'stuart', 'bob'];
const allInbox = (x) => roles.flatMap((a) => x.inbox(a).map((t) => `${a}: ${t}`));

test('#188: a card moved by hand to a wrong column is in the computed column after one round; the owner gets one message', () => {
  const x = column188([[2, COL.backlog]]);
  const r = ok(x.run(['round']));
  assert.ok(r.stdout.includes(`#2: coluna ${COL.backlog} → ${COL.review} (PR #20)`), r.stdout);
  assert.equal(col(x, 2), COL.review);
  assert.equal(card(x, 2).column, 'review');
  const msgs = allInbox(x);
  assert.equal(msgs.length, 1, msgs.join('\n'));
  assert.match(msgs[0], /^mel: #2 foi de .* para In Review/);
  // A rodada seguinte não move nem avisa de novo.
  ok(x.run(['round']));
  assert.equal(col(x, 2), COL.review);
  assert.equal(allInbox(x).length, 1);
  assert.doesNotMatch(r.stderr, /Error/);
});

test('#188: a card already in its computed column is not moved and nobody is told', () => {
  const x = column188([[2, COL.review]]);
  const r = ok(x.run(['round']));
  assert.doesNotMatch(r.stdout, /coluna/);
  assert.equal(col(x, 2), COL.review);
  assert.deepEqual(allInbox(x), []);
});

test('#188: a card whose PR is draft or closed (cardColumn null) stays where it is', () => {
  for (const pr of [{ isDraft: true }, { state: 'CLOSED' }]) {
    const x = column188([[2, COL.backlog, pr]]);
    ok(x.run(['round']));
    assert.equal(col(x, 2), COL.backlog, JSON.stringify(pr));
    assert.deepEqual(allInbox(x), []);
  }
});

test('#188: FSD_DRY=1 prints the move and changes nothing', () => {
  const x = column188([[2, COL.backlog]]);
  const r = ok(x.run(['round'], { FSD_DRY: '1' }));
  assert.ok(r.stdout.includes(`#2: coluna ${COL.backlog} → ${COL.review} (PR #20)`), r.stdout);
  assert.equal(col(x, 2), COL.backlog);
  assert.deepEqual(allInbox(x), []);
});

test('#188: the rule makes no GitHub request per PR (3 wrong cards cost the same calls as 1 right card)', () => {
  const one = column188([[2, COL.review]]);
  ok(one.run(['round']));
  const three = column188([
    [2, COL.backlog],
    [3, COL.devReady],
    [4, COL.archReady],
  ]);
  ok(three.run(['round']));
  for (const n of [2, 3, 4]) {
    assert.equal(col(three, n), COL.review);
  }
  assert.equal(ghCalls(three), ghCalls(one));
});

test('#188: a card in Developing with changes asked is a correction in progress (pulled): it stays in Developing', () => {
  const x = column188([[2, COL.dev, { reviews: [RV('bob', 'CHANGES_REQUESTED')] }]]);
  ok(x.run(['round']));
  assert.equal(col(x, 2), COL.dev);
  assert.deepEqual(allInbox(x), []);
});
