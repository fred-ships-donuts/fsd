// fsd-triggers.mjs — what the board and the PRs ask of the supervisor beyond the queues (SPEC 1.6 and 1.7 of the native migration). Pure.
//   reviewersOf(author)              who reviews whose PR (never the author); human or unknown author: Mel and Bob
//   orphanCards(prs, { onBoard, closes, columnOf, reviewed })   open PR without a card → work cards (noCard: true, n = PR number)
//   stickyConflicts(prs, mem)       the conflict does not vanish while GitHub recomputes it
//   condState(lease, pr)             null (not yet) | { done, text } of a conditional wait; done = met, otherwise impossible
//   CONDITIONS · validCond(cond)
/**
 * Conditions a conditional wait (`fsd-await --when`) can wait for on a PR: merged, closed, 2 approvals, changes requested
 * or a new head commit.
 */
export const CONDITIONS = ['merged', 'closed', 'approved', 'changes', 'new-head'];
const TEAM = { stuart: ['mel', 'bob'], mel: ['bob', 'kevin'], bob: ['mel', 'kevin'], kevin: ['mel', 'bob'] };
export const reviewersOf = (author) => TEAM[author] || ['mel', 'bob'];
export const isRole = (who) => Object.hasOwn(TEAM, who ?? '');
/**
 * Acceptance of a PR without a card: without an issue there are no numbered acceptance criteria, so the task has only this item.
 */
export const NO_CARD_ACCEPTANCE = ['The PR does what its description says and does not break what exists'];

export function orphanCards(prs, { onBoard, closes, columnOf, reviewed = () => [], roleOf }) {
  const out = [];
  for (const p of prs || []) {
    if (p.state !== 'OPEN' || p.isDraft || p.baseRefName !== 'develop' || closes(p.body).some((n) => onBoard.has(n))) {
      continue;
    }
    const column = columnOf(p);
    if (!['review', 'changes', 'mergeReady'].includes(column)) {
      continue;
    }
    const author = roleOf(p),
      mine = isRole(author);
    // Changes requested on a human's PR: the person fixes it, so it is not team work.
    out.push({
      n: p.number,
      column,
      blocked: column === 'changes' && !mine,
      noCard: true,
      pr: p.number,
      head: p.headRefOid,
      author: mine ? author : null,
      reviewers: reviewersOf(author),
      reviewedBy: reviewed(p),
      ...(p.mergeable === 'CONFLICTING' ? { conflict: true } : {}),
    });
  }
  return out;
}
/**
 * Keeps a known conflict while GitHub recomputes it. GitHub recomputes the conflict on every push to develop and answers
 * UNKNOWN meanwhile: the last known state of the same head holds, otherwise the task key would flip and the author would get
 * the same fix twice. Changes `prs` in place: an UNKNOWN PR whose head was conflicting becomes CONFLICTING.
 * @param {Array<{ number: number, mergeable?: string, headRefOid: string }> | null | undefined} prs The open PRs.
 * @param {Record<string, string> | null | undefined} mem The previous memory: PR number to its conflicting head.
 * @returns {Record<string, string>} The new memory, with the PRs that are conflicting now.
 */
export function stickyConflicts(prs, mem) {
  const was = mem && typeof mem === 'object' ? mem : {},
    next = {};
  for (const p of prs || []) {
    if (p.mergeable === 'UNKNOWN' && was[p.number] === p.headRefOid) {
      p.mergeable = 'CONFLICTING';
    }
    if (p.mergeable === 'CONFLICTING') {
      next[p.number] = p.headRefOid;
    }
  }
  return next;
}
export const validCond = (c) =>
  !!c &&
  typeof c === 'object' &&
  Number.isInteger(c.pr) &&
  c.pr > 0 &&
  CONDITIONS.includes(c.on) &&
  (c.on !== 'new-head' || typeof c.head === 'string');
/**
 * Evaluates a conditional wait against the current PR.
 * @param {{ cond: { pr: number, on: string, head?: string } }} lease The wait; `cond.on` is one of {@link CONDITIONS} and
 *   `cond.head` is the head to compare for `new-head`.
 * @param {{ number: number, state: string, headRefOid: string } | null | undefined} pr The PR now.
 * @param {{ approvers?: string[], changes?: string[] }} [review] The PR's reviewState: who approved and who requested changes.
 * @returns {{ done: boolean, text: string } | null} `null` when not met yet (or the condition is invalid, or there is no PR);
 *   `done: true` when met; `done: false` when it can no longer happen (the PR was merged or closed).
 */
export function condState({ cond }, pr, { approvers = [], changes = [] } = {}) {
  if (!validCond(cond) || !pr) {
    return null;
  }
  const n = `#${cond.pr}`,
    open = pr.state === 'OPEN';
  if (cond.on === 'merged' && pr.state === 'MERGED') {
    return { done: true, text: `${n} merged` };
  }
  if (cond.on === 'closed' && !open) {
    return { done: true, text: `${n} ${pr.state === 'MERGED' ? 'merged' : 'closed'}` };
  }
  if (open && cond.on === 'approved' && approvers.length >= 2 && !changes.length) {
    return { done: true, text: `${n} has 2 approvals` };
  }
  if (open && cond.on === 'changes' && changes.length) {
    return { done: true, text: `${n} changes requested by ${changes.join(',')}: fsd-review read ${cond.pr}` };
  }
  if (open && cond.on === 'new-head' && pr.headRefOid !== cond.head) {
    return { done: true, text: `${n} new commit ${String(pr.headRefOid).slice(0, 7)}` };
  }
  return open
    ? null
    : {
        done: false,
        text: `${n} is already ${pr.state === 'MERGED' ? 'merged' : 'closed'}: ${cond.on} can no longer happen`,
      };
}
