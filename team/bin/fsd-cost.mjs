// fsd-cost.mjs — usage and flow of the native team (E6, T6.3.4 and T6.5.1), 0 tokens. The supervisor writes; fsd-stats shows.
//   $FSD_STATE/consumo.jsonl  one line per turn: { t, role, session, card, kind, model, usd, seconds, pp? }
//                             pp = percentage points the turn used of the fullest window (5h or weekly; #359): the usage at the end
//                             minus the usage recorded when the turn opened (tasks.json → usage). Without both readings, or with the window reset, there is no pp.
//   estimate(lines, kind)     expected cost of a Job in pp (#359): average of the last 10 of the same kind; with fewer than 3, average of all
//   $FSD_STATE/colunas.jsonl  one line per column change: { t, n, from, to }
// Each role's statusline records the session total (fsd-usage statusline → cost.json); the turn is the difference to the previous total.
// usd is what Claude Code reports (API equivalent), not the bill. An unreadable line does not erase the others.
import { readFileSync, appendFileSync, writeFileSync, mkdirSync, renameSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
const jl = (f) => {
  let raw = '';
  try {
    raw = readFileSync(f, 'utf8');
  } catch {}
  return raw.split('\n').flatMap((l) => {
    try {
      const v = l ? JSON.parse(l) : null;
      return v && typeof v === 'object' ? [v] : [];
    } catch {
      return [];
    }
  });
};
const json = (f, d) => {
  try {
    return JSON.parse(readFileSync(f, 'utf8')) ?? d;
  } catch {
    return d;
  }
};
const put = (f, v) => {
  mkdirSync(dirname(f), { recursive: true });
  writeFileSync(`${f}.tmp`, JSON.stringify(v));
  renameSync(`${f}.tmp`, f);
};
const add = (f, v) => {
  mkdirSync(dirname(f), { recursive: true });
  appendFileSync(f, JSON.stringify(v) + '\n');
};

/**
 * The cost of a turn: the difference to the previous total of the same conversation; a new conversation (or a total that shrank) counts in full.
 * Each resumed turn is a copy with a new id that carries the cost of the previous one (measured on 2026-11-24).
 * @param {{ session?: string, usd?: number, ms?: number } | null | undefined} prev The previous total.
 * @param {{ session?: string, usd?: number, ms?: number } | null | undefined} cur The current total.
 * @param {string | null} [from] The session this one is a copy of.
 * @returns {{ usd: number, seconds: number | null } | null} The turn's cost and duration, or null when nothing was spent.
 */
export function delta(prev, cur, from = null) {
  if (!cur || !Number.isFinite(cur.usd)) {
    return null;
  }
  const same = prev && (prev.session === cur.session || (from && prev.session === from)) && cur.usd >= prev.usd;
  const usd = same ? cur.usd - prev.usd : cur.usd,
    ms = !Number.isFinite(cur.ms) ? null : same && Number.isFinite(prev.ms) ? cur.ms - prev.ms : cur.ms;
  return usd > 0
    ? { usd: Math.round(usd * 1e6) / 1e6, seconds: Number.isFinite(ms) ? Math.max(0, Math.round(ms / 100) / 10) : null }
    : null;
}
// A role that is not working and whose total changed closed a turn. cost(role) reads its cost.json; tasks is tasks.json.
/**
 * Percentage points of the window a turn used (#359): the largest rise between the 5h and weekly windows.
 * @param {{five_hour?:number, seven_day?:number}|null|undefined} start usage when the turn opened (tasks.json → usage)
 * @param {object|null|undefined} cache usage now (fsd-usage teamCache)
 * @returns {number|null} the rise in pp, or null without both readings or with the window reset (usage dropped)
 */
export function spentPp(start, cache) {
  let best = null;
  for (const w of ['five_hour', 'seven_day']) {
    const a = Number(start?.[w]),
      b = Number(cache?.[w]?.utilization);
    if (start?.[w] == null || cache?.[w]?.utilization == null || !Number.isFinite(a) || !Number.isFinite(b) || b < a) {
      continue;
    }
    best = Math.max(best ?? 0, b - a);
  }
  return best === null ? null : Math.round(best * 100) / 100;
}
/**
 * Expected cost of a Job in percentage points of the window (#359).
 * @param {Array<{kind?:string|null, pp?:number}>} lines the consumo.jsonl lines, oldest to newest
 * @param {string} kind the Job kind (triage, architecture, code-delivery, …)
 * @returns {number|null} the average of the last 10 of the same kind; with fewer than 3, the average of all; with no sample, null
 */
export function estimate(lines, kind) {
  const all = lines.filter((l) => l && Number.isFinite(l.pp) && l.pp >= 0);
  const same = all.filter((l) => l.kind === kind).slice(-10);
  const use = same.length >= 3 ? same : all;
  return use.length ? Math.round((use.reduce((n, l) => n + l.pp, 0) / use.length) * 100) / 100 : null;
}
/**
 * Writes to consumo.jsonl one line per closed turn: role, card, kind, model, cost, duration and, with the usage from when the turn opened
 * and the current one, the window points it used (pp, #359).
 * @param {{state:string, roles:string[], sessions:Record<string, any>, tasks:Record<string, any>, cost:(r:string)=>any, now:number,
 *   from?:(r:string)=>string|null, usage?:object|null}} the state, roles, sessions, tasks, cost reader, now, the session this
 *   one is a copy of and the account usage now (teamCache)
 * @returns {Array<Record<string, any>>} the lines written
 */
export function recordTurns({ state, roles, sessions, tasks, cost, now, from = () => null, usage = null }) {
  const f = join(state, 'consumo-last.json'),
    last = json(f, {});
  const out = [];
  for (const r of roles) {
    if (sessions[r]?.state === 'working') {
      continue;
    }
    const c = cost(r),
      d = delta(last[r], c, from(r));
    if (!d) {
      continue;
    }
    /** @type {Record<string, any>} */
    const line = {
      t: now,
      role: r,
      session: c.session,
      card: tasks[r]?.n ?? null,
      kind: tasks[r]?.kind ?? null,
      model: c.model ?? null,
      ...d,
    };
    const pp = spentPp(tasks[r]?.usage, usage);
    if (pp !== null) {
      line.pp = pp;
    }
    add(join(state, 'consumo.jsonl'), line);
    last[r] = { session: c.session, usd: c.usd, ms: c.ms };
    out.push(line);
  }
  if (out.length) {
    put(f, last);
  }
  return out;
}
export function recordColumns({ state, cards, now }) {
  const f = join(state, 'colunas-last.json'),
    last = json(f, {}),
    cur = Object.fromEntries(cards.map((c) => [c.n, c.column]));
  let moved = 0;
  for (const [n, to] of Object.entries(cur)) {
    if (last[n] !== to) {
      if (!last[n] && to === 'done') {
        continue;
      }
      add(join(state, 'colunas.jsonl'), { t: now, n: Number(n), from: last[n] ?? null, to });
      moved++;
    }
  }
  if (moved) {
    put(f, { ...last, ...cur });
  }
  return moved;
}
export const load = (state) => ({
  consumo: jl(join(state, 'consumo.jsonl')),
  colunas: jl(join(state, 'colunas.jsonl')),
  desvios: audits(join(state, 'audit')),
});
function audits(dir) {
  const by = {};
  let fs = [];
  try {
    fs = readdirSync(dir).filter((x) => x.endsWith('.json'));
  } catch {}
  for (const f of fs) {
    const r = json(join(dir, f), null);
    if (r?.role) {
      for (const v of Object.values(r.byRule || {})) {
        by[r.role] = (by[r.role] || 0) + Number(v || 0);
      }
    }
  }
  return by;
}

const usd = (x) => `US$ ${x.toFixed(4).replace('.', ',')}`;
const dur = (s) =>
  s < 90 ? `${Math.round(s)}s` : s < 5400 ? `${Math.round(s / 60)}min` : `${(s / 3600).toFixed(1).replace('.', ',')}h`;
const table = (head, rows) => {
  const w = head.map((h, i) => Math.max(h.length, ...rows.map((r) => r[i].length)));
  return [head, ...rows]
    .map((r) =>
      r
        .map((c, i) => c.padEnd(w[i]))
        .join('  ')
        .trimEnd(),
    )
    .join('\n');
};
export function byRoleModel(lines) {
  const g = new Map();
  for (const l of lines) {
    if (!Number.isFinite(l.usd)) {
      continue;
    }
    const k = `${l.role}|${l.model || '?'}`;
    if (!g.has(k)) {
      g.set(k, { role: l.role, model: l.model || '?', n: 0, usd: 0, min: Infinity, max: 0, seconds: 0, timed: 0 });
    }
    const x = g.get(k);
    x.n++;
    x.usd += l.usd;
    x.min = Math.min(x.min, l.usd);
    x.max = Math.max(x.max, l.usd);
    if (Number.isFinite(l.seconds)) {
      x.seconds += l.seconds;
      x.timed++;
    }
  }
  return [...g.values()].sort((a, b) => a.role.localeCompare(b.role) || a.model.localeCompare(b.model));
}
/**
 * The cost report of fsd-stats cost: cost per role and model, the total and the total per card.
 * @param {{ consumo: Array<Record<string, any>> }} data The consumo.jsonl lines.
 * @returns {string} The table and the totals, or a line saying no turn was recorded.
 */
export function consumoText({ consumo }) {
  const g = byRoleModel(consumo);
  if (!g.length) {
    return 'cost: no turn recorded yet';
  }
  const cards = new Map();
  for (const l of consumo) {
    if (l.card && Number.isFinite(l.usd)) {
      cards.set(l.card, (cards.get(l.card) || 0) + l.usd);
    }
  }
  const t = table(
    ['role', 'model', 'turns', 'average', 'range', 'total', 'average time'],
    g.map((x) => [
      x.role,
      x.model,
      String(x.n),
      usd(x.usd / x.n),
      `${usd(x.min)} to ${usd(x.max)}`,
      usd(x.usd),
      x.timed ? dur(x.seconds / x.timed) : '-',
    ]),
  );
  return `${t}\n\ntotal ${usd(g.reduce((s, x) => s + x.usd, 0))}${
    cards.size
      ? ` · per card: ${[...cards]
          .sort((a, b) => a[0] - b[0])
          .map(([n, v]) => `#${n} ${usd(v)}`)
          .join(', ')}`
      : ''
  }`;
}
/**
 * Time per column: from the moment the card enters until it leaves (or until now).
 * @param {Array<{ t: number, n: number, to: string }>} colunas The colunas.jsonl lines.
 * @param {number} now Now, in ms.
 * @returns {Record<string, number>} Seconds per column key.
 */
export function columnTime(colunas, now) {
  const at = new Map(),
    sum = {};
  for (const c of [...colunas].sort((a, b) => a.t - b.t)) {
    const p = at.get(c.n);
    if (p) {
      sum[p.to] = (sum[p.to] || 0) + (c.t - p.t) / 1000;
    }
    at.set(c.n, c);
  }
  for (const p of at.values()) {
    if (p.to !== 'done') {
      sum[p.to] = (sum[p.to] || 0) + (now - p.t) / 1000;
    }
  }
  return sum;
}
/**
 * The dashboard of fsd-stats dashboard: per role, rework, deviations, cost and time per column.
 * @param {{ consumo: Array<Record<string, any>>, colunas: Array<Record<string, any>>, desvios: Record<string, number> }} data The
 *   loaded state.
 * @param {{ roles: string[], who: Record<string, string[]>, now: number }} o The roles, the owners of each column and now.
 * @returns {string} The table.
 */
export function painelText({ consumo, colunas, desvios }, { roles, who, now }) {
  const time = columnTime(colunas, now),
    rework = colunas.filter((c) => c.to === 'changes'),
    cards = new Set(colunas.filter((c) => c.to === 'dev').map((c) => c.n));
  const rows = roles.map((r) => {
    const mine = consumo.filter((l) => l.role === r && Number.isFinite(l.usd));
    const cols = Object.keys(who).filter((k) => who[k].includes(r) && k !== 'backlog' && time[k]);
    return [
      r,
      r === 'stuart' ? `${rework.length} in ${cards.size} card(s)` : '-',
      String(desvios[r] || 0),
      mine.length ? `${usd(mine.reduce((s, l) => s + l.usd, 0))} in ${mine.length} turn(s)` : '-',
      cols.map((k) => `${k} ${dur(time[k])}`).join(', ') || '-',
    ];
  });
  return table(['role', 'rework', 'deviations', 'cost', 'time per column'], rows);
}
