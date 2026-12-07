import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, readdirSync, existsSync, mkdirSync, chmodSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const BIN = dirname(fileURLToPath(import.meta.url)),
  SETUP = join(BIN, '..', 'setup');
const json = (f, d) => {
  try {
    return JSON.parse(readFileSync(f, 'utf8'));
  } catch {
    return d;
  }
};
const { STAGE: COL } = await import('./fsd-stages.mjs');
// GitHub e quadro falsos, estado próprio; o comando é o de verdade, por processo.
function world({ issues = {}, prs = {}, board = {}, agent = 'stuart', gh } = {}) {
  const st = mkdtempSync(join(tmpdir(), 'cmd-'));
  writeFileSync(join(st, 'gh.json'), JSON.stringify({ issues, prs }));
  writeFileSync(join(st, 'board.json'), JSON.stringify(board));
  if (gh) {
    writeFileSync(join(st, 'gh'), `#!/bin/sh\n${gh}\nexec node ${join(SETUP, 'fake-gh')} "$@"\n`, { mode: 0o755 });
  }
  const base = {
    ...process.env,
    HOME: st,
    FSD_STATE: st,
    FSD_GH: gh ? join(st, 'gh') : join(SETUP, 'fake-gh'),
    FAKE_GH_STATE: join(st, 'gh.json'),
    FSD_BOARD_FAKE: join(st, 'board.json'),
    FSD_AGENT: agent,
    FSD_RUNNER: 'session',
    FSD_STATE_ROOT: '',
    FSD_SESSION_VIA: '',
    FSD_DRY: '',
    CLAUDE_CONFIG_DIR: '',
    FSD_REPO: st,
  };
  const run = (cmd, args, env = {}, input) =>
    spawnSync(join(BIN, cmd), args, { encoding: 'utf8', input, env: { ...base, ...env } });
  const outbox = (a) => {
    try {
      return readdirSync(join(st, 'outbox', a))
        .sort()
        .map((f) => json(join(st, 'outbox', a, f)));
    } catch {
      return [];
    }
  };
  const notices = () => {
    try {
      return readdirSync(join(st, 'dispatch', 'notices'))
        .sort()
        .map((f) => json(join(st, 'dispatch', 'notices', f)));
    } catch {
      return [];
    }
  };
  return {
    st,
    base,
    run,
    outbox,
    notices,
    lease: (a) => json(join(st, 'leases', `${a}.json`)),
    gh: () => json(join(st, 'gh.json')),
    col: (n) => json(join(st, 'board.json'))[n],
  };
}
const PR = (number, who, o = {}) => ({
  number,
  title: 't',
  body: '',
  state: 'OPEN',
  isDraft: false,
  baseRefName: 'develop',
  headRefName: 'b',
  headRefOid: 'h1',
  author: { login: who === 'fred' ? 'fred' : `app/fsd-${who}` },
  reviews: [],
  comments: [],
  files: [],
  diff: '',
  reviewRequests: [],
  statusCheckRollup: [],
  mergeable: 'MERGEABLE',
  mergeCommit: null,
  url: 'u',
  ...o,
});
const RV = (who, state = 'APPROVED', oid = 'h1') => ({
  id: who + state,
  author: { login: `fsd-${who}` },
  state,
  commit: { oid },
  body: 'x',
});
const issue = (number, o = {}) => ({
  number,
  title: `t${number}`,
  body: '## Acceptance\n- a',
  state: 'OPEN',
  labels: [],
  comments: [],
  ...o,
});

const T = await import('./fsd-team.mjs');
const a = (o, u = { input_tokens: 10, cache_read_input_tokens: 5, cache_creation_input_tokens: 2, output_tokens: 3 }) =>
  JSON.stringify({
    type: 'assistant',
    timestamp: '2026-11-25T10:00:00Z',
    ...o,
    message: { id: 'm1', usage: u, ...(o.message || {}) },
  });
