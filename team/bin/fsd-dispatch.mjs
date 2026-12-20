// fsd-dispatch.mjs — the decision of the session supervisor and messenger (F3.1, T3.1.1). Pure: no file, network, clock or
// process; everything comes in through `state` and goes out as a list of actions. The F3.2 loop executes them (launch, resume, deliver, merge).
//
// state = {
//   now,                                    ms
//   paused,                                 PAUSE on (the only brake; PAUSE.usage counts too)
//   budgetOk,                               quota budget (false = like PAUSE for new turns)
//   maxConcurrent,                          how many agents can be working at the same time (D4: 1, later 2)
//   offline: 'byUrgency'|'wait'|'wake',     D11: message to an agent that is off (default byUrgency: urgent relaunches, normal waits)
//   sessions: { <role>: { state: 'working'|'idle'|'off', id?, task? } }   task = { key } of the task in progress
//   readyMin,                               how many cards to keep in each Ready queue, pulled from the Backlog (0 = does not pull)
//   readyMax,                               teto da Ready for Development: com tantos cards nela (qualquer um, bloqueado ou não), o Backlog não avança, de qualquer size (0 = sem teto)
//   cards[].author  role of the PR author (null = a human, undefined = no PR) · .reviewers  who reviews · .noCard  PR without a card (n = the PR) · .conflict
//   cards: (in board order) [{ n, column, size?: 'S'|'M'|'L', held?, blocked?, unsized?, pr?, head?, reviewedBy?: [role] }]   column = key of COLUMNS; unsized = no size:
//   messages: [{ id, from, to, text, urgent?, quiet? }]                   what is in the outbox, not delivered yet; quiet does not open a turn
//   deadlocks: [{ ref, key }]                                              from findDeadlocks (fsd-lib), no judge yet
//   cooling: { <role>: <until> }           its turn keeps failing (fsd-failures): no turn until then, and it does not take the others' slot
//   stopped: [role]                         stopped by the author (fsd-stop): no turn, no task; the messages wait
//   heldTasks: [key]                        a task that got stuck too many times: nobody gets it until the card changes
//   sessions[r].blown                       the conversation went past the API limit: retire it without asking anything in it
//   sessions[r].stuck = { why, quietMin }   stuck turn (fsd-vigil)
//   judged: [ref]                                                          refs that already went to the judge
//   usage: { five_hour?: { utilization }, seven_day?: { utilization } }    account usage now (teamCache); null = no reading
//   stopPct                                 the usage pause limit (agents.json → claude_common.usage.stopPct)
//   estimates: { <kind>: pp }               expected cost of each Job kind in window points (fsd-cost estimate); null = no sample
//   restartAbove                            above this the guard denies everything except the wrap-up (agents.json → context.restartAbove)
//   usagePause                              the PAUSE is a usage one (PAUSE.usage): each open conversation gets a wrap-up turn
// }
// Actions (in the order the loop executes them):
//   { type: 'inbox', to, ids }                       recipient working: goes to the inbox; the PostToolUse hook delivers
//   { type: 'turn', to, how: 'resume'|'wake', id?, task?, ids }   new turn in the same conversation (idle: stop + --resume <id>;
//                                                    off: relaunches by id or opens a new session). Carries the task and the messages together
//                                                    fresh: true = off with ctx ≥ endOfDayAt: a new conversation, not the full one
//   { type: 'hold', to, ids, why }                   stays in the inbox until the recipient's next turn
//   { type: 'merge', n }                             card in Ready to Merge: the supervisor merges (D2; the gate is mergeGate)
//   { type: 'pull', n, column }                      card from Backlog to Ready: size:S → devReady, M and L → archReady (0 tokens)
//   { type: 'judge', ref }                           deadlock: calls the judge once per ref
//   { type: 'endofday', to } · { type: 'retire', to } end of day: asks for the wrap-up; then retires the conversation (state.endOfDayAt,
//                                                    sessions[r].ctx and sessions[r].eod)
//   { type: 'unstick', to, id, why }                 stuck turn: stops the session and gives the task back (applies under PAUSE)
//   { type: 'skip', to, key, kind, n, why: 'does not fit', est, pct, window }   the Job does not fit in what is left of the window (#359):
//                                                    it does not open, stays in the queue, is not a failure and does not count as an attempt
//   { type: 'endofday', to, why: 'usage' }          usage pause (#359): wrap-up turn (fsd-handoff) for each open conversation
// Rules: PAUSE or budget blown → no new turn (the inbox of whoever is working still receives; the merge waits too).
// maxConcurrent counts who is already working plus the turns opened in this round. Turn priority: fix first
// (Stuart's Changes Requested), then review, then Ready for Development, then architecture, then Backlog triage,
// then loose messages.
// Within each column the position on the board counts, top to bottom (author's decision, 2026-11-25): cards come in that order and the number does not count.
// Stuart takes one card at a time: with a card in Developing or in Changes Requested, Ready for Development does not go out to him.
import { COLUMNS } from './fsd-stages.mjs';

