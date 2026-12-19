// fsd-column.mjs — the column of a card with a PR, computed in one single place (#187, S3 of #181). Pure: no I/O on import.
//   cardColumn(p, { pulled })   a STAGE name, or null if the card stays where it is (closed without merge, draft)
//   prFromGraphQL(node) · prFromGh(json)   the same normalized shape:
//     { state, isDraft, headRefOid, mergeable, author, reviews: [{ author, bot, state, commit }], reviewRequests: [login], checks, ci, body }
//     checks = rollup of every check (SUCCESS|FAILURE|PENDING|NONE) · ci = the required regression jobs (ciState: green|red|pending)
//   PR_GRAPHQL   the query of every open PR (S4 #188 reuses it)
import { STAGE, reviewState, norm, ciState } from './fsd-lib.mjs';

/**
 * Computes the column of a card with a PR. Rules, in this order: MERGED → Done · CLOSED/draft → null · pending change or
 * conflict → Developing (pulled) or Changes Requested · 2 approvals on the head + MERGEABLE + green regression CI (the
 * REQUIRED_CI jobs; no checks does not count as green) → Ready to Merge · otherwise In Review.
 * Pending change = a decisive CHANGES_REQUESTED on the head whose reviewer was not asked again (a new review request clears
 * it; so does a new push).
 * @param {{ state: string, isDraft?: boolean, headRefOid: string, mergeable?: string, author: string, reviews?: Array<{ author: string, bot?: boolean, state: string, commit: string }>, reviewRequests?: string[], ci?: string }} p
 *   The PR in the normalized shape of `prFromGraphQL` / `prFromGh`.
 * @param {{ pulled?: boolean }} [options] `pulled`: the card was pulled back to Developing, so a pending change or conflict
 *   keeps it there instead of Changes Requested.
 * @returns {string | null} A `STAGE` name, or `null` when the card stays where it is (closed without merge, draft).
 */
export function cardColumn(p, { pulled = false } = {}) {
  if (p.state === 'MERGED') {
    return STAGE.done;
  }
  if (p.state === 'CLOSED' || p.isDraft) {
    return null;
  }
  const gh = {
    author: { login: p.author },
    headRefOid: p.headRefOid,
    reviews: (p.reviews || []).map((r) => ({
      author: { login: r.author, bot: r.bot },
      state: r.state,
      commit: { oid: r.commit },
    })),
  };
  const s = reviewState(gh);
  const asked = new Set((p.reviewRequests || []).map(norm));
  const pending = s.changes.some((who) => s.last.get(who)?.commit?.oid === p.headRefOid && !asked.has(who));
  if (pending || p.mergeable === 'CONFLICTING') {
    return pulled ? STAGE.dev : STAGE.changes;
  }
  if (s.approvers.length >= 2 && p.mergeable === 'MERGEABLE' && p.ci === 'green') {
    return STAGE.mergeReady;
  }
  return STAGE.review;
}

const FAIL = new Set(['FAILURE', 'ERROR', 'CANCELLED', 'TIMED_OUT', 'ACTION_REQUIRED', 'STARTUP_FAILURE']);
const WAIT = new Set(['PENDING', 'EXPECTED', 'QUEUED', 'IN_PROGRESS', 'WAITING', 'REQUESTED']);
// gh's statusCheckRollup (a list) → SUCCESS | FAILURE | PENDING | NONE.
function rollupOfList(list) {
  if (!Array.isArray(list) || !list.length) {
    return 'NONE';
  }
  const v = list.map((c) => String(c.conclusion || c.state || c.status || '').toUpperCase());
  if (v.some((x) => FAIL.has(x))) {
    return 'FAILURE';
  }
  if (v.some((x) => WAIT.has(x) || x === '')) {
    return 'PENDING';
  }
  return 'SUCCESS';
}
// GraphQL's statusCheckRollup.state (text) → the same set.
function rollupOfState(st) {
  const x = String(st || '').toUpperCase();
  if (!x) {
    return 'NONE';
  }
  if (FAIL.has(x)) {
    return 'FAILURE';
  }
  return WAIT.has(x) ? 'PENDING' : 'SUCCESS';
}
const MERGEABLE = (m) => (m === 'MERGEABLE' || m === 'CONFLICTING' ? m : 'UNKNOWN');

export function prFromGraphQL(n) {
  return {
    state: n.state,
    isDraft: !!n.isDraft,
    headRefOid: n.headRefOid,
    mergeable: MERGEABLE(n.mergeable),
    author: n.author?.login || '',
    body: n.body || '',
    reviews: (n.reviews?.nodes || []).map((r) => ({
      author: r.author?.login,
      bot: r.author?.__typename === 'Bot',
      state: r.state,
      commit: r.commit?.oid,
    })),
    reviewRequests: (n.reviewRequests?.nodes || []).map((x) => x.requestedReviewer?.login).filter(Boolean),
    checks: rollupOfState(n.commits?.nodes?.[0]?.commit?.statusCheckRollup?.state),
    ci: ciState({
      statusCheckRollup: (n.commits?.nodes?.[0]?.commit?.statusCheckRollup?.contexts?.nodes || []).map((c) => ({
        name: c.name,
        status: c.status,
        conclusion: c.conclusion,
        workflowName: c.checkSuite?.workflowRun?.workflow?.name,
      })),
    }),
  };
}
export function prFromGh(j) {
  return {
    state: j.state,
    isDraft: !!j.isDraft,
    headRefOid: j.headRefOid,
    mergeable: MERGEABLE(j.mergeable),
    author: j.author?.login || '',
    body: j.body || '',
    reviews: (j.reviews || []).map((r) => ({
      author: r.author?.login,
      bot: r.author?.bot === true,
      state: r.state,
      commit: r.commit?.oid,
    })),
    reviewRequests: (j.reviewRequests || []).map((x) => x.login).filter(Boolean),
    checks: rollupOfList(j.statusCheckRollup),
    ci: ciState({ statusCheckRollup: j.statusCheckRollup }),
  };
}

export const PR_GRAPHQL = `query($owner:String!,$name:String!){repository(owner:$owner,name:$name){pullRequests(states:OPEN,first:100){nodes{number state isDraft headRefOid mergeable body author{login} reviews(last:50){nodes{author{__typename login} state commit{oid}}} reviewRequests(first:20){nodes{requestedReviewer{... on User{login}}}} commits(last:1){nodes{commit{statusCheckRollup{state contexts(first:100){nodes{... on CheckRun{name status conclusion checkSuite{workflowRun{workflow{name}}}}}}}}}} projectItems(first:5){nodes{fieldValueByName(name:"Status"){... on ProjectV2ItemFieldSingleSelectValue{name}}}}}}}}`;
