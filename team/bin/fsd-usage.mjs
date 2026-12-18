#!/usr/bin/env node
// fsd-usage — the team account's usage (5h and weekly) without spending model tokens (#193). Usage comes from the sessions' statusline; the
// supervisor applies the PAUSE every round (apply).
//   fsd-usage.mjs refresh   applies the usage PAUSE now from the team cache and shows it
//   fsd-usage.mjs status    shows the team cache
//   fsd-usage.mjs statusline     statusLine of the native session: writes the JSON's rate_limits to the role's cache (supervisor budgetOk)
//   fsd-usage.mjs stop-failure   StopFailure hook (matcher rate_limit): the account hit the limit → usage PAUSE right away (reactive
//                                brake).
//   fsd-usage.mjs resume [--force]   the author resumes the team (fsd-resume): deletes PAUSE and PAUSE.usage. With usage still over the
//                                limit, refuses without --force; with --force, the window stays released until it resets (PAUSE.usage-ack).
// Cache: usage.json in each role's folder. Tests: FSD_USAGE_NOW=<ms> (clock).
// PAUSE.usage marks the usage pause. Author's decision (2026-12-10): the usage pause does NOT lift by itself. The window resetting, usage
// dropping or time passing do not resume the team; only the author resumes it, with fsd-resume (resume below).
import { readFileSync, writeFileSync, existsSync, rmSync, renameSync, realpathSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stateDir, stateRoot, roleStateDir, pausePath, AGENTS, CFG, clock, ghw, shareMode } from './fsd-lib.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const now = () => Number(process.env.FSD_USAGE_NOW) || clock();
// Validation R12: PAUSE and PAUSE.usage are the team's (in native, at the state root); the rest lives in the caller's state.
const P = (n) => (n === 'PAUSE' || n === 'PAUSE.usage' ? pausePath(n) : join(stateDir(), n));
const read = (f) => {
  try {
    return JSON.parse(readFileSync(f, 'utf8'));
  } catch {
    return null;
  }
};
/**
 * Reads the usage configuration from agents.json (`claude_common.usage`).
 * @returns {{ stopPct: number }} The configuration; `stopPct` is the usage (%) in any window from which the team pauses.
 * @throws {Error} When agents.json has no positive `claude_common.usage.stopPct`.
 */
export function usageConfig() {
  const u = read(join(HERE, '..', 'agents.json'))?.claude_common?.usage;
  if (!(u?.stopPct > 0)) {
    throw new Error('agents.json → claude_common.usage has no stopPct');
  }
  return u;
}
export const readCache = () => read(P('usage.json'));
/**
 * Finds the highest usage, between the 5h and weekly windows, that reached the limit.
 * @param {{ five_hour?: { utilization: number }, seven_day?: { utilization: number } } | null | undefined} cache The usage cache.
 * @param {number} stopPct The limit in percent.
 * @returns {{ pct: number, window: 'five_hour' | 'seven_day' } | null} The worst window at or over `stopPct`, or `null` when
 *   none is (or there is no cache).
 */
export function over(cache, stopPct) {
  let worst = null;
  for (const w of ['five_hour', 'seven_day']) {
    const p = Number(cache?.[w]?.utilization);
    if (p >= stopPct && (!worst || p > worst.pct)) {
      worst = { pct: p, window: w };
    }
  }
  return worst;
}
/**
 * Converts the time a window resets to milliseconds. Accepts epoch seconds (statusline), epoch milliseconds or an ISO date
 * (endpoint); a number below 1e11 is taken as seconds.
 * @param {number | string | null | undefined} v The reset time.
 * @returns {number | null} Epoch milliseconds, or `null` when missing, not positive or unreadable.
 */