/**
 * The tasks each board column gives: role and the F3.7 contract kind.
 * @type {Record<string, Array<{ role: string, kind: string }>>}
 */
export const TASK_OF = {
  // column → tasks (role and the F3.7 contract kind)
  archReady: [{ role: 'mel', kind: 'architecture' }],
  devReady: [{ role: 'stuart', kind: 'code-delivery' }],
  changes: [{ role: 'stuart', kind: 'fix' }],
  review: [
    { role: 'mel', kind: 'review' },
    { role: 'bob', kind: 'qa' },
  ],
  // Validation R4: a card already in progress (Developing, Architecting) keeps the same task key, so it only comes back after the
  // previous task ended without a delivery (turn over, lease expired, end of day): the card does not stall.
  dev: [{ role: 'stuart', kind: 'code-delivery' }],
  arch: [{ role: 'mel', kind: 'architecture' }],
  // Validation R4 (author's decision): a Backlog card without size: gets a triage turn from Kevin (fsd-issue triage --delivery).
  backlog: [{ role: 'kevin', kind: 'triage' }],
};
const PRIORITY = ['changes', 'review', 'dev', 'devReady', 'arch', 'archReady', 'backlog']; // fix first; finish before starting
// The conflict comes back on the same head: the mark separates its task from the fix already done on that head.
export const taskKey = (card, kind) =>
  `${kind}:#${card.n}${card.head ? `@${card.head}` : ''}${card.conflict ? '!conflito' : ''}`;
/**
 * Who does what on a card: the fix belongs to the PR author; the review, to whoever reviews that author. QA (Bob) needs
 * the acceptance of an issue and a PR that is not his; without that, he reviews.
 * @param {string} col The column key (COLUMNS).
 * @param {Record<string, any>} c The card.
 * @returns {Array<{ role: string, kind: string }>} The tasks of the card in that column.
 */
export function tasksOf(col, c) {
  if (col === 'changes') {
    return c.author === null ? [] : [{ role: c.author || 'stuart', kind: 'fix' }];
  }
  if (col !== 'review') {
    return TASK_OF[col];
  }
  return (c.reviewers || TASK_OF.review.map((t) => t.role)).map((role) => ({
    role,
    kind: role === 'bob' && !c.noCard ? 'qa' : 'review',
  }));
}

/**
 * Does the Job fit in what is left of the window? (#359) It does not fit when usage + estimate ≥ stopPct in some window.
 * No usage reading, no limit or no estimate: it fits (opens as before).
 * @param {object|null|undefined} usage usage now (teamCache)
 * @param {number|null|undefined} est expected cost in pp
 * @param {number|undefined} stopPct limit
 * @returns {{pct:number, window:string}|null} the window where it does not fit, or null when it fits
 */
export function overflow(usage, est, stopPct) {
  if (!usage || !(stopPct > 0) || !Number.isFinite(est)) {
    return null;
  }
  for (const w of ['five_hour', 'seven_day']) {
    const p = Number(usage[w]?.utilization);
    if (usage[w]?.utilization != null && Number.isFinite(p) && p + est >= stopPct) {
      return { pct: p, window: w };
    }
  }
  return null;
}

/**
 * The decision of one supervisor round: from the state (sessions, board, inboxes, PAUSE, usage) to the actions, in the order the loop executes them.
 * @param {Record<string, any>} state the state described at the top of this file
 * @returns {Array<Record<string, any>>} the actions
 */
