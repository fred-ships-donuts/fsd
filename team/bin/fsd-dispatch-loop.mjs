// fsd-dispatch-loop.mjs — the supervisor loop (F3.2, T3.2.2). One round: gathers the state (gather), runs decide() and executes (exec), with
// a journal and assigned tasks in $FSD_STATE/dispatch/. Clock, gather and exec are injectable (tests without network or claude).
//   round({ gather, exec, now, cfg })   → { actions, done, skipped }
//   pinCode(sha, from) · runningPinned(path)   the pinned copy of the code in $FSD_STATE/dispatch/code/<sha>/team (C6/S5)
// Guarantees:
//   - the assigned task (tasks.json) is saved BEFORE the call that opens the turn: a supervisor restarted halfway does not resend.
//     If the send was lost, the task lease (cfg.taskLeaseMin) expires without a delivery and decide() sends it again.
//   - the journal (journal.jsonl) records intent and done/failed for each action; on boot, an intent with no end becomes "abandoned" (reconcile).
//   - judge once per ref (judged.json); merge does not repeat in the same round.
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
// Valid JSON of the wrong type (null, text, a list instead of an object) counts as absent: otherwise the round would break forever.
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
// Validation R28: a judge in progress or that failed recently (judging.json: { <ref>: { at, state: 'running'|'failed' } }) is not called
// again; the ref only goes into judged.json when the judge answered (the supervisor reads the result in the next rounds).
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
// Stuck turns per task: { <key>: { n, last, column, role, held } } (SPEC 1.2).
export const loadStuck = () => read('stuck.json', {});
export const saveStuck = (v) => write('stuck.json', v);
export const loadVigil = () => read('vigil.json', {});
export const saveVigil = (v) => write('vigil.json', v);
export const loadConflicts = () => read('conflicts.json', {});
export const saveConflicts = (v) => write('conflicts.json', v);
// Roles stopped by the author (fsd-stop): { <role>: { at } }.
export const loadStopped = () => read('stopped.json', {});
export const saveStopped = (v) => write('stopped.json', v);
export const loadNudges = () => read('nudges.json', {});
export const saveNudges = (v) => write('nudges.json', v);
// #359: { since } while there is a PAUSE (the deadline clock stopped at since); goes away when the PAUSE ends and the deadlines are shifted.
/**
 * The mark of the PAUSE in progress (#359).
 * @returns {{since:number}|null} when it started, or null with no PAUSE
 */
export const loadPauseClock = () => read('pause-clock.json', null);
/**
 * Saves the mark of the PAUSE in progress (#359).
 * @param {{since:number}} v when it started
 * @returns {void}
 */
export const savePauseClock = (v) => write('pause-clock.json', v);
// #359: Jobs that did not fit in the window and were already recorded in the journal ({ <key>: at }); only the first time goes into the journal.
/**
 * The Jobs that did not fit in the window and already went into the journal (#359).
 * @returns {Record<string, number>} Job key → when it went in
 */
export const loadFit = () => read('fit.json', {});
/**
 * Saves the Jobs that did not fit in the window and already went into the journal (#359).
 * @param {Record<string, number>} v Job key → when it went in
 * @returns {void}
 */
export const saveFit = (v) => write('fit.json', v);
export const loadAlerts = () => read('alerts.json', {});
export const saveAlerts = (v) => write('alerts.json', v);
/**
 * The stuck tasks that still apply: a held task applies again when the card changes column or head, or leaves the board.
 * @param {Record<string, any>} stuck The stuck turns per task key (stuck.json).
 * @param {Array<Record<string, any>>} [cards] The board cards of this round.
 * @returns {{ keep: Record<string, any>, held: string[] }} The entries that still apply and the keys still held.
 */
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
/**
 * Reads the journal (journal.jsonl). A cut line (a crash halfway through a write) does not erase the others.
 * @returns {Array<Record<string, any>>} The journal entries, in order.
 */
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

/**
 * On boot: what was left with only an intent (the supervisor crashed halfway) is marked abandoned. The task is already in
 * tasks.json: no resend.
 * @param {number} now Now, in ms.
 * @returns {Array<Record<string, any>>} The actions marked abandoned.
 */
export function reconcile(now) {
  const open = new Map();
  for (const e of readJournal()) {
    if (e.phase === 'intent') {
      open.set(e.id, e);
    } else {
      open.delete(e.id);
    }
  }
  // A cut line at the end (a crash halfway through a write): the next one starts on a new line, otherwise both are lost.
  const f = join(dispatchDir(), 'journal.jsonl');
  if (existsSync(f) && !/(^|\n)$/.test(readFileSync(f, 'utf8'))) {
    appendFileSync(f, '\n');
  }
  for (const e of open.values()) {
    journal({ t: now, id: e.id, phase: 'abandoned', action: e.action });
  }
  return [...open.values()].map((e) => e.action);
}