export function resetMs(v) {
  if (v == null || v === '') {
    return null;
  }
  const n = Number(v);
  if (Number.isFinite(n)) {
    return n <= 0 ? null : n < 1e11 ? n * 1000 : n;
  }
  const t = Date.parse(v);
  return Number.isFinite(t) ? t : null;
}
export const WINDOW_MS = { five_hour: 5 * 3600000, seven_day: 7 * 24 * 3600000 };
// Author's release (resume --force): { window, resets_at, at }. Holds until the released window resets; then it is deleted.
function ack(cache) {
  const f = P('PAUSE.usage-ack'),
    a = read(f);
  if (!a) {
    return null;
  }
  const until = resetMs(a.resets_at) ?? Number(a.at || 0) + WINDOW_MS.seven_day;
  if (now() >= until) {
    rmSync(f, { force: true });
    return null;
  }
  return a;
}
// What holds the team: the windows over the limit the author did not release (resume --force). Same shape as over().
/**
 * Windows over the limit that the author did not release with `resume --force`.
 * @param {object|null} cache team usage (teamCache)
 * @param {number} stopPct limit in %
 * @returns {{pct:number,window:string}|null} the worst window holding the team, or null
 */
export function blocking(cache, stopPct) {
  const free = ack(cache)?.windows || [];
  const rest = { ...cache };
  for (const w of free) {
    rest[w] = undefined;
  }
  return over(rest, stopPct);
}
// Returns 'paused' (turned on now) or null. Never turns off: resuming belongs to the author alone (resume).
/**
 * Turns the usage PAUSE on; never turns it off (only the author, with resume).
 * @param {object|null} cache team usage (teamCache)
 * @param {{stopPct:number}} cfg claude_common.usage
 * @returns {'paused'|null} 'paused' when it turned on now
 */
export function apply(cache, cfg) {
  const hit = blocking(cache, cfg.stopPct),
    mark = P('PAUSE.usage');
  if (hit) {
    if (existsSync(mark)) {
      return null;
    }
    pauseFor(
      { window: hit.window, resets_at: cache[hit.window].resets_at || null, pct: hit.pct },
      `Team account usage at ${hit.pct}% on the ${hit.window === 'five_hour' ? '5h' : 'weekly'} window (limit ${cfg.stopPct}%)`,
    );
    return 'paused';
  }
  return null;
}
// The author resumes the team (fsd-resume). Deletes PAUSE and PAUSE.usage, including a hand-made PAUSE: resuming is the author's call.
// With usage still over the limit: refuses without force; with force, releases that window until it resets (otherwise the next round would pause again).
// Returns { ok, why }.
/**
 * The author resumes the team (fsd-resume): deletes PAUSE and PAUSE.usage.
 * @param {object|null} cache team usage (teamCache)
 * @param {{stopPct:number}} cfg claude_common.usage
 * @param {{force?:boolean}} [opts] force resumes with usage still over the limit
 * @returns {{ok:boolean,why:string}} result and message
 */
export function resume(cache, cfg, { force = false } = {}) {
  const hit = blocking(cache, cfg.stopPct);
  if (hit && !force) {
    return {
      ok: false,
      why: `account usage is still at ${Math.round(hit.pct)}% on the ${hit.window === 'five_hour' ? '5h' : 'weekly'} window (limit ${cfg.stopPct}%): the team would pause again. Use --force to resume anyway.`,
    };
  }
  if (hit) {
    // Releases every window over the limit now; the ack holds until the latest of them resets.
    const windows = ['five_hour', 'seven_day'].filter((w) => Number(cache?.[w]?.utilization) >= cfg.stopPct);
    const until = Math.max(...windows.map((w) => resetMs(cache[w].resets_at) ?? now() + WINDOW_MS[w]));
    writeFileSync(P('PAUSE.usage-ack'), JSON.stringify({ windows, resets_at: until, at: now() }));
  }
  const was = existsSync(P('PAUSE')) || existsSync(P('PAUSE.usage'));
  rmSync(P('PAUSE'), { force: true });
  rmSync(P('PAUSE.usage'), { force: true });
  ghw(
    [
      'issue',
      'comment',
      String(CFG.alert?.issue || 147),
      '--body',
      `Team resumed by the author (fsd-resume${hit ? ' --force, usage still over the limit' : ''}).`,
    ],
    {
      allowFail: true,
    },
  );
  return { ok: true, why: was ? 'team resumed: PAUSE deleted' : 'the team was not in PAUSE' };
}
// Usage pause: creates PAUSE only if there was none (own says this script made it), writes PAUSE.usage and comments on #147.
function pauseFor(info, why) {
  const pause = P('PAUSE'),
    mark = P('PAUSE.usage');
  const own = !existsSync(pause);
  if (own) {
    writeFileSync(pause, `usage ${info.window} ${info.pct ?? ''}%\n`);
  }
  writeFileSync(mark, JSON.stringify({ ...info, own, at: now() }));
  ghw(
    [
      'issue',
      'comment',
      String(CFG.alert?.issue || 147),
      '--body',
      `${why}: ${own ? 'PAUSE created' : 'PAUSE was already on (kept as is)'}, agents wrap up and stop. The team stays paused until the author resumes it (fsd-resume), even after the window resets.`,
    ],
    { allowFail: true },
  );
}
// Reactive brake (StopFailure hook with matcher rate_limit): the account already hit the limit. Like every usage pause, only the author resumes.
/**
 * Reactive brake (StopFailure rate_limit): pauses the team right away.
 * @param {{stopPct:number}} [cfg] claude_common.usage
 * @returns {boolean} true when it paused or requested the pause
 */
