// fsd-dispatch-loop.mjs — o laço do supervisor (F3.2, T3.2.2). Uma rodada: junta o estado (gather), decide() e executa (exec), com
// diário e tarefas atribuídas no $FSD_STATE/dispatch/. Relógio, gather e exec são injetáveis (testes sem rede nem claude).
//   round({ gather, exec, now, cfg })   → { actions, done, skipped }
//   pinCode(sha, from) · runningPinned(path)   a cópia fixada do código em $FSD_STATE/dispatch/code/<sha>/team (C6/S5)
// Garantias:
//   - tarefa atribuída (tasks.json) é gravada ANTES da chamada que abre o turno: um supervisor reiniciado no meio não reenvia.
//     Se o envio se perdeu, o lease da tarefa (cfg.taskLeaseMin) vence sem entrega e o decide() manda de novo.
//   - o diário (journal.jsonl) registra intent e done/failed de cada ação; no boot, intent sem fim vira "abandoned" (reconcile).
//   - juiz uma vez por ref (judged.json); merge não repete na mesma rodada.
import { readFileSync, writeFileSync, appendFileSync, mkdirSync, renameSync, cpSync, existsSync, realpathSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { createHash } from 'node:crypto';
import { decide } from './fsd-dispatch.mjs';
import * as F from './fsd-failures.mjs';

export const dispatchDir = () => join(process.env.FSD_STATE || join(process.env.HOME || '', '.config', 'fsd-agents'), 'dispatch');
// JSON válido do tipo errado (null, texto, lista no lugar de objeto) vale como ausente: senão a rodada quebraria para sempre.
const kind = (v) => (v === null ? 'null' : Array.isArray(v) ? 'array' : typeof v);
const read = (f, d) => { try { const v = JSON.parse(readFileSync(join(dispatchDir(), f), 'utf8')); return d === null || kind(v) === kind(d) ? v : d; } catch { return d; } };
const write = (f, v) => { mkdirSync(dispatchDir(), { recursive: true }); const p = join(dispatchDir(), f), tmp = `${p}.${process.pid}.tmp`; writeFileSync(tmp, JSON.stringify(v, null, 1) + '\n'); renameSync(tmp, p); };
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
export const loadAlerts = () => read('alerts.json', {});
export const saveAlerts = (v) => write('alerts.json', v);
// A tarefa retida volta a valer quando o card muda de coluna ou de head, ou some do quadro.
export function heldTasks(stuck, cards = []) {
  const keep = {};
  for (const [key, e] of Object.entries(stuck && typeof stuck === 'object' ? stuck : {})) {
    const c = cards.find((x) => x.n === e?.card); if (!c || c.column !== e.column || (c.head || null) !== (e.head || null)) continue;
    keep[key] = e;
  }
  return { keep, held: Object.keys(keep).filter((k) => keep[k].held) };
}
const journal = (e) => { mkdirSync(dispatchDir(), { recursive: true }); appendFileSync(join(dispatchDir(), 'journal.jsonl'), JSON.stringify(e) + '\n'); };
// Uma linha cortada (queda no meio da escrita) não apaga as outras.
export function readJournal() { let raw = ''; try { raw = readFileSync(join(dispatchDir(), 'journal.jsonl'), 'utf8'); } catch {} return raw.split('\n').flatMap((l) => { try { return l ? [JSON.parse(l)] : []; } catch { return []; } }); }
const actionId = (a) => createHash('sha256').update(JSON.stringify(a)).digest('hex').slice(0, 12);

// No boot: o que ficou só com intent (o supervisor caiu no meio) é marcado abandoned. A tarefa já está em tasks.json: não reenvia.
export function reconcile(now) {
  const open = new Map();
  for (const e of readJournal()) { if (e.phase === 'intent') open.set(e.id, e); else open.delete(e.id); }
  // Linha cortada no fim (queda no meio da escrita): a próxima começa noutra linha, senão as duas se perdem.
  const f = join(dispatchDir(), 'journal.jsonl'); if (existsSync(f) && !/(^|\n)$/.test(readFileSync(f, 'utf8'))) appendFileSync(f, '\n');
  for (const e of open.values()) journal({ t: now, id: e.id, phase: 'abandoned', action: e.action });
  return [...open.values()].map((e) => e.action);
}

// Lease da tarefa: atribuída há mais de taskLeaseMin, com o papel fora de "working" e sem entrega → sai de tasks.json (reenvio).
function expireTasks(tasks, sessions, now, { taskLeaseMin = 120, delivered = () => false } = {}) {
  const out = { ...tasks };
  for (const [role, t] of Object.entries(tasks)) if (now - t.at > taskLeaseMin * 60000 && sessions[role]?.state !== 'working' && !delivered(role, t)) delete out[role];
  return out;
}

// notify(event): { to: 'kevin'|'author', action, entry } (falha repetida). after({ g, actions, now, cooling }): depois das ações (time parado).
export async function round({ gather, exec, now = Date.now(), cfg = {}, notify = () => {}, after = () => {} }) {
  const g = await gather();
  // A gravação é sempre sobre o que está no disco: uma ação (retire, unstick) tira a tarefa de um papel no meio da rodada, e a cópia de
  // antes, gravada pelo turno seguinte, a trazia de volta.
  const tasks = expireTasks(loadTasks(), g.sessions || {}, now, cfg); if (JSON.stringify(tasks) !== JSON.stringify(loadTasks())) saveTasks(tasks);
  let failures = F.prune(loadFailures(), now); const cooling = F.coolingRoles(failures, now);
  const hold = heldTasks(loadStuck(), g.cards || []); if (JSON.stringify(hold.keep) !== JSON.stringify(loadStuck())) saveStuck(hold.keep);
  const sessions = Object.fromEntries(Object.entries(g.sessions || {}).map(([r, s]) => [r, { ...s, ...(tasks[r] ? { task: { key: tasks[r].key } } : {}) }]));
  const judged = [...new Set([...loadJudged(), ...Object.keys(loadJudging())])];
  const actions = decide({ ...g, sessions, judged, cooling, heldTasks: hold.held, maxConcurrent: cfg.maxConcurrent ?? g.maxConcurrent ?? 1, offline: cfg.offline ?? g.offline ?? 'byUrgency' }).filter((a) => !F.waiting(failures, a, now));
  const done = [], skipped = [];
  for (const a of actions) {
    const id = actionId({ a, round: Math.floor(now / 1000) });
    journal({ t: now, id, phase: 'intent', action: a });
    const prev = loadTasks()[a.to];
    if (a.type === 'turn' && a.task) saveTasks({ ...loadTasks(), [a.to]: { key: a.task.key, kind: a.task.kind, n: a.task.n, at: now } });
    if (a.type === 'judge') saveJudging({ ...loadJudging(), [a.ref]: { at: now, state: 'running' } });
    try { const r = await exec(a, g); journal({ t: now, id, phase: 'done', action: a, result: r ?? null }); done.push(a); if (F.sigOf(a) in failures) { failures = F.pass(failures, a); saveFailures(failures); } }
    catch (e) {
      journal({ t: now, id, phase: 'failed', action: a, error: String(e?.message || e).slice(0, 300) }); skipped.push(a);
      // Validação R23: o turno não abriu; a tarefa volta ao que era (senão ficava presa até o lease vencer).
      if (a.type === 'turn' && a.task) { const t = { ...loadTasks() }; if (prev) t[a.to] = prev; else delete t[a.to]; saveTasks(t); }
      const f = F.fail(failures, a, String(e?.message || e), now, { soft: !!e?.soft }); failures = f.store; saveFailures(failures);
      if (f.tell) notify({ to: f.tell, action: a, entry: f.entry });
    }
  }
  after({ g, actions, now, cooling });
  return { actions, done, skipped };
}

// Cópia fixada (S5/C6): o laço roda de $FSD_STATE/dispatch/code/<sha>/team, nunca do checkout vivo. Um PR mesclado só muda o
// supervisor quando alguém fixa a cópia nova (fsd-dispatch pin) e religa o laço.
const PIN = ['bin', 'contracts', 'agents.json', 'claude-settings.json', 'redirects.json', 'judge-prompt.md', 'setup/stub-claude'];
export function pinCode(sha, teamDir) {
  if (!/^[0-9a-f]{7,40}$/.test(sha)) throw new Error(`sha inválido: ${sha}`);
  const dst = join(dispatchDir(), 'code', sha, 'team');
  for (const p of PIN) if (existsSync(join(teamDir, p))) cpSync(join(teamDir, p), join(dst, p), { recursive: true });
  write('current.json', { sha, path: dst, at: Date.now() });
  return dst;
}
export const currentPin = () => read('current.json', null);
export function runningPinned(scriptPath) {
  const cur = currentPin(); if (!cur) return false;
  try { return realpathSync(scriptPath).startsWith(realpathSync(cur.path) + '/'); } catch { return false; }
}
export const listPins = () => { try { return readdirSync(join(dispatchDir(), 'code')); } catch { return []; } };
export const _dir = dirname;