export function decide(state) {
  /** @type {Record<string, any>} */
  const s = {
    offline: 'byUrgency',
    maxConcurrent: 1,
    sessions: {},
    cards: [],
    messages: [],
    deadlocks: [],
    judged: [],
    cooling: {},
    heldTasks: [],
    stopped: [],
    budgetOk: true,
    estimates: {},
    ...state,
  };
  const out = [];
  const frozen = s.paused || !s.budgetOk;
  const sess = (r) => s.sessions[r] || { state: 'off' };
  const fresh = (se) =>
    se.state === 'off' && (se.restart || (s.endOfDayAt && (se.ctx || 0) >= s.endOfDayAt)) ? { fresh: true } : {};
  let busy = Object.values(s.sessions).filter((x) => x.state === 'working').length;
  const turned = new Set();
  const pendingFor = (r) => s.messages.filter((m) => m.to === r);

  // 0a. Stuck turn: the session is stopped before anything else of it; the task comes back in the next round.
  for (const r of Object.keys(s.sessions).sort()) {
    const se = s.sessions[r];
    if (se.state === 'working' && se.stuck && !s.cooling[r]) {
      out.push({
        type: 'unstick',
        to: r,
        ...(se.id ? { id: se.id } : {}),
        why: se.stuck.why,
        quietMin: se.stuck.quietMin,
      });
      turned.add(r);
    }
  }
  // 0b. Blown context: asking for the wrap-up would spend turns the API refuses; the conversation goes and the task comes back in a new one.
  for (const r of Object.keys(s.sessions).sort()) {
    const se = s.sessions[r];
    if (se.blown && se.state !== 'working' && !s.cooling[r]) {
      out.push({ type: 'retire', to: r, ...(se.id ? { id: se.id } : {}), blown: true });
      turned.add(r);
    }
  }
  // 0. End of day (T3.4.2, D12): an idle session with context ≥ endOfDayAt gets the wrap-up request (applies even under PAUSE: it is
  //    finishing, not starting); once asked (eod) and with the session idle again, the supervisor retires it (retire, 0 tokens).
  //    sessions[r].restart = the role asked for a new conversation (fsd-restart): idle, retire it; off, the next turn already opens another.
  for (const r of Object.keys(s.sessions).sort()) {
    const se = s.sessions[r];
    if (s.cooling[r] || s.stopped.includes(r) || turned.has(r)) {
      continue;
    }
    if (se.eodHold) {
      // #340: above restartAbove the guard denies everything except the wrap-up, so the role can neither go on nor wrap up: the conversation
      // is retired like a blown one (the worktree stays; Kevin knows what is only on disk) and the task comes back in a new conversation.
      if (se.state === 'idle' && s.restartAbove > 0 && (se.ctx || 0) >= s.restartAbove) {
        out.push({ type: 'retire', to: r, ...(se.id ? { id: se.id } : {}), held: true });
        turned.add(r);
      }
      continue;
    } // validation R27: below restartAbove, the wrap-up was already asked 3 times and Kevin was told; the role keeps working
    // #359: usage pause. Every open, idle conversation gets a wrap-up turn (fsd-handoff); then retire retires it.
    // A role that is off (no conversation), stopped by the author (fsd-stop) or with a blown context does not get one. A working role
    // gets the request in its own turn (fsd-context-guard) and, if it asked for a new conversation (fsd-restart), leaves straight through retire.
    if (s.usagePause && se.state === 'idle' && !se.eod && !se.restart && !se.blown) {
      out.push({ type: 'endofday', to: r, ...(se.id ? { id: se.id } : {}), why: 'usage' });
      turned.add(r);
      busy++;
      continue;
    }
    if (!s.endOfDayAt && !se.restart && !s.usagePause) {
      continue;
    }
    if (se.state === 'idle' && (se.eod || se.restart)) {
      out.push({ type: 'retire', to: r, ...(se.id ? { id: se.id } : {}) });
      turned.add(r);
      continue;
    }
    if (se.state === 'idle' && s.endOfDayAt && (se.ctx || 0) >= s.endOfDayAt) {
      out.push({ type: 'endofday', to: r, ...(se.id ? { id: se.id } : {}) });
      turned.add(r);
      busy++;
    }
  }
  // 1. Messages to whoever is working: inbox, at any time (even under PAUSE: the agent is finishing its work).
  for (const r of [...new Set(s.messages.map((m) => m.to))].sort()) {
    if (sess(r).state === 'working' && !turned.has(r)) {
      out.push({ type: 'inbox', to: r, ids: pendingFor(r).map((m) => m.id) });
    }
  }

  // 2. Board tasks, by priority. One turn per role per round; never to whoever is working; never the same task again.
  const stuartBusy = s.cards.some(
    (c) =>
      !c.blocked &&
      (c.column === 'dev' || (c.column === 'changes' && (c.author === undefined || c.author === 'stuart'))),
  );
  const tasks = [];
  for (const col of PRIORITY) {
    for (const c of s.cards.filter((x) => x.column === col && !x.blocked)) {
      for (const t of tasksOf(col, c)) {
        if (col === 'devReady' && stuartBusy) {
          continue;
        } // one card at a time for Stuart
        if (col === 'backlog' && !c.unsized) {
          continue;
        } // already triaged (has size:): stays in the Backlog until the author pulls it
        if (col === 'review' && (c.reviewedBy || []).includes(t.role)) {
          continue;
        } // already reviewed this head
        tasks.push({ role: t.role, kind: t.kind, card: c, key: taskKey(c, t.kind) });
      }
    }
  }
  for (const t of tasks) {
    const se = sess(t.role);
    if (
      turned.has(t.role) ||
      se.state === 'working' ||
      se.task?.key === t.key ||
      s.cooling[t.role] ||
      s.stopped.includes(t.role) ||
      s.heldTasks.includes(t.key)
    ) {
      continue;
    }
    if (frozen || busy >= s.maxConcurrent) {
      continue;
    }
    // #359: the Job only opens if it fits in what is left of the window. It does not fit: stays in the queue (not a failure, not an attempt).
    const est = s.estimates[t.kind] ?? s.estimates['*'] ?? null,
      over = overflow(s.usage, est, s.stopPct);
    if (over) {
      out.push({ type: 'skip', to: t.role, key: t.key, kind: t.kind, n: t.card.n, why: 'does not fit', est, ...over });
      continue;
    }
    const ids = pendingFor(t.role).map((m) => m.id);
    out.push({
      type: 'turn',
      to: t.role,
      how: se.state === 'idle' ? 'resume' : 'wake',
      ...(se.id ? { id: se.id } : {}),
      ...fresh(se),
      task: {
        key: t.key,
        kind: t.kind,
        n: t.card.n,
        ...(t.card.head ? { head: t.card.head } : {}),
        ...(t.card.noCard ? { pr: t.card.pr } : {}),
        ...(t.card.conflict ? { conflict: t.card.pr } : {}),
      },
      ids,
    });
    turned.add(t.role);
    busy++;
  }

  // 3. Messages to whoever is not working and did not get a turn with a task.
  for (const r of [...new Set(s.messages.map((m) => m.to))].sort()) {
    const se = sess(r);
    if (se.state === 'working' || turned.has(r)) {
      continue;
    }
    const list = pendingFor(r),
      ids = list.map((m) => m.id),
      urgent = list.some((m) => m.urgent);
    const wantsTurn = se.state === 'idle' || s.offline === 'wake' || (s.offline === 'byUrgency' && urgent);
    if (s.stopped.includes(r)) {
      out.push({ type: 'hold', to: r, ids, why: 'stopped by the author (fsd-stop)' });
      continue;
    }
    if (list.every((m) => m.quiet)) {
      out.push({ type: 'hold', to: r, ids, why: 'no rush: goes on the next turn' });
      continue;
    }
    if (s.cooling[r]) {
      out.push({ type: 'hold', to: r, ids, why: 'its turn keeps failing: waits for the next attempt' });
      continue;
    }
    if (!wantsTurn) {
      out.push({ type: 'hold', to: r, ids, why: 'off: delivered on the next turn (SessionStart)' });
      continue;
    }
    if (frozen) {
      out.push({ type: 'hold', to: r, ids, why: 'PAUSE or budget' });
      continue;
    }
    if (busy >= s.maxConcurrent) {
      out.push({ type: 'hold', to: r, ids, why: `maxConcurrent ${s.maxConcurrent}` });
      continue;
    }
    out.push({
      type: 'turn',
      to: r,
      how: se.state === 'idle' ? 'resume' : 'wake',
      ...(se.id ? { id: se.id } : {}),
      ...fresh(se),
      ids,
    });
    turned.add(r);
    busy++;
  }

  // 4. Merge (D2) and judge: 0 tokens, outside maxConcurrent; PAUSE holds both.
  if (!s.paused) {
    for (const c of s.cards.filter((x) => x.column === 'mergeReady' && !x.blocked)) {
      out.push({ type: 'merge', n: c.pr ?? c.n });
    }
    for (const d of s.deadlocks) {
      if (!s.judged.includes(d.ref)) {
        out.push({ type: 'judge', ref: d.ref });
      }
    }
  }

  // 5. Backlog (author's decision, 2026-11-25): the supervisor keeps readyMin cards in each Ready queue, from the top of the board down. With size:, not blocked and not held (reserved, permanent or with a pending decision). The turn comes later.
  if (!frozen && s.readyMin > 0) {
    const have = (col) => s.cards.filter((c) => c.column === col && !c.blocked).length;
    const count = { devReady: have('devReady'), archReady: have('archReady') };
    let inDev = s.cards.filter((c) => c.column === 'devReady').length;
    for (const c of s.cards) {
      if (c.column !== 'backlog' || c.blocked || c.held || !c.size) {
        continue;
      }
      if (s.readyMax > 0 && inDev >= s.readyMax) {
        break; // Ready for Development cheia: o Backlog espera, qualquer que seja o size
      }
      const column = c.size === 'S' ? 'devReady' : 'archReady';
      if (count[column] >= s.readyMin) {
        continue;
      }
      out.push({ type: 'pull', n: c.n, column });
      count[column]++;
      if (column === 'devReady') {
        inDev++;
      }
    }
  }
  return out;
}
export const COLUMN_KEYS = Object.keys(COLUMNS);