const bash = (command) => ({ message: { content: [{ type: 'tool_use', name: 'Bash', input: { command } }] } });
test('parseTranscript: context, calls, start, branch, last act and last words; subagents and garbage do not count', () => {
  const t = T.parseTranscript(
    [
      a({ gitBranch: 'fix/1', ...bash('cd x && fsd-dev start 6') }),
      'lixo',
      'null',
      '{"type":"user"}',
      a({ isSidechain: true, ...bash('fsd-review start 9') }),
      a({
        timestamp: '2026-11-25T11:00:00Z',
        message: { id: 'm2', content: [{ type: 'text', text: 'pronto' }, null, { type: 'text', text: ' ' }] },
      }),
      JSON.stringify({ type: 'assistant', message: { content: 'x' } }),
    ].join('\n'),
  );
  assert.deepEqual(t, {
    ctx: 20,
    calls: 2,
    first: '2026-11-25T10:00:00Z',
    blown: false,
    task: 'desenvolve #6',
    branch: 'fix/1',
    text: 'pronto',
  });
  for (const e of ['', null, undefined, 'x']) {
    assert.equal(T.parseTranscript(e).ctx, 0);
  }
  const boom = a({ message: { model: '<synthetic>', content: [{ type: 'text', text: 'Prompt is too long' }] } });
  assert.equal(T.parseTranscript([a({}), boom].join('\n')).blown, true);
  assert.equal(T.parseTranscript([a({}), boom, a({})].join('\n')).blown, false);
  assert.equal(T.parseTranscript(a({ message: { model: '<synthetic>' } })).blown, false);
});
test('lastAct: the last team command of the line; nothing for the rest', () => {
  const C = {
    'fsd-dev start 6': 'desenvolve #6',
    'fsd-dev start - spec --docs': 'documento spec',
    'fsd-dev sync -C x': 'sincroniza a branch',
    'fsd-arq start 1': 'passagem #1',
    'fsd-arq publish 1 -': 'publicou passagem #1',
    'fsd-review start 2': 'revisa PR #2',
    'fsd-review post 2 approve f': 'revisou PR #2',
    'fsd-review read 2': 'lê revisão do PR #2',
    'fsd-qa prep 3': 'verifica PR #3',
    'fsd-qa finish': 'fechou verificação',
    'fsd-qa bug "a"': 'abriu bug',
    'fsd-pr open "t"': 'abriu/atualizou PR',
    'fsd-issue triage 4 --entrega f': 'triou #4',
    'fsd-issue decide 4 "x"': 'decidiu #4',
    'fsd-issue new "x"': 'criou issue',
    'fsd-espera mel "x" --ref #1': 'espera mel',
    'fsd-entrega e.json': 'entregou',
    'fsd-board move "Ready" 1 2': 'moveu #1 #2',
    'fsd-dev start 1; fsd-qa prep 2': 'verifica PR #2',
  };
  for (const [c, w] of Object.entries(C)) {
    assert.equal(T.lastAct(c), w, c);
  }
  for (const c of ['', null, 'ls', 'fsd-espera fim', 'xfsd-dev start 1']) {
    assert.equal(T.lastAct(c), null, String(c));
  }
});
test('box draws the widest cell of each column', () => {
  assert.equal(T.box(['A', 'BB'], [['x', 1]]), '┌───┬────┐\n│ A │ BB │\n├───┼────┤\n│ x │ 1  │\n└───┴────┘');
  assert.equal(T.cap('mel'), 'Mel');
});