export function stopFailure(cfg = usageConfig()) {
  // Validation R12: in the native team the role session cannot write the root; it requests the pause in its own folder and the supervisor applies it.
  const role = process.env.FSD_AGENT;
  if (stateRoot() && process.env.FSD_RUNNER === 'session' && AGENTS.includes(role)) {
    writeFileSync(join(roleStateDir(role), 'PAUSE.request'), `${new Date(now()).toISOString()}\n`);
    return true;
  }
  if (existsSync(P('PAUSE.usage'))) {
    return false;
  }
  pauseFor(
    { window: 'reactive', resets_at: null, pct: null },
    'The team account hit its usage limit (StopFailure rate_limit)',
  );
  return true;
}
/**
 * Converts the statusline JSON of a session into the usage cache format (utilization = used_percentage). budgetOk: the
 * usage endpoint refuses the team token (#214), but each session's statusline gets the account's rate_limits (T0.2.1); the
 * role's statusline writes this to its folder and the supervisor reads the freshest among the roles ({@link teamCache}).
 * @param {{ rate_limits?: { five_hour?: { used_percentage?: number, resets_at?: number | string }, seven_day?: { used_percentage?: number, resets_at?: number | string } } } | null | undefined} j
 *   The statusline input of the session.
 * @param {number} [t] The reading time in milliseconds (default: now).
 * @returns {{ fetchedAt: number, source: 'statusline', five_hour?: { utilization: number, resets_at: number | string | null }, seven_day?: { utilization: number, resets_at: number | string | null } } | null}
 *   The cache, or `null` when the input has no usable window.
 */
export function fromStatusline(j, t = now()) {
  const rl = j?.rate_limits;
  if (!rl) {
    return null;
  }
  const w = (x) =>
    x && Number.isFinite(Number(x.used_percentage))
      ? { utilization: Number(x.used_percentage), resets_at: x.resets_at ?? null }
      : undefined;
  const c = { fetchedAt: t, source: 'statusline', five_hour: w(rl.five_hour), seven_day: w(rl.seven_day) };
  return c.five_hour || c.seven_day ? c : null;
}
/**
 * Picks the team's usage: the freshest cache among the caller's and each role's `usage.json`. A window that already reset
 * does not count; without a reset time, a window lasts its length from the reading, so an old reading does not hold the
 * team forever.
 * @param {string[]} [roles] The roles whose caches are read (default: every agent); only read when there is a state root.
 * @param {number} [t] The current time in milliseconds (default: now).
 * @returns {{ fetchedAt: number, five_hour?: object, seven_day?: object } | null} The freshest cache with at least one live
 *   window, or `null` when there is none.
 */
