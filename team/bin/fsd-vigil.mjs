// fsd-vigil.mjs — stuck turn and stalled team (SPEC 1.2 and 1.4 of the native migration). Pure: time, hook state and tools come in as
// parameters. fsd-dispatch reads the files; the unstick action stops the session.
//   turnStuck({ hook, tools, signalAt, firstSeen, now, cfg })   null (alive) | { why, quietMin }
//   teamStall({ cards, sessions, actions, frozen, cooling, mem, now, cfg })   { mem, line } (line = the notice, or '')
//   cardStalls({ cards, now, cardMin })         [{ key, sig, line }] in the seenNew format
import { COLUMNS } from './fsd-stages.mjs';

const MIN = 60000,
  SKEW = 5 * MIN;
const ms = (x) => {
  const v = typeof x === 'number' ? x : Date.parse(x ?? '');
  return Number.isFinite(v) ? v : null;
};
const min = (x) => Math.floor(x / MIN);

/**
 * Tells whether a role's turn is stuck. Signal = the newest among hook, tools and statusline. A time in the future (clock
 * changed) does not count: otherwise the role would never be seen as stuck again. With no hook time, the first time the
 * turn was seen applies. A Bash call is given its own timeout plus `toolGraceMin`; other tools get `toolDefaultMin`; with
 * no tool running, `silentMin`.
 * @param {{ hook?: { at?: string | number } | null, tools?: Array<{ tool?: string, started: string | number, timeoutMs?: number }>, signalAt?: string | number | null, firstSeen?: string | number | null, now: number, cfg: { silentMin: number, toolGraceMin: number, toolDefaultMin: number } }} input
 *   `hook`: the hook state · `tools`: the tools running · `signalAt`: the last statusline signal · `firstSeen`: when the
 *   turn was first seen · `now`: the time in milliseconds · `cfg`: `timing.turn`.
 * @returns {{ why: string, quietMin: number } | null} `null` while the turn is alive or there is no signal at all;
 *   otherwise why (`tool <names> never ended` or `no signal`) and how many minutes it has been quiet.
 */
export function turnStuck({ hook, tools = [], signalAt = null, firstSeen = null, now, cfg }) {
  const list = (Array.isArray(tools) ? tools : []).filter(
    (t) => t && ms(t.started) !== null && ms(t.started) <= now + SKEW,
  );
  const ok = (t) => t !== null && t <= now + SKEW;
  // firstSeen only applies without the hook time: it is 'now' on the first round and would hide a turn that was born stuck.
  const signal = Math.max(
    ...[ok(ms(hook?.at)) ? ms(hook?.at) : ms(firstSeen), ms(signalAt), ...list.map((t) => ms(t.started))].filter(ok),
    -Infinity,
  );
  if (!Number.isFinite(signal)) {
    return null;
  }
  const bash = list.filter((t) => t.tool === 'Bash'),
    other = list.filter((t) => t.tool !== 'Bash');
  if (bash.some((t) => now < ms(t.started) + (Number(t.timeoutMs) || 0) + Number(cfg.toolGraceMin) * MIN)) {
    return null;
  }
  const allowed = Number(other.length ? cfg.toolDefaultMin : cfg.silentMin) * MIN,
    quiet = Math.max(0, now - signal);
  if (quiet <= allowed) {
    return null;
  }
  const names = [...new Set(list.map((t) => String(t.tool || '?')))].join(', ');
  return { why: names ? `tool ${names} never ended` : 'no signal', quietMin: min(quiet) };
}

