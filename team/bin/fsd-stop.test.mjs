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

const NOW = Date.parse('2026-11-25T12:00:00Z');
// Um papel ligado de verdade no stub; say = o que ele responde ao pedido (gravado na transcrição da cópia que o turno abre).
function team({ roles = ['mel'], state = 'idle', say, wait = 0.4, tasks = {}, more = () => {} } = {}) {
  const x = world({ agent: '' }),
    stub = join(x.st, 'stub');
  mkdirSync(join(x.st, 'dispatch'), { recursive: true });
  mkdirSync(join(x.st, 'session-state'));
  mkdirSync(stub);
  writeFileSync(
    join(stub, 'state.json'),
    JSON.stringify({
      sessions: roles.map((r) => ({
        id: `id${r}`,
        name: r,
        sessionId: `s-${r}`,
        alive: true,
        cwd: x.st,
        prompts: [],
        context: [],
      })),
      calls: [],
    }),
  );
  writeFileSync(
    join(x.st, 'dispatch', 'sessions.json'),
    JSON.stringify(Object.fromEntries(roles.map((r) => [r, { sessionId: `s-${r}`, active: true }]))),
  );
  writeFileSync(join(x.st, 'dispatch', 'tasks.json'), JSON.stringify(tasks));
  for (const r of roles) {
    writeFileSync(join(x.st, 'session-state', `${r}.json`), JSON.stringify({ state }));
  }
  // claude falso em volta do stub: depois do --bg grava a transcrição da conversa nova, com o pedido e a resposta.
  writeFileSync(
    join(x.st, 'claude'),
    `#!/usr/bin/env node
import { spawnSync } from 'node:child_process'; import { readFileSync, mkdirSync, appendFileSync } from 'node:fs';
const a = process.argv.slice(2), r = spawnSync('${join(SETUP, 'stub-claude')}', a, { encoding: 'utf8', input: '' }); process.stdout.write(r.stdout); process.stderr.write(r.stderr);
const say = ${JSON.stringify(say ?? null)}; if (a.includes('--bg') && r.status === 0 && say !== null) { const s = JSON.parse(readFileSync('${join(stub, 'state.json')}', 'utf8')).sessions.at(-1), d = process.env.HOME + '/.claude/projects/p'; mkdirSync(d, { recursive: true });
appendFileSync(d + '/' + s.sessionId + '.jsonl', [{ type: 'user', message: { content: 'HANDOFF-OK velho' } }, { type: 'assistant', message: { content: [{ type: 'text', text: 'HANDOFF-OK antigo' }] } }, { type: 'user', message: { content: s.prompts.at(-1) } }, { type: 'assistant', message: { content: [{ type: 'text', text: say }] } }].map((l) => JSON.stringify(l)).join('\\n') + '\\n'); }
process.exit(r.status);`,
    { mode: 0o755 },
  );
  writeFileSync(join(x.st, 'package.json'), '{"type":"module"}');
  more(x);
  const cfg = join(x.st, 'agents.local.json');
  writeFileSync(cfg, JSON.stringify({ timing: { stop: { pollSeconds: 0.05 } } }));
  const run = (...args) =>
    x.run('fsd-stop', args, {
      FSD_CLAUDE: join(x.st, 'claude'),
      STUB_CLAUDE_DIR: stub,
      STUB_WORKING: '1',
      FSD_SESSION_ALLOW_UNISOLATED: '1',
      FSD_SESSION_POLL_MS: '1',
      FSD_STOP_WAIT: String(wait),
      FSD_NOW: String(NOW),
    });
  return {
    ...x,
    run,
    alive: () =>
      json(join(stub, 'state.json'))
        .sessions.filter((s) => s.alive)
        .map((s) => s.name),
    stopped: () => Object.keys(json(join(x.st, 'dispatch', 'stopped.json'), {})),
    tasks: () => json(join(x.st, 'dispatch', 'tasks.json')),
    eod: (r) => existsSync(join(x.st, 'session-state', `${r}.eod`)),
    prompts: () => json(join(stub, 'state.json')).sessions.flatMap((s) => s.prompts),
  };
}
test('idle: the closing is asked in a turn, and the session ends only after HANDOFF-OK said after the request', () => {
  const x = team({
    say: 'Feito.\nHANDOFF-OK h-123',
    tasks: { mel: { key: 'k', n: 1 }, bob: { key: 'z', n: 2 } },
    wait: 20,
  });
  const r = x.run('mel');
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.equal(r.stdout, 'mel: handoff pedido\nmel: fechado (h-123)\n');
  assert.deepEqual(x.alive(), []);
  assert.deepEqual(x.stopped(), ['mel']);
  assert.deepEqual(Object.keys(x.tasks()), ['bob']);
  assert.equal(x.eod('mel'), false);
  assert.match(x.prompts().at(-1), /Encerramento pedido pelo autor[\s\S]*memory_handoff_begin/);
});
test('no confirmation: the session stays open without new work (exit 1); --force closes; --sem-handoff closes at once', () => {
  for (const say of ['não deu', 'HANDOFF-OK', undefined]) {
    const x = team({ say });
    const r = x.run('mel');
    assert.equal(r.status, 1, r.stdout);
    assert.match(r.stdout, /mel: sem HANDOFF-OK em 0.4s; a sessão fica aberta, sem trabalho novo/);
    assert.deepEqual(x.alive(), ['mel']);
    assert.deepEqual(x.stopped(), ['mel']);
  }
  const f = team({ say: 'nada' });
  const r = f.run('mel', '--force');
  assert.equal(r.status, 0);
  assert.match(r.stdout, /fechado SEM confirmação de handoff \(--force\)/);
  assert.deepEqual(f.alive(), []);
  const s = team();
  const q = s.run('mel', '--sem-handoff');
  assert.equal(q.stdout, 'mel: fechado sem handoff (pedido expresso)\n');
  assert.deepEqual(s.alive(), []);
  assert.deepEqual(s.prompts(), []);
});
test('working: asked at the next tool; it ends only after it is idle, with a turn of its own if it never saw the request', async () => {
  const x = team({
    state: 'working',
    say: 'HANDOFF-OK h9',
    wait: 30,
    more: (y) =>
      writeFileSync(
        join(y.st, 'later.sh'),
        `sleep 1; printf '{"state":"idle"}' > ${join(y.st, 'session-state', 'mel.json')}\n`,
      ),
  });
  const { spawn } = await import('node:child_process');
  spawn('sh', [join(x.st, 'later.sh')], { stdio: 'ignore', detached: true }).unref();
  const r = x.run('mel');
  assert.equal(
    r.stdout,
    'mel: trabalhando; encerramento pedido na próxima ferramenta\nmel: handoff pedido\nmel: fechado (h9)\n',
    r.stderr,
  );
  assert.equal(existsSync(join(x.st, 'inbox', 'mel')), false);
  const w = team({ state: 'working' });
  assert.equal(w.run('mel').status, 1);
  assert.deepEqual(w.alive(), ['mel']);
  assert.match(readFileSync(join(w.st, 'inbox', 'mel'), 'utf8'), /Encerramento pedido/);
});
test('--all, several names, off, --religar, unknown', () => {
  const x = team({ roles: ['mel', 'bob'], say: 'HANDOFF-OK a1', wait: 20 });
  const r = x.run('--all');
  assert.equal(r.status, 0, r.stdout);
  assert.match(r.stdout, /kevin: não estava no ar/);
  assert.match(r.stdout, /mel: fechado \(a1\)/);
  assert.match(r.stdout, /bob: fechado \(a1\)/);
  assert.equal(x.stopped().length, 4);
  assert.equal(
    x.run('--religar', 'mel,bob').stdout,
    'mel: religado; o supervisor dá a próxima tarefa\nbob: religado; o supervisor dá a próxima tarefa\n',
  );
  assert.equal(x.run('--religar', 'mel').stdout, 'mel: não estava parado\n');
  assert.deepEqual(x.stopped().sort(), ['kevin', 'stuart']);
  const u = x.run('mel,eve');
  assert.equal(u.status, 2);
  assert.match(u.stdout, /agente desconhecido: eve/);
});
test('a claude that fails: the request, the stop and a session that ends by itself are said', () => {
  const fail = (what) => (y) =>
    writeFileSync(
      join(y.st, 'claude'),
      `#!/bin/sh\ncase "$*" in ${what}) echo quebrou >&2; exit 1;; esac\nexec ${join(SETUP, 'stub-claude')} "$@"\n`,
      { mode: 0o755 },
    );
  const t = team({ more: fail('*--bg*') });
  const r = t.run('mel');
  assert.equal(r.status, 4);
  assert.match(r.stdout, /mel: não consegui pedir o encerramento \(fsd-session: claude --bg falhou/);
  assert.equal(t.eod('mel'), false);
  const s = team({ more: fail('stop*') });
  const q = s.run('mel', '--sem-handoff');
  assert.equal(q.status, 4);
  assert.match(q.stdout, /mel: não parou \(fsd-session: mel não parou/);
  assert.deepEqual(s.alive(), ['mel']);
  const g = team({
    state: 'working',
    wait: 20,
    more: (y) =>
      writeFileSync(
        join(y.st, 'claude'),
        `#!/bin/sh\nn=$(cat ${y.st}/n 2>/dev/null || echo 0); echo $((n+1)) > ${y.st}/n; [ "$1" = agents ] && [ "$n" -ge 1 ] && { echo "[]"; exit 0; }\nexec ${join(SETUP, 'stub-claude')} "$@"\n`,
        { mode: 0o755 },
      ),
  });
  assert.match(g.run('mel').stdout, /mel: a sessão saiu sozinha, sem HANDOFF-OK/);
});
test('the supervisor leaves a stopped role alone: no task, no message turn, no closing; the messages wait', async () => {
  const { decide } = await import('./fsd-dispatch.mjs');
  const base = {
    sessions: { mel: { state: 'idle', id: 'm', ctx: 9e9, restart: true }, bob: { state: 'off' } },
    endOfDayAt: 100,
    maxConcurrent: 4,
    offline: 'wake',
    cards: [{ n: 2, column: 'review', pr: 20, head: 'h' }],
    messages: [{ id: '1', from: 'bob', to: 'mel', text: 'x', urgent: true }],
  };
  const acts = decide({ ...base, stopped: ['mel'] });
  assert.deepEqual(
    acts.map((a) => [a.type, a.to]),
    [
      ['turn', 'bob'],
      ['hold', 'mel'],
    ],
  );
  assert.match(acts[1].why, /parado pelo autor/);
  assert.equal(
    decide(base).some((a) => a.to === 'mel' && a.type === 'retire'),
    true,
  );
});
test('two processes writing the sessions at the same time do not erase each other', async () => {
  const st = mkdtempSync(join(tmpdir(), 'sr-'));
  process.env.FSD_STATE = st;
  const S = await import('./fsd-session.mjs');
  S.saveRole('mel', { sessionId: 'a' });
  const mine = S.loadStored();
  S.saveRole('bob', { sessionId: 'b' });
  S.saveRole('mel', { ...mine.mel, active: true });
  assert.deepEqual(S.loadStored(), { mel: { sessionId: 'a', active: true }, bob: { sessionId: 'b' } });
  delete process.env.FSD_STATE;
});
