// fsd-dispatch-loop.mjs — o laço do supervisor (F3.2, T3.2.2). Uma rodada: junta o estado (gather), decide() e executa (exec), com
// diário e tarefas atribuídas no $FSD_STATE/dispatch/. Relógio, gather e exec são injetáveis (testes sem rede nem claude).
//   round({ gather, exec, now, cfg })   → { actions, done, skipped }
//   pinCode(sha, from) · runningPinned(path)   a cópia fixada do código em $FSD_STATE/dispatch/code/<sha>/team (C6/S5)
// Garantias:
//   - tarefa atribuída (tasks.json) é gravada ANTES da chamada que abre o turno: um supervisor reiniciado no meio não reenvia.
//     Se o envio se perdeu, o lease da tarefa (cfg.taskLeaseMin) vence sem entrega e o decide() manda de novo.
//   - o diário (journal.jsonl) registra intent e done/failed de cada ação; no boot, intent sem fim vira "abandoned" (reconcile).
//   - juiz uma vez por ref (judged.json); merge não repete na mesma rodada.
import {
  readFileSync,
  writeFileSync,
  appendFileSync,
  mkdirSync,
  renameSync,
  cpSync,
  existsSync,
  realpathSync,
  readdirSync,
  rmSync,
} from 'node:fs';
import { join, dirname } from 'node:path';
import { createHash } from 'node:crypto';
import { decide } from './fsd-dispatch.mjs';
import * as F from './fsd-failures.mjs';

export const dispatchDir = () =>
  join(process.env.FSD_STATE || join(process.env.HOME || '', '.config', 'fsd-agents'), 'dispatch');
// JSON válido do tipo errado (null, texto, lista no lugar de objeto) vale como ausente: senão a rodada quebraria para sempre.
const kind = (v) => (v === null ? 'null' : Array.isArray(v) ? 'array' : typeof v);
const read = (f, d) => {
  try {
    const v = JSON.parse(readFileSync(join(dispatchDir(), f), 'utf8'));
    return d === null || kind(v) === kind(d) ? v : d;
  } catch {
    return d;
  }
};
const write = (f, v) => {
  mkdirSync(dispatchDir(), { recursive: true });
  const p = join(dispatchDir(), f),
    tmp = `${p}.${process.pid}.tmp`;
  writeFileSync(tmp, JSON.stringify(v, null, 1) + '\n');
  renameSync(tmp, p);
};
export const loadTasks = () => read('tasks.json', {});
export const loadJudged = () => read('judged.json', []);
// Validação R28: o juiz em andamento ou que falhou há pouco (judging.json: { <ref>: { at, state: 'running'|'failed' } }) não é chamado
// de novo; o ref só entra em judged.json quando o juiz respondeu (o supervisor lê o resultado nas rodadas seguintes).
export const loadJudging = () => read('judging.json', {});
export const saveJudging = (v) => write('judging.json', v);
export const saveJudged = (v) => write('judged.json', v);
export const loadEod = () => read('eod.json', {});
export const saveEod = (v) => write('eod.json', v);
export const saveTasks = (v) => write('tasks.json', v);
export const loadStalled = () => read('stalled.json', {});
export const saveStalled = (v) => write('stalled.json', v);
export const loadFailures = () => read('failures.json', {});
export const saveFailures = (v) => write('failures.json', v);
// Turnos travados por tarefa: { <key>: { n, last, column, role, held } } (SPEC 1.2).
export const loadStuck = () => read('stuck.json', {});
export const saveStuck = (v) => write('stuck.json', v);
export const loadVigil = () => read('vigil.json', {});
export const saveVigil = (v) => write('vigil.json', v);
export const loadConflicts = () => read('conflicts.json', {});
export const saveConflicts = (v) => write('conflicts.json', v);
// Papéis parados pelo autor (fsd-stop): { <papel>: { at } }.
export const loadStopped = () => read('stopped.json', {});
export const saveStopped = (v) => write('stopped.json', v);
// #346: um contador de tentativas por papel, da tarefa (Job) em mãos: { <papel>: { key, n } }. Somam o empurrão, o lease vencido e o
// unstick; zera com a entrega ou com uma tarefa nova (outra key). Sobrevive ao reenvio, quando a tarefa sai de tasks.json por uma rodada.
/**
 * O contador de tentativas de cada papel (#346).
 * @returns {Record<string, {key:string, n:number}>} papel → a key da tarefa e quantas tentativas
 */
