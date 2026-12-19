// fsd-failures.mjs — the same action failing again and again (SPEC 1.3 of the native migration). Pure; the loop keeps it in failures.json.
//   sigOf(a)                        the signature: type, target and task or PR
//   fail(store, a, error, now, o)   { store, tell: 'kevin'|'author'|null, entry }   o.soft = refusal (only Kevin is told)
//   pass(store, a)                  store without the signature (it worked)
//   waiting(store, a, now)          true = still in the interval between two attempts
//   coolingRoles(store, now)        { <role>: <until> } of the waiting turns: they do not count as busy and get no turn
//   prune(store, now)               forgets what has not failed for a day
const MIN = 60000;
export const TELL_KEVIN = 3,
  TELL_AUTHOR = 10;
/**
 * Minutes to wait before retrying after the 1st, 2nd… failure (the 1st retries on the next round); the last one applies
 * to the rest.
 */
export const BACKOFF = [0, 1, 2, 4, 8, 16, 30]; // minutes after the 1st, 2nd… failure (the 1st retries on the next round); the last one applies to the rest
const ROLE_ACTIONS = ['turn', 'endofday', 'retire', 'unstick'];
export const sigOf = (a) => [a.type, a.to ?? a.n ?? a.ref ?? '', a.task?.key ?? a.column ?? ''].join('|');
const clean = (s) => (s && typeof s === 'object' && !Array.isArray(s) ? s : {});
/**
 * Records one more failure of an action and decides who is told. Pure: returns a new store.
 * Kevin is told at the {@link TELL_KEVIN}th failure and the author at the {@link TELL_AUTHOR}th (or at the
 * {@link TELL_KEVIN}th when the one failing is Kevin, who has no way to receive the notice). A soft failure tells only Kevin.
 * @param {Record<string, object> | null | undefined} store The failures by signature ({@link sigOf}).
 * @param {{ type: string, to?: string, n?: number, ref?: string, task?: { key?: string }, column?: string }} a The action that failed.
 * @param {unknown} error The error; kept as text, cut at 300 characters.
 * @param {number} now The time in milliseconds.
 * @param {{ soft?: boolean }} [options] `soft`: a refusal rather than an error (only Kevin is told).
 * @returns {{ store: Record<string, object>, entry: { n: number, first: number, last: number, retryAt: number, error: string, type: string, role?: string, soft?: boolean }, tell: 'kevin' | 'author' | null }}
 *   The new store, the action's entry (count, first and last failure, when to retry) and who to tell now (`null`: nobody).
 */
export function fail(store, a, error, now, { soft = false } = {}) {
  const s = clean(store),
    k = sigOf(a),
    p = clean(s[k]),
    n = (Number(p.n) || 0) + 1;
  const entry = {
    n,
    first: p.first ?? now,
    last: now,
    retryAt: now + BACKOFF[Math.min(n, BACKOFF.length) - 1] * MIN,
    error: String(error ?? '').slice(0, 300),
    type: a.type,
    ...(ROLE_ACTIONS.includes(a.type) ? { role: a.to } : {}),
    ...(soft ? { soft: true } : {}),
  };
  const author = !soft && (n === TELL_AUTHOR || (n === TELL_KEVIN && a.to === 'kevin')); // the one failing is Kevin: he has no way to receive the notice
  return { store: { ...s, [k]: entry }, entry, tell: author ? 'author' : n === TELL_KEVIN ? 'kevin' : null };
}
export function pass(store, a) {
  const s = { ...clean(store) };
  delete s[sigOf(a)];
  return s;
}
export const waiting = (store, a, now) => (Number(clean(clean(store)[sigOf(a)]).retryAt) || 0) > now;
export function coolingRoles(store, now) {
  const out = {};
  for (const e of Object.values(clean(store))) {
    if (e?.role && Number(e.retryAt) > now) {
      out[e.role] = Math.max(out[e.role] || 0, Number(e.retryAt));
    }
  }
  return out;
}
export const prune = (store, now) =>
  Object.fromEntries(Object.entries(clean(store)).filter(([, e]) => Number(e?.last) > now - 24 * 60 * MIN));