// Task lease: assigned more than taskLeaseMin ago, with the role not "working" and no delivery → leaves tasks.json (resend).
function expireTasks(tasks, sessions, now, { taskLeaseMin = 120, delivered = () => false } = {}) {
  const out = { ...tasks };
  for (const [role, t] of Object.entries(tasks)) {
    if (now - t.at > taskLeaseMin * 60000 && sessions[role]?.state !== 'working' && !delivered(role, t)) {
      delete out[role];
    }
  }
  return out;
}

// notify(event): { to: 'kevin'|'author', action, entry } (repeated failure). after({ g, actions, now, cooling }): after the actions (team stalled).
// An idle role holding a task with no delivery (the turn ended on an API error, or stopped without finishing): after idleMin the task comes back,
// up to maxNudges times per task; from then on only through the lease. A role waiting for a teammate (active lease) is not nudged.
export function nudgeTasks(tasks, g, now, { delivered = () => false } = {}, nudges = {}) {
  const out = { ...tasks },
    next = {},
    told = [];
  const N = g.nudge || {};
  for (const [role, t] of Object.entries(tasks)) {
    const s = g.sessions?.[role],
      was = nudges?.[role]?.key === t.key ? nudges[role] : null;
    if (was) {
      next[role] = was;
    }
    if (
      !(N.idleMin > 0) ||
      s?.state !== 'idle' ||
      (g.waiting || []).includes(role) ||
      (g.stopped || []).includes(role) ||
      delivered(role, t)
    ) {
      continue;
    }
    // Only with the time the hook saved the idle state: without it (unreadable state) the role may be working, and a new turn would cut it.
    if (!(Number(s.idleAt) > 0)) {
      continue;
    }
    const since = Math.max(Number(t.at) || 0, Number(s.idleAt));
    if (now - since < N.idleMin * 60000) {
      continue;
    }
    const n = (Number(was?.n) || 0) + 1;
    if (n > N.maxNudges) {
      continue;
    }
    delete out[role];
    next[role] = { key: t.key, n };
    told.push({ role, task: t, n, error: s.error || null, last: n === N.maxNudges });
  }
  return { tasks: out, nudges: next, told };
}
/**
 * Deadline clock (#359): during any PAUSE (the author's or a usage one) no deadline runs. On the first round with a PAUSE it saves
 * when the PAUSE started; on the first round without it, it shifts the deadlines by its duration (the task time in tasks.json, which
 * counts the task lease and the nudge, and the roles' waits) and clears the mark. The deadlines go on from where they were.
 * @param {boolean} paused there is a PAUSE in this round
 * @param {number} now now, in ms
 * @param {(ms:number) => void} [shiftLeases] shifts the waits (fsd-lease shift)
 * @returns {number} how much the deadlines were shifted in this round (0 if none)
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
  // The save always works on what is on disk: an action (retire, unstick) takes a task from a role in the middle of the round, and the
  // earlier copy, saved by the next turn, would bring it back.
  // #359: under PAUSE no deadline runs: the task does not expire through the lease and nobody is nudged for being idle.
  const nd = g.paused
    ? { tasks: loadTasks(), nudges: loadNudges(), told: [] }
    : nudgeTasks(expireTasks(loadTasks(), g.sessions || {}, now, cfg), g, now, cfg, loadNudges());
  const tasks = nd.tasks;
  if (JSON.stringify(nd.nudges) !== JSON.stringify(loadNudges())) {
    saveNudges(nd.nudges);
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
  // #359: a Job that does not fit in the window does not open and is not a failure: it goes into the journal once per key (does not fit) and leaves the list.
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
      // #359: the usage when the turn opened; at the end of the turn fsd-cost saves how many window points it spent (pp).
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
      // Validation R23: the turn did not open; the task goes back to what it was (otherwise it stayed stuck until the lease expired).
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

// Pinned copy (S5/C6): the loop runs from $FSD_STATE/dispatch/code/<sha>/team, never from the live checkout. A merged PR only changes
// the supervisor when someone pins the new copy (fsd-dispatch pin) and restarts the loop.
const PIN = [
  'bin',
  'contracts',
  'agents.json',
  'claude-settings.json',
  'redirects.json',
  'judge-prompt.md',
  'setup/stub-claude',
];
/**
 * Copies the code the supervisor runs into $FSD_STATE/dispatch/code/<sha>/team and marks it as the copy in use.
 * @param {string} sha The commit sha (7 to 40 hex characters).
 * @param {string} teamDir The team/ folder to copy from.
 * @returns {string} The path of the pinned copy.
 * @throws {Error} When the sha is not 7 to 40 hex characters.
 */
export function pinCode(sha, teamDir) {
  if (!/^[0-9a-f]{7,40}$/.test(sha)) {
    throw new Error(`invalid sha: ${sha}`);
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