export const loadRetries = () => read('retries.json', {});
/**
 * Grava o contador de tentativas (#346).
 * @param {Record<string, {key:string, n:number}>} v papel → a key da tarefa e quantas tentativas
 * @returns {void}
 */
export const saveRetries = (v) => write('retries.json', v);
/**
 * Soma uma tentativa à tarefa do papel (#346). Outra key começa do zero.
 * @param {Record<string, {key:string, n:number}>} retries o contador de cada papel
 * @param {string} role o papel
 * @param {string} key a key da tarefa
 * @returns {{ retries: Record<string, {key:string, n:number}>, n: number }} o contador novo e a contagem desta tarefa
 */
export function countRetry(retries, role, key) {
  const r = retries && typeof retries === 'object' ? retries : {};
  const was = r[role]?.key === key ? Number(r[role].n) || 0 : 0;
  return { retries: { ...r, [role]: { key, n: was + 1 } }, n: was + 1 };
}
/**
 * Zera o contador de quem entregou ou recebeu outra tarefa (#346). Sem tarefa em mãos (o reenvio) a contagem fica.
 * @param {unknown} retries o contador lido do disco (lixo vale vazio)
 * @param {Record<string, {key:string}>} tasks as tarefas em mãos
 * @param {(role:string, t:any) => boolean} delivered a tarefa já tem entrega
 * @returns {Record<string, {key:string, n:number}>} o contador que fica
 */
export function pruneRetries(retries, tasks, delivered = () => false) {
  const keep = {};
  for (const [role, e] of Object.entries(retries && typeof retries === 'object' ? retries : {})) {
    const t = tasks[role];
    if (!e || typeof e.key !== 'string' || !(Number(e.n) > 0) || (t && (t.key !== e.key || delivered(role, t)))) {
      continue;
    }
    keep[role] = { key: e.key, n: Number(e.n) };
  }
  return keep;
}
// #359: { since } enquanto há PAUSE (o relógio dos prazos parou em since); some quando o PAUSE sai e os prazos são deslocados.
/**
 * A marca do PAUSE em andamento (#359).
 * @returns {{since:number}|null} quando ele começou, ou null sem PAUSE
 */
export const loadPauseClock = () => read('pause-clock.json', null);
/**
 * Grava a marca do PAUSE em andamento (#359).
 * @param {{since:number}} v quando ele começou
 * @returns {void}
 */
export const savePauseClock = (v) => write('pause-clock.json', v);
// #359: Jobs que não couberam na janela e já foram registrados no journal ({ <key>: at }); só a primeira vez entra no journal.
/**
 * Os Jobs que não couberam na janela e já entraram no journal (#359).
 * @returns {Record<string, number>} chave do Job → quando entrou
 */
export const loadFit = () => read('fit.json', {});
/**
 * Grava os Jobs que não couberam na janela e já entraram no journal (#359).
 * @param {Record<string, number>} v chave do Job → quando entrou
 * @returns {void}
 */
export const saveFit = (v) => write('fit.json', v);
export const loadAlerts = () => read('alerts.json', {});
export const saveAlerts = (v) => write('alerts.json', v);
// A tarefa retida volta a valer quando o card muda de coluna ou de head, ou some do quadro.
export function heldTasks(stuck, cards = []) {
  const keep = {};
  for (const [key, e] of Object.entries(stuck && typeof stuck === 'object' ? stuck : {})) {
    const c = cards.find((x) => x.n === e?.card);
    if (!c || c.column !== e.column || (c.head || null) !== (e.head || null)) {
      continue;
    }
    keep[key] = e;
  }
  return { keep, held: Object.keys(keep).filter((k) => keep[k].held) };
}
const journal = (e) => {
  mkdirSync(dispatchDir(), { recursive: true });
  appendFileSync(join(dispatchDir(), 'journal.jsonl'), JSON.stringify(e) + '\n');
};
// Uma linha cortada (queda no meio da escrita) não apaga as outras.
export function readJournal() {
  let raw = '';
  try {
    raw = readFileSync(join(dispatchDir(), 'journal.jsonl'), 'utf8');
  } catch {}
  return raw.split('\n').flatMap((l) => {
    try {
      return l ? [JSON.parse(l)] : [];
    } catch {
      return [];
    }
  });
}
const actionId = (a) => createHash('sha256').update(JSON.stringify(a)).digest('hex').slice(0, 12);

