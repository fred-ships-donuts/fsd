// fsd-pr reply (#184): the answer to a review without a new commit. The decision is pure: from a PR (gh JSON) comes who requested a change
// (from whom the review is requested again) or the reason for the refusal. Without an open change request, there is nothing to answer.
import { reviewState } from './fsd-lib.mjs';

/**
 * Decides whether `fsd-pr reply` can answer a review on this PR.
 * @param {any} p PR as `gh pr view --json` returns it (state, number, reviews, ...).
 * @returns {{ok: true, reviewers: string[]} | {ok: false, error: string}} The reviewers who requested changes, or a one-line refusal.
 */
export function replyPlan(p) {
  if (!p || p.state !== 'OPEN') {
    return { ok: false, error: `PR #${p?.number ?? '?'} is not open` };
  }
  const who = reviewState(p).changes;
  if (!who.length) {
    return {
      ok: false,
      error: `PR #${p.number} has no requested change: there is nothing to answer (new commit: fsd-pr open)`,
    };
  }
  return { ok: true, reviewers: who };
}
