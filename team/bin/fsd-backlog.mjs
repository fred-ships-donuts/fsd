// fsd-backlog.mjs — Kevin's queue (#159): the Backlog is his essential work; the merge comes after each item. Pure functions, no gh.
//   parseBoardList(output)  output of `fsd-board list "<column>" -t` → [{ number, title, pr }]
//   kevinQueue({…})         the queue lines, in order: decision, Backlog, unblocked, PRs ready to merge (without the reserved ones)
// Reserved by the author (team.md): they stay in Backlog, with nobody deciding, starting or asking, until the author removes the decision
// label. One single place: the queue, fsd-wait and the supervisor neither offer them nor wake up for them.
/**
 * Issues reserved by the author (team.md): they stay in Backlog, with nobody deciding, starting or asking, until the author
 * removes the decision label.
 */
export const RESERVED = [39, 40];
/**
 * Tells whether an issue is a standing issue, one that never closes (e.g. #147) and so is not work.
 * @param {string | null | undefined} title The issue title.
 * @returns {boolean} `true` when the title contains "standing issue" (any case).
 */
export const isStanding = (title) => /standing issue/i.test(String(title ?? '')); // an issue that never closes (e.g. #147): not work

/**
 * Parses the output of `fsd-board list "<column>" -t` into the column's items.
 * @param {string | null | undefined} out The command output, in the form `Column (N): #1 title ; PR#2 title ; …`.
 * @returns {Array<{ number: number | null, title: string, pr: boolean }>} The items in order; `number` is `null` for an item
 *   without a number (`#-`) and `pr` is `true` for a PR. Empty when the column is empty or the output does not match.
 */
export function parseBoardList(out) {
  const m = String(out ?? '').match(/\((\d+)\):\s*(.*)/s);
  if (!m || !Number(m[1])) {
    return [];
  }
  return m[2]
    .trim()
    .split(' ; ')
    .map((x) => x.trim().match(/^(PR)?#(\d+|-)\s*(.*)$/))
    .filter(Boolean)
    .map(([, pr, n, title]) => ({ number: n === '-' ? null : Number(n), title, pr: !!pr }));
}

const nums = (l) => l.map((n) => '#' + n).join(' ');

/**
 * Builds Kevin's queue lines, in order: decisions, Backlog, reserved, unblocked, PRs ready to merge. The {@link RESERVED}
 * issues are left out of the work and listed apart; standing and blocked Backlog cards are shown but are not work.
 * @param {{ decisions?: number[], backlog?: Array<{ number: number | null, title: string, pr: boolean }>, blocked?: number[], unblocked?: string[], ready?: number[] }} queue
 *   `decisions`: numbers of the issues with the decision label · `backlog`: items of the column ({@link parseBoardList}) ·
 *   `blocked`: numbers with the blocked label · `unblocked`: the unblocked lines (fsd-lib) · `ready`: numbers of the PRs
 *   that are ready and idle.
 * @returns {string[]} The queue lines; empty when there is nothing to do.
 */
export function kevinQueue({ decisions = [], backlog = [], blocked = [], unblocked = [], ready = [] }) {
  const out = [];
  const reserved = [
    ...new Set([...decisions, ...backlog.map((x) => x.number)].filter((n) => RESERVED.includes(n))),
  ].sort((a, b) => a - b);
  decisions = decisions.filter((n) => !RESERVED.includes(n));
  if (decisions.length) {
    out.push(
      `decision: ${nums(decisions.slice(0, 3))}${decisions.length > 3 ? ` +${decisions.length - 3}` : ''} (fsd-issue decide)`,
    );
  }
  const cards = backlog.filter((x) => !x.pr && x.number != null && !RESERVED.includes(x.number));
  const fixed = cards.filter((x) => isStanding(x.title)).map((x) => x.number);
  const wait = cards.filter((x) => !fixed.includes(x.number) && blocked.includes(x.number)).map((x) => x.number);
  const work = cards.filter((x) => !fixed.includes(x.number) && !wait.includes(x.number)).map((x) => x.number);
  if (work.length || wait.length) {
    out.push(
      `Backlog: ${work.length ? nums(work) : 'nothing to work on'}${wait.length ? ` (blocked, not work: ${nums(wait)})` : ''}${fixed.length ? ` (standing: ${nums(fixed)})` : ''}`,
    );
  }
  if (reserved.length) {
    out.push(`(reserved: ${nums(reserved)})`);
  }
  out.push(...unblocked);
  if (ready.length) {
    out.push(`ready and idle: ${nums(ready)}`);
  }
  return out;
}