// No boot: o que ficou só com intent (o supervisor caiu no meio) é marcado abandoned. A tarefa já está em tasks.json: não reenvia.
export function reconcile(now) {
  const open = new Map();
  for (const e of readJournal()) {
    if (e.phase === 'intent') {
      open.set(e.id, e);
    } else {
      open.delete(e.id);
    }
  }
  // Linha cortada no fim (queda no meio da escrita): a próxima começa noutra linha, senão as duas se perdem.
  const f = join(dispatchDir(), 'journal.jsonl');
  if (existsSync(f) && !/(^|\n)$/.test(readFileSync(f, 'utf8'))) {
    appendFileSync(f, '\n');
  }
  for (const e of open.values()) {
    journal({ t: now, id: e.id, phase: 'abandoned', action: e.action });
  }
  return [...open.values()].map((e) => e.action);
}

// Lease da tarefa: atribuída há mais de taskLeaseMin, com o papel fora de "working" e sem entrega → sai de tasks.json (reenvio).
function expireTasks(tasks, sessions, now, { taskLeaseMin = 120, delivered = () => false } = {}) {
  const out = { ...tasks },
    expired = [];
  for (const [role, t] of Object.entries(tasks)) {
    if (now - t.at > taskLeaseMin * 60000 && sessions[role]?.state !== 'working' && !delivered(role, t)) {
      delete out[role];
      expired.push(role);
    }
  }
  return { tasks: out, expired };
}

// notify(event): { to: 'kevin'|'author', action, entry } (falha repetida). after({ g, actions, now, cooling }): depois das ações (time parado).
// Papel ocioso com a tarefa na mão e sem entrega (o turno acabou num erro da API, ou parou sem terminar): depois de idleMin a tarefa volta.
// #346: cada empurrão e cada lease vencido somam uma tentativa (countRetry); o empurrão para em maxRetries, e daí em diante só o lease
// reenvia. A tentativa que chega a maxRetries sai com flat: true (o papel fica FLAT e o Kevin é avisado). Quem espera um colega (lease
// ativo) não é empurrado.
/**
 * Os empurrões e os leases vencidos da rodada, no contador de tentativas (#346).
 * @param {Record<string, any>} tasks as tarefas em mãos (sem as vencidas)
 * @param {any} g a rodada: sessions, nudge {idleMin, maxRetries}, waiting, stopped
 * @param {number} now agora, em ms
 * @param {{delivered?: (role:string, t:any) => boolean}} [cfg] a tarefa já tem entrega
 * @param {Record<string, {key:string, n:number}>} [retries] o contador antes da rodada
 * @param {{role:string, task:any}[]} [expired] as tarefas que o lease tirou nesta rodada
 * @returns {{tasks: Record<string, any>, retries: Record<string, {key:string, n:number}>, told: any[]}} o que fica, o contador e o
 *   que avisar (flat: chegou a maxRetries)
 */
