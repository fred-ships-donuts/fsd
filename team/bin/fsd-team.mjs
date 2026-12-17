// fsd-team.mjs — o retrato do time para o autor (fsd-watch, fsd-stats, fsd-stop). Só lê.
//   snapshot()                     { roles: { <papel>: { state, id?, sessionId?, hook, task, cooling, stopped, stuckTimes } }, paused, usagePause, loop, notices, failures }
//   parseTranscript(text)          { ctx, calls, first, blown, task, branch, text } do fim da conversa (só o agente principal)
//   box(head, rows)                tabela com bordas
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import * as S from './fsd-session.mjs';
import * as D from './fsd-dispatch-loop.mjs';
import * as F from './fsd-failures.mjs';
import { sessionState } from './fsd-messenger.mjs';
import { pausePath, clock, inboxCount } from './fsd-lib.mjs';
import { pidFileAlive, readPidFile } from './fsd-pid.mjs';

export function snapshot({ now = clock(), agents } = {}) {
  let live = agents,
    error = '';
  if (!live) {
    try {
      live = S.liveAgents();
    } catch (e) {
      live = [];
      error = String(e.message).split('\n')[0];
    }
  }
  const stored = S.loadStored(),
    st = S.status({ agents: live, stored, hookState: sessionState }),
    tasks = D.loadTasks(),
    failures = D.loadFailures(),
    cooling = F.coolingRoles(failures, now),
    stopped = D.loadStopped(),
    stuck = D.loadStuck();
  const roles = {};
  for (const r of S.ROLES) {
    roles[r] = {
      ...st[r],
      ...(error ? { state: '?' } : {}),
      hook: sessionState(r),
      task: tasks[r] || null,
      cooling: cooling[r] || null,
      stopped: stopped[r] || null,
      stuckTimes: Object.values(stuck)
        .filter((e) => e?.role === r)
        .reduce((n, e) => n + (Number(e.n) || 0), 0),
      inbox: inboxCount(r),
    };
  }
  const pid = join(D.dispatchDir(), 'dispatch.pid'),
    count = (d) => {
      try {
        return readdirSync(join(D.dispatchDir(), d)).filter((f) => f.endsWith('.json')).length;
      } catch {
        return 0;
      }
    };
  return {
    roles,
    error,
    paused: existsSync(pausePath()),
    usagePause: existsSync(pausePath('PAUSE.usage')),
    loop: pidFileAlive(pid) ? readPidFile(pid)?.pid || 0 : 0,
    notices: count('notices'),
    failures: Object.keys(failures).length,
    held: Object.entries(stuck)
      .filter(([, e]) => e?.held)
      .map(([k]) => k),
  };
}

const ACTS = [
  [/fsd-dev start (\d+)/, (n) => `desenvolve #${n}`],
  [/fsd-dev start - (\S+)/, (n) => `documento ${n}`],
  [/fsd-dev sync/, () => 'sincroniza a branch'],
  [/fsd-arch start (\d+)/, (n) => `passagem #${n}`],
  [/fsd-arch publish (\d+)/, (n) => `publicou passagem #${n}`],
  [/fsd-review start (\d+)/, (n) => `revisa PR #${n}`],
  [/fsd-review post (\d+)/, (n) => `revisou PR #${n}`],
  [/fsd-review read (\d+)/, (n) => `lê revisão do PR #${n}`],
  [/fsd-qa prep (\d+)/, (n) => `verifica PR #${n}`],
  [/fsd-qa finish/, () => 'fechou verificação'],
  [/fsd-qa bug/, () => 'abriu bug'],
  [/fsd-pr open/, () => 'abriu/atualizou PR'],
  [/fsd-issue triage (\d+)/, (n) => `triou #${n}`],
  [/fsd-issue decide (\d+)/, (n) => `decidiu #${n}`],
  [/fsd-issue new/, () => 'criou issue'],
  [/fsd-await (?!fim)(\w+)/, (n) => `espera ${n}`],
  [/fsd-deliver /, () => 'entregou'],
  [/fsd-board move "[^"]+" ([\d ]+)/, (n) => `moveu #${n.trim().split(/\s+/).join(' #')}`],
];
const VERB = new RegExp(`(?:^|[\\s;&|(])(${ACTS.map(([r]) => r.source.replace(/\((?!\?)/g, '(?:')).join('|')})`, 'g');
export function lastAct(cmd) {
  let hit = null;
  for (const m of String(cmd || '').matchAll(VERB)) {
    hit = m[1];
  }
  if (!hit) {
    return null;
  }
  for (const [r, f] of ACTS) {
    const m = hit.match(r);
    if (m) {
      return f(m[1]);
    }
  }
  return null;
}
export function parseTranscript(text) {
  let first = null,
    last = null,
    blown = false,
    branch = '',
    task = '',
    said = '';
  const ids = new Set();
  for (const line of String(text || '').split('\n')) {
    if (!line) {
      continue;
    }
    let e;
    try {
      e = JSON.parse(line);
    } catch {
      continue;
    }
    if (!e || typeof e !== 'object' || e.isSidechain) {
      continue;
    }
    if (e.gitBranch) {
      branch = e.gitBranch;
    }
    if (e.type !== 'assistant') {
      continue;
    }
    for (const c of Array.isArray(e.message?.content) ? e.message.content : []) {
      if (c?.type === 'text' && c.text?.trim()) {
        said = c.text;
      }
      if (c?.type === 'tool_use') {
        task = lastAct(c.input?.command) || task;
      }
    }
    if (!e.message?.usage) {
      continue;
    }
    if (e.message.model === '<synthetic>') {
      if (JSON.stringify(e.message.content || '').includes('Prompt is too long')) {
        blown = true;
      }
      continue;
    }
    first ??= e.timestamp;
    last = e;
    ids.add(e.message.id);
    blown = false;
  }
  const u = last?.message.usage || {};
  const ctx = ['input_tokens', 'cache_read_input_tokens', 'cache_creation_input_tokens', 'output_tokens'].reduce(
    (s, x) => s + (Number(u[x]) || 0),
    0,
  );
  return { ctx, calls: ids.size, first, blown, task, branch, text: said };
}
export function box(head, rows) {
  const w = head.map((h, i) => Math.max(h.length, ...rows.map((r) => String(r[i]).length))),
    line = (l, m, r) => l + w.map((n) => '─'.repeat(n + 2)).join(m) + r;
  const center = (s, n) => {
    const p = n - s.length;
    return ' '.repeat(Math.floor(p / 2)) + s + ' '.repeat(Math.ceil(p / 2));
  };
  const out = [line('┌', '┬', '┐'), '│' + head.map((h, i) => ` ${center(h, w[i])} `).join('│') + '│'];
  for (const r of rows) {
    out.push(line('├', '┼', '┤'), '│' + r.map((c, i) => ` ${String(c).padEnd(w[i])} `).join('│') + '│');
  }
  return [...out, line('└', '┴', '┘')].join('\n');
}
export const cap = (a) => a[0].toUpperCase() + a.slice(1);
export const STATE_PT = { working: 'trabalhando', idle: 'ocioso', off: 'desligado', '?': 'não sei' };