const OPEN = Object.keys(COLUMNS).filter((k) => k !== 'backlog' && k !== 'done');
/**
 * Detects a stalled team: there is open work, nobody is working and the supervisor has nothing to do. After `stallMin`, a
 * notice with the top card. The same board (cards, columns and heads) only notifies again after `repeatMin`: Kevin already
 * knows, and each notice costs him a turn. Blocked cards and cards owned only by roles the author stopped do not count.
 * @param {{ cards?: Array<{ n: number, column: string, blocked?: boolean, head?: string }>, sessions?: Record<string, { state?: string }>, actions?: Array<{ type: string }>, frozen?: boolean, cooling?: Record<string, number>, stopped?: string[], mem?: { idleSince?: string | number | null, sig?: string, toldAt?: string | number }, now: number, cfg: { stallMin: number, repeatMin: number } }} input
 *   `cards`: the board cards · `sessions`: each role's session state · `actions`: the supervisor's actions this round ·
 *   `frozen`: the team is paused · `cooling`: roles waiting to retry a failure · `stopped`: roles the author stopped ·
 *   `mem`: the previous memory · `now`: the time in milliseconds · `cfg`: the stall timings in minutes.
 * @returns {{ mem: { idleSince: string | number | null, sig?: string, toldAt?: string | number }, line: string }} The new
 *   memory to keep and the notice, or `''` when there is nothing to tell.
 */
export function teamStall({
  cards = [],
  sessions = {},
  actions = [],
  frozen = false,
  cooling = {},
  stopped = [],
  mem = {},
  now,
  cfg,
}) {
  // A card owned only by roles the author stopped waits for the author; it is not the team that stalled.
  const open = cards.filter(
    (c) => OPEN.includes(c.column) && !c.blocked && !COLUMNS[c.column].who.every((r) => stopped.includes(r)),
  );
  const busy =
    Object.values(sessions).some((s) => s.state === 'working') ||
    actions.some((a) => a.type !== 'hold' && a.type !== 'inbox') ||
    Object.keys(cooling).length > 0;
  if (frozen || busy || !open.length) {
    return { mem: { ...mem, idleSince: null }, line: '' };
  }
  const idleSince = ms(mem.idleSince) ?? now,
    sig = open
      .map((c) => `${c.n}:${c.column}:${c.head || ''}`)
      .sort()
      .join(' ');
  const next = { ...mem, idleSince };
  if (now - idleSince < Number(cfg.stallMin) * MIN) {
    return { mem: next, line: '' };
  }
  if (mem.sig === sig && now - (ms(mem.toldAt) ?? -Infinity) < Number(cfg.repeatMin) * MIN) {
    return { mem: next, line: '' };
  }
  const c = open[0];
  return {
    mem: { ...next, sig, toldAt: now },
    line: `team stalled for ${min(now - idleSince)} min with ${open.length} open card(s): #${c.n} in ${COLUMNS[c.column].base} (${COLUMNS[c.column].who.join(', ')}) and the supervisor has no task to give. See what it needs to move.`,
  };
}
/**
 * Lists the open cards that have not moved for `cardMin` minutes (blocked cards and cards without a move time are skipped).
 * @param {{ cards?: Array<{ n: number, column: string, blocked?: boolean, movedAt?: string | number }>, now: number, cardMin: number }} input
 *   `cards`: the board cards · `now`: the time in milliseconds · `cardMin`: minutes without moving.
 * @returns {Array<{ key: string, sig: string, line: string }>} One entry per stalled card in the seenNew format: `key`
 *   `card:#<n>`, `sig` column and move time (the notice repeats only when it changes), `line` the notice.
 */
export function cardStalls({ cards = [], now, cardMin }) {
  return cards
    .filter(
      (c) =>
        OPEN.includes(c.column) && !c.blocked && ms(c.movedAt) !== null && now - ms(c.movedAt) >= Number(cardMin) * MIN,
    )
    .map((c) => ({
      key: `card:#${c.n}`,
      sig: `${c.column}@${new Date(ms(c.movedAt)).toISOString()}`,
      line: `stalled: #${c.n} in ${COLUMNS[c.column].base} for ${min(now - ms(c.movedAt))} min, owner: ${COLUMNS[c.column].who.join('/')}`,
    }));
}