export function nudgeTasks(tasks, g, now, { delivered = () => false } = {}, retries = {}, expired = []) {
  const out = { ...tasks },
    told = [];
  let next = retries && typeof retries === 'object' ? { ...retries } : {};
  const N = g.nudge || {},
    max = Number(N.maxRetries) || 0;
  for (const { role, task } of expired) {
    const c = countRetry(next, role, task.key);
    next = c.retries;
    told.push({ role, task, n: c.n, error: null, lease: true, flat: c.n === max });
  }
  for (const [role, t] of Object.entries(tasks)) {
    const s = g.sessions?.[role];
    if (
      !(N.idleMin > 0) ||
      s?.state !== 'idle' ||
      (g.waiting || []).includes(role) ||
      (g.stopped || []).includes(role) ||
      delivered(role, t)
    ) {
      continue;
    }
    // Só com a hora em que o hook gravou o ocioso: sem ela (estado ilegível) o papel pode estar trabalhando, e um turno novo o cortaria.
    if (!(Number(s.idleAt) > 0)) {
      continue;
    }
    const since = Math.max(Number(t.at) || 0, Number(s.idleAt));
    if (now - since < N.idleMin * 60000) {
      continue;
    }
    if ((next[role]?.key === t.key ? Number(next[role].n) || 0 : 0) >= max) {
      continue;
    }
    const c = countRetry(next, role, t.key);
    next = c.retries;
    delete out[role];
    told.push({ role, task: t, n: c.n, error: s.error || null, flat: c.n === max });
  }
  return { tasks: out, retries: next, told };
}
/**
 * Relógio dos prazos (#359): durante qualquer PAUSE (do autor ou por uso) nenhum prazo corre. Na primeira rodada com PAUSE grava
 * quando ele começou; na primeira sem PAUSE desloca os prazos pela duração dele (a hora da tarefa em tasks.json, que conta o lease
 * da tarefa e o empurrão, e as esperas dos papéis) e apaga a marca. Os prazos continuam de onde estavam.
 * @param {boolean} paused há PAUSE nesta rodada
 * @param {number} now agora, em ms
 * @param {(ms:number) => void} [shiftLeases] desloca as esperas (fsd-lease shift)
 * @returns {number} quanto os prazos foram deslocados nesta rodada (0 se nada)
 */
export function resumeClock(paused, now, shiftLeases = () => {}) {
  const pc = loadPauseClock();
  if (paused) {
    if (!Number.isFinite(Number(pc?.since))) {
      savePauseClock({ since: now });
    }
    return 0;
  }
  if (!pc) {
    return 0;
  }
  const dur = Math.max(0, now - (Number(pc.since) || now));
  if (dur > 0) {
    const t = loadTasks();
    for (const r of Object.keys(t)) {
      if (Number.isFinite(Number(t[r]?.at))) {
        t[r] = { ...t[r], at: Number(t[r].at) + dur };
      }
    }
    saveTasks(t);
    shiftLeases(dur);
  }
  rmSync(join(dispatchDir(), 'pause-clock.json'), { force: true });
  return dur;
}
export async function round({ gather, exec, now = Date.now(), cfg = {}, notify = () => {}, after = () => {} }) {
  const g = await gather();
  resumeClock(!!g.paused, now, /** @type {any} */ (cfg).shiftLeases);
  // A gravação é sempre sobre o que está no disco: uma ação (retire, unstick) tira a tarefa de um papel no meio da rodada, e a cópia de
  // antes, gravada pelo turno seguinte, a trazia de volta.
  // #359: sob PAUSE nenhum prazo corre: a tarefa não vence pelo lease e ninguém é empurrado por estar parado.
  const before = loadTasks(),
    retries0 = pruneRetries(loadRetries(), before, /** @type {any} */ (cfg).delivered);
  const ex = g.paused ? { tasks: before, expired: [] } : expireTasks(before, g.sessions || {}, now, cfg);
  const nd = g.paused
    ? { tasks: before, retries: retries0, told: [] }
    : nudgeTasks(
        ex.tasks,
        g,
        now,
        cfg,
        retries0,
        ex.expired.map((role) => ({ role, task: before[role] })),
      );
  const tasks = nd.tasks;
  if (JSON.stringify(nd.retries) !== JSON.stringify(loadRetries())) {
    saveRetries(nd.retries);
  }
  if (JSON.stringify(tasks) !== JSON.stringify(loadTasks())) {
    saveTasks(tasks);
  }
  let failures = F.prune(loadFailures(), now);
  const cooling = F.coolingRoles(failures, now);
  const hold = heldTasks(loadStuck(), g.cards || []);
  if (JSON.stringify(hold.keep) !== JSON.stringify(loadStuck())) {
    saveStuck(hold.keep);
  }
  const sessions = Object.fromEntries(
    Object.entries(g.sessions || {}).map(([r, s]) => [
      r,
      { ...s, ...(tasks[r] ? { task: { key: tasks[r].key } } : {}) },
    ]),
  );
  const judged = [...new Set([...loadJudged(), ...Object.keys(loadJudging())])];
  const actions = decide({
    ...g,
    sessions,
    judged,
    cooling,
    heldTasks: hold.held,
    maxConcurrent: cfg.maxConcurrent ?? g.maxConcurrent ?? 1,
    offline: cfg.offline ?? g.offline ?? 'byUrgency',
  }).filter((a) => !F.waiting(failures, a, now));
  const done = [],
    skipped = [];
  // #359: o Job que não cabe na janela não abre e não é falha: entra no journal uma vez por chave (does not fit) e sai da lista.
  {
    const fit = loadFit(),
      next = {};
    for (const a of actions.filter((x) => x.type === 'skip')) {
      next[a.key] = fit[a.key] ?? now;
      if (!(a.key in fit)) {
        journal({ t: now, id: actionId({ a, round: Math.floor(now / 1000) }), phase: 'skip', action: a });
      }
    }
    if (JSON.stringify(next) !== JSON.stringify(fit)) {
      saveFit(next);
    }
  }
  for (const a of actions.filter((x) => x.type !== 'skip')) {
    const id = actionId({ a, round: Math.floor(now / 1000) });
    journal({ t: now, id, phase: 'intent', action: a });
    const prev = loadTasks()[a.to];
    if (a.type === 'turn' && a.task) {
      // #359: o uso quando o turno abriu; no fim do turno o fsd-consumo grava quantos pontos da janela ele gastou (pp).
      const u = g.usage
        ? Object.fromEntries(
            ['five_hour', 'seven_day']
              .filter((w) => Number.isFinite(Number(g.usage[w]?.utilization)))
              .map((w) => [w, Number(g.usage[w].utilization)]),
          )
        : null;
      saveTasks({
        ...loadTasks(),
        [a.to]: {
          key: a.task.key,
          kind: a.task.kind,
          n: a.task.n,
          at: now,
          ...(u && Object.keys(u).length ? { usage: u } : {}),
        },
      });
    }
    if (a.type === 'judge') {
      saveJudging({ ...loadJudging(), [a.ref]: { at: now, state: 'running' } });
    }
    try {
      const r = await exec(a, g);
      journal({ t: now, id, phase: 'done', action: a, result: r ?? null });
      done.push(a);
      if (F.sigOf(a) in failures) {
        failures = F.pass(failures, a);
        saveFailures(failures);
      }
    } catch (e) {
      journal({ t: now, id, phase: 'failed', action: a, error: String(e?.message || e).slice(0, 300) });
      skipped.push(a);
      // Validação R23: o turno não abriu; a tarefa volta ao que era (senão ficava presa até o lease vencer).
      if (a.type === 'turn' && a.task) {
        const t = { ...loadTasks() };
        if (prev) {
          t[a.to] = prev;
        } else {
          delete t[a.to];
        }
        saveTasks(t);
      }
      const f = F.fail(failures, a, String(e?.message || e), now, { soft: !!e?.soft });
      failures = f.store;
      saveFailures(failures);
      if (f.tell) {
        notify({ to: f.tell, action: a, entry: f.entry });
      }
    }
  }
  after({ g, actions, now, cooling, nudged: nd.told });
  return { actions, done, skipped };
}