// ── fsd-watch e fsd-stats, por processo ──
const NOW = Date.parse('2026-11-25T12:00:00Z');
function team({ live = [], files = {}, dispatch = {}, hooks = {} } = {}) {
  const x = world({ agent: '' });
  mkdirSync(join(x.st, 'dispatch'), { recursive: true });
  mkdirSync(join(x.st, 'session-state'));
  mkdirSync(join(x.st, 'stub'));
  writeFileSync(
    join(x.st, 'stub', 'state.json'),
    JSON.stringify({ sessions: live.map((s) => ({ alive: true, cwd: x.st, ...s })), calls: [] }),
  );
  for (const [f, v] of Object.entries(dispatch)) {
    writeFileSync(join(x.st, 'dispatch', f), typeof v === 'string' ? v : JSON.stringify(v));
  }
  for (const [r, v] of Object.entries(hooks)) {
    writeFileSync(join(x.st, 'session-state', `${r}.json`), JSON.stringify(v));
  }
  for (const [f, v] of Object.entries(files)) {
    mkdirSync(dirname(join(x.st, f)), { recursive: true });
    writeFileSync(join(x.st, f), v);
  }
  const env = {
    FSD_CLAUDE: join(SETUP, 'stub-claude'),
    STUB_CLAUDE_DIR: join(x.st, 'stub'),
    FSD_NOW: String(NOW),
    FSD_AGENT: '',
    FSD_SESSION_ALLOW_UNISOLATED: '1',
  };
  return { ...x, run: (c, a = [], e = {}) => x.run(c, a, { ...env, ...e }) };
}
const AGO = (m) => new Date(NOW - m * 60000).toISOString();
test('fsd-watch: the table with state, signal, context, task and what is wrong; the line of the supervisor', () => {
  const x = team({
    live: [
      { id: 'k1', name: 'kevin', sessionId: 'sk' },
      { id: 's1', name: 'stuart', sessionId: 'ss' },
    ],
    hooks: { kevin: { state: 'idle', at: AGO(90), ctx: 41000 }, stuart: { state: 'working', at: AGO(3) } },
    dispatch: {
      'sessions.json': { kevin: { sessionId: 'sk' }, stuart: { sessionId: 'ss' } },
      'tasks.json': { stuart: { key: 'k', kind: 'correcao', n: 5 } },
      'failures.json': { 'turn|mel|': { n: 4, role: 'mel', retryAt: NOW + 61000, last: NOW } },
      'stopped.json': { bob: { at: 1 } },
      'stuck.json': { 'correcao:#5': { n: 3, role: 'stuart', held: true }, z: { role: 'stuart', n: 'x' } },
    },
    files: { 'inbox/kevin': '{}\n{}\n', 'dispatch/notices/1.json': '{}', PAUSE: '', 'PAUSE.usage': '{}' },
  });
  const o = x.run('fsd-watch').stdout;
  assert.match(o, /│ Kevin  │ ocioso      │ 90 min       │ 41k      │ -           │ 2 na caixa/);
  assert.match(o, /│ Stuart │ trabalhando │ 3 min        │ -        │ correcao #5 │ travou 3x/);
  assert.match(o, /│ Mel    │ desligado   │ -            │ -        │ -           │ falhando: tenta de novo em 2 min/);
  assert.match(o, /│ Bob .*parado pelo autor/);
  assert.match(
    o,
    /supervisor: PARADO · PAUSE ligado \(uso da conta\) · 1 aviso\(s\) na fila · 1 falha\(s\) em aberto · retidas: correcao:#5/,
  );
});
test('fsd-watch: empty team, sessions that cannot be read, --fix with and without the supervisor, --loop, local config broken', () => {
  const x = team();
  assert.match(x.run('fsd-watch').stdout, /supervisor: PARADO\n$/);
  assert.match(
    x.run('fsd-watch', [], { FSD_CLAUDE: '/nada' }).stdout,
    /│ Kevin  │ não sei[\s\S]*sessões não lidas: não consegui ler as sessões/,
  );
  const f = x.run('fsd-watch', ['--fix'], { FSD_DRY: '1' });
  assert.match(f.stdout, /fsd-dispatch: 0 ação/);
  const l = x.run('fsd-watch', ['--loop', '0.01'], { FSD_WATCH_ROUNDS: '2' });
  assert.equal(l.stdout.match(/supervisor:/g).length, 2);
  const t = team({ files: { 'agents.local.json': '{' } });
  assert.match(
    t.run('fsd-watch', ['--loop'], { FSD_WATCH_ROUNDS: '1' }).stdout,
    /agents.local.json \(timing\) ignorado/,
  );
});
test('fsd-watch says the supervisor is on when its loop lives, and --fix leaves it alone', async () => {
  const { takePidFile } = await import('./fsd-pid.mjs');
  const x = team();
  takePidFile(join(x.st, 'dispatch', 'dispatch.pid'));
  const o = x.run('fsd-watch', ['--fix']).stdout;
  assert.match(o, new RegExp(`supervisor: no ar \\(pid ${process.pid}\\)`));
  assert.match(o, /o supervisor já cuida/);
});
test('fsd-stats: context from the transcript, else from the hook; blown, fresh, task and branch; audits; consumo and painel', () => {
  const tr = [a({ timestamp: AGO(2), gitBranch: 'fix/1', ...bash('fsd-pr open "x"') }, { input_tokens: 109000 })].join(
      '\n',
    ),
    boom = [
      a({ timestamp: AGO(60), gitBranch: 'develop' }),
      a({ message: { model: '<synthetic>', content: 'Prompt is too long' } }),
    ].join('\n');
  const x = team({
    live: [{ id: 's1', name: 'stuart', sessionId: 'ss' }],
    hooks: { bob: { state: 'idle', ctx: 21800 } },
    dispatch: {
      'sessions.json': { stuart: { sessionId: 'ss' }, mel: { sessionId: 'sm' }, bob: { sessionId: 'sb' } },
      'tasks.json': { stuart: { kind: 'entrega-codigo', n: 5 } },
    },
    files: {
      '.claude/projects/p/ss.jsonl': tr,
      '.claude/projects/p/sm.jsonl': boom,
      '.claude/projects/solto': '',
      'audit/1.json': JSON.stringify({ role: 'mel', byRule: { x: 2 } }),
      'audit/2.json': '{',
      'audit/3.json': JSON.stringify({ role: 'bob' }),
    },
  });
  const o = x.run('fsd-stats').stdout;
  assert.match(
    o,
    /│ Stuart │ ocioso    │ 109,0k         │ 50%\s+│ 1 .*\(acabou de abrir\) │ entrega-codigo #5 · abriu\/atualizou PR · fix\/1/,
  );
  assert.match(o, /│ Mel .*│ ESTOUROU/);
  assert.match(o, /│ Bob .*│ 21,8k .*│ 10% .*│ - /);
  assert.match(o, /│ Kevin .*sem conversa/);
  assert.match(o, /desvios \(fsd-audit\): bob 0 · mel x 2/);
  for (const s of ['consumo', 'painel']) {
    assert.equal(x.run('fsd-stats', [s]).status, 0, s);
  }
  assert.match(x.run('fsd-stats', [], { FSD_CLAUDE: '/nada' }).stdout, /sessões não lidas/);
});
