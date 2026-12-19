// fsd-conflict.mjs — the rule for conflicts with develop (#154): the developer's PR is only ready when it opens without conflicts, and
// review and QA do not spend a round on a conflicting PR. Pure functions, no git or gh.
//   conflictFiles(output)     output of `git merge-tree --write-tree --name-only <develop> HEAD` → conflicting files
//   refuseConflicting(pr, o)  pr = { number, mergeable } → refusal message or '' (mergeable UNKNOWN does not refuse: still computing)
/**
 * Lists the conflicting files from the output of `git merge-tree --write-tree --name-only <develop> HEAD`.
 * @param {string | null | undefined} out The command output: the resulting tree, one file name per line, a blank line, then
 *   the merge messages.
 * @returns {string[]} The conflicting files, without duplicates; empty when there is no conflict.
 */
export function conflictFiles(out) {
  // 1st line: the resulting tree; then one name per line; a blank line; then the merge messages.
  const lines = String(out ?? '')
    .split('\n')
    .slice(1);
  const end = lines.findIndex((l) => l === '');
  return [...new Set((end < 0 ? lines : lines.slice(0, end)).filter(Boolean))];
}

/**
 * Refuses to start or publish anything on a PR that conflicts with develop, so review and QA do not spend a round on it.
 * @param {{ number: number, mergeable?: string }} pr The PR; `mergeable` as GitHub reports it (UNKNOWN does not refuse: still
 *   computing).
 * @param {string} who Who is refusing, as it appears in the message (e.g. the reviewer).
 * @returns {string} The refusal message, or `''` when the PR is not CONFLICTING.
 */
export function refuseConflicting(pr, who) {
  if (pr.mergeable !== 'CONFLICTING') {
    return '';
  }
  return `#${pr.number} conflicts with develop: ${who} neither starts nor publishes anything. The card goes back to the developer's queue ("PR in conflict", fsd-dev sync -C <worktree>); wait for the new commit (not even a loose comment with gh pr comment).`;
}
