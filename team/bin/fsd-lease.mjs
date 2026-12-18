// fsd-lease.mjs — waits as leases (F3.4, T3.4.3). With no Monitor waiting, the wait has no live process to prove it still
// holds: it expires by its deadline (until). $FSD_STATE/leases/<agent>.json, one active wait per agent (the new one replaces the old).
//   take(agent, { for, what, ref, min })   records it (default min: timing.waits.expireMin)
//   cond = { pr, on, head? } (fsd-triggers): the supervisor checks it, releases the lease and wakes whoever waits
//   release(agent) · list(now)             list deletes the expired ones, the unreadable ones and those named outside agents.json
//   impasses(leases, { now, activityOf, cycleMin, stallMin })   findDeadlocks over the leases → for decide():
//                                          DEADLOCK becomes { ref, key } in state.deadlocks (the judge); STALLED comes back apart (notice to Kevin)
import { readdirSync, readFileSync, writeFileSync, mkdirSync, renameSync, unlinkSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { AGENTS, stateDir, stateRoot, roleStateDir, shareMode, findDeadlocks } from './fsd-lib.mjs';
import { timing } from './fsd-timing.mjs';
import { validCond, CONDITIONS } from './fsd-triggers.mjs';

/**
 * Validation R1: in the native team each role's lease is in its own folder, and the supervisor reads them all (list)
 * through the group ACL.
 *
 * @param {string} [agent] The agent (the stateDir() folder without one).
 * @returns {string} The leases folder.
 */
export const leaseDir = (agent) => join(agent ? roleStateDir(agent) : stateDir(), 'leases');
const file = (a) => {
  if (!AGENTS.includes(a)) {
    throw new Error(`unknown agent: ${a}`);
  }
  return join(leaseDir(a), `${a}.json`);
};
/**
 * Records the agent's wait (it replaces the previous one).
 *
 * @param {string} agent Who waits.
 * @param {{ for: string, what?: string, ref?: string | null, min?: number, cond?: any, now?: number }} wait for: the
 *   teammate waited on; what: what for; ref: #N; min: minutes to the deadline; cond: a fsd-triggers condition; now: ms.
 * @returns {any} The lease written.
 * @throws {Error} When `for` is not a teammate, the ref is not #N or the condition is not valid.
 */
export function take(agent, { for: who, what, ref, min, cond, now = Date.now() }) {
  if (!AGENTS.includes(who) || who === agent) {
    throw new Error(`waiting for whom? ${JSON.stringify(who)} (a teammate from agents.json)`);
  }
  if (ref != null && !/^#\d+$/.test(ref)) {
    throw new Error('ref: #N');
  }
  if (cond !== undefined && !validCond(cond)) {
    throw new Error(`condition: --when ${CONDITIONS.join('|')} with --ref #<PR>`);
  }
  const m = Number(min) > 0 ? Number(min) : Number(timing().waits.expireMin);
  const l = {
    agent,
    for: who,
    what: String(what || '').slice(0, 300),
    ref: ref ?? null,
    ...(cond ? { cond } : {}),
    since: new Date(now).toISOString(),
    until: new Date(now + m * 60000).toISOString(),
  };
  const f = file(agent),
    tmp = `${f}.${process.pid}.tmp`;
  mkdirSync(dirname(f), { recursive: true });
  writeFileSync(tmp, JSON.stringify(l) + '\n', { mode: shareMode(0o644) });
  renameSync(tmp, f);
  return l;
}
export function release(agent) {
  try {
    unlinkSync(file(agent));
    return true;
  } catch {
    return false;
  }
}
/**
 * The active waits; deletes the expired ones, the unreadable ones and those named outside agents.json.
 *
 * @param {number} [now] Now, in ms.
 * @returns {any[]} The leases.
 */
export function list(now = Date.now()) {
  // With the root, one file per role in its folder (a name the role gives another file there does not count); without it, the usual folder.
  let paths = [];
  if (stateRoot()) {
    paths = AGENTS.map((a) => file(a)).filter((f) => existsSync(f));
  } else {
    try {
      paths = readdirSync(leaseDir())
        .filter((f) => f.endsWith('.json'))
        .map((f) => join(leaseDir(), f));
    } catch {
      return [];
    }
  }
  const out = [];
  for (const p of paths.sort()) {
    const agent = p.split('/').pop().slice(0, -5);
    let l = null;
    try {
      l = JSON.parse(readFileSync(p, 'utf8'));
    } catch {}
    const ok = l && AGENTS.includes(agent) && l.agent === agent && AGENTS.includes(l.for) && Date.parse(l.until) > now;
    if (!ok) {
      try {
        unlinkSync(p);
      } catch {}
      continue;
    }
    out.push(l);
  }
  return out;
}
/**
 * Shifts every wait by the length of a PAUSE (#359): since and until move ms forward, and the deadline goes on from where it was.
 * An unreadable file stays as it is (list discards it).
 * @param {number} ms how much to shift
 * @returns {number} how many waits were shifted
 */
export function shift(ms) {
  if (!(ms > 0)) {
    return 0;
  }
  let paths = [];
  if (stateRoot()) {
    paths = AGENTS.map((a) => file(a)).filter((f) => existsSync(f));
  } else {
    try {
      paths = readdirSync(leaseDir())
        .filter((f) => f.endsWith('.json'))
        .map((f) => join(leaseDir(), f));
    } catch {
      return 0;
    }
  }
  let n = 0;
  for (const p of paths) {
    let l = null;
    try {
      l = JSON.parse(readFileSync(p, 'utf8'));
    } catch {}
    const u = Date.parse(l?.until),
      s0 = Date.parse(l?.since);
    if (!Number.isFinite(u)) {
      continue;
    }
    const next = {
      ...l,
      ...(Number.isFinite(s0) ? { since: new Date(s0 + ms).toISOString() } : {}),
      until: new Date(u + ms).toISOString(),
    };
    const tmp = `${p}.${process.pid}.tmp`;
    writeFileSync(tmp, JSON.stringify(next) + '\n', { mode: shareMode(0o644) });
    renameSync(tmp, p);
    n++;
  }
  return n;
}
export function impasses(
  leases,
  { now, activityOf, cycleMin = Number(timing().deadlock.cycleMin), stallMin = Number(timing().deadlock.stallMin) },
) {
  const f = findDeadlocks(leases, { now, activityOf, cycleMin, stallMin });
  return {
    deadlocks: f.filter((x) => x.kind === 'DEADLOCK').map((x) => ({ ref: x.ref, key: x.key, line: x.line })),
    stalled: f.filter((x) => x.kind !== 'DEADLOCK'),
  };
}