// Cópia fixada (S5/C6): o laço roda de $FSD_STATE/dispatch/code/<sha>/team, nunca do checkout vivo. Um PR mesclado só muda o
// supervisor quando alguém fixa a cópia nova (fsd-dispatch pin) e religa o laço.
const PIN = [
  'bin',
  'contracts',
  'agents.json',
  'claude-settings.json',
  'redirects.json',
  'judge-prompt.md',
  'setup/stub-claude',
];
export function pinCode(sha, teamDir) {
  if (!/^[0-9a-f]{7,40}$/.test(sha)) {
    throw new Error(`sha inválido: ${sha}`);
  }
  const dst = join(dispatchDir(), 'code', sha, 'team');
  for (const p of PIN) {
    if (existsSync(join(teamDir, p))) {
      cpSync(join(teamDir, p), join(dst, p), { recursive: true });
    }
  }
  write('current.json', { sha, path: dst, at: Date.now() });
  return dst;
}
export const currentPin = () => read('current.json', null);
export function runningPinned(scriptPath) {
  const cur = currentPin();
  if (!cur) {
    return false;
  }
  try {
    return realpathSync(scriptPath).startsWith(realpathSync(cur.path) + '/');
  } catch {
    return false;
  }
}
export const listPins = () => {
  try {
    return readdirSync(join(dispatchDir(), 'code'));
  } catch {
    return [];
  }
};
export const _dir = dirname;