export function teamCache(roles = AGENTS, t = now()) {
  const all = [readCache(), ...(stateRoot() ? roles.map((r) => read(join(roleStateDir(r), 'usage.json'))) : [])];
  // A window that already reset does not count. Without a time, it lasts its length from the reading: an old reading does not hold the team forever.
  const live = (x, w, at) => (x && (resetMs(x.resets_at) ?? Number(at) + WINDOW_MS[w]) > t ? x : undefined);
  let best = null;
  for (const c of all) {
    if (!c?.fetchedAt) {
      continue;
    }
    const k = {
      fetchedAt: c.fetchedAt,
      five_hour: live(c.five_hour, 'five_hour', c.fetchedAt),
      seven_day: live(c.seven_day, 'seven_day', c.fetchedAt),
    };
    if ((k.five_hour || k.seven_day) && (!best || k.fetchedAt > best.fetchedAt)) {
      best = k;
    }
  }
  return best;
}
/**
 * The statusLine of a native session: writes the session's rate_limits to the role's `usage.json` (cache format) and its
 * accumulated cost to `cost.json` (T6.3.4, read by fsd-cost). Write failures are ignored.
 * @param {string} input The statusline JSON that claude sends on stdin.
 * @param {number} [t] The reading time in milliseconds (default: now).
 * @returns {string} The status line to show, e.g. `fsd stuart · 5h 42% · week 10%` (`-` for a window without data).
 */
export function statusline(input, t = now()) {
  let j = null;
  try {
    j = JSON.parse(input);
  } catch {}
  const c = fromStatusline(j, t);
  if (c) {
    const f = P('usage.json');
    try {
      writeFileSync(`${f}.tmp`, JSON.stringify(c), { mode: shareMode(0o600) });
      renameSync(`${f}.tmp`, f);
    } catch {}
  }
  // The session's accumulated cost (T6.3.4): the supervisor derives each turn's cost from it (fsd-cost).
  const usd = Number(j?.cost?.total_cost_usd ?? NaN);
  if (j?.session_id && Number.isFinite(usd)) {
    const f = P('cost.json');
    try {
      writeFileSync(
        `${f}.tmp`,
        JSON.stringify({
          t,
          session: j.session_id,
          model: j.model?.id ?? null,
          usd,
          ms: Number(j.cost.total_api_duration_ms ?? NaN),
        }),
        { mode: shareMode(0o600) },
      );
      renameSync(`${f}.tmp`, f);
    } catch {}
  }
  const pct = (x) => (x ? `${Math.round(x.utilization)}%` : '-');
  return `fsd ${process.env.FSD_AGENT || ''} · 5h ${pct(c?.five_hour)} · week ${pct(c?.seven_day)}`;
}
if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const cmd = process.argv[2];
  if (cmd === 'refresh' || cmd === 'status' || cmd === 'resume') {
    (await import('./fsd-host.mjs')).relay('fsd-usage.mjs');
  }
  if (cmd === 'refresh') {
    try {
      apply(teamCache(), usageConfig());
      console.log(JSON.stringify(teamCache()));
    } catch (e) {
      console.error(`fsd-usage: ${e.message}`);
      process.exit(2);
    }
  } else if (cmd === 'status') {
    console.log(JSON.stringify(teamCache()));
  } else if (cmd === 'stop-failure') {
    try {
      stopFailure();
    } catch {}
    process.exit(0);
  } // hook: never fails the turn
  else if (cmd === 'resume') {
    try {
      const r = resume(teamCache(), usageConfig(), { force: process.argv.includes('--force') });
      (r.ok ? console.log : console.error)(`fsd-resume: ${r.why}`);
      process.exit(r.ok ? 0 : 1);
    } catch (e) {
      console.error(`fsd-resume: ${e.message}`);
      process.exit(2);
    }
  } else if (cmd === 'statusline') {
    let x = '';
    try {
      x = readFileSync(0, 'utf8');
    } catch {}
    console.log(statusline(x));
    process.exit(0);
  } // never fails
  else {
    console.error('usage: fsd-usage.mjs refresh|status|resume [--force]|stop-failure|statusline');
    process.exit(2);
  }
}
