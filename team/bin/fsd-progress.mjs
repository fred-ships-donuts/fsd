// fsd-progress.mjs — the pure rules of fsd-progress: what stalled in the team. No side effects on import; nothing here reads a file,
// the network or the clock (now and the limits come in as parameters). The CLI (fsd-progress) gathers the data, drops what was already said and tells Kevin.
import { STAGE, WHO, stageName } from './fsd-stages.mjs';

const min = (ms) => Math.floor(ms / 60000);
const ms = (x) => (typeof x === 'number' ? x : Date.parse(x));
const base = (col) => col.replace(/\s*\([^)]*\)\s*$/, '');

/**
 * Fields of `gh pr list`: no `commits` (100 PRs × 100 commits × 100 authors = 1,000,000 nodes > GitHub's limit of 500,000).
 * The latest push is already in updatedAt.
 * @type {string}
 */
export const PR_FIELDS = 'number,body,updatedAt';
/**
 * Open work = a column with an owner, except Backlog and Done.
 * @param {string} col Column name (any form stageName accepts).
 * @returns {boolean} Whether a card in this column is open work.
 */
export const isOpenColumn = (col) => {
  const c = stageName(col);
  return c !== STAGE.backlog && c !== STAGE.done && !!WHO[c];
};

/**
 * When each card moved: the latest among the board item, the issue and the PR that closes it (updatedAt and last commit).
 * @param {object} o Inputs.
 * @param {{column: string, number: number, updatedAt: string}[]} o.board Board items.
 * @param {{number: number, updatedAt: string, labels: object[]}[]} o.issues Open issues.
 * @param {{number: number, body: string, updatedAt: string, commits?: object[]}[]} o.prs Open PRs.
 * @param {(body: string) => number[]} o.closes Issue numbers a PR body closes.
 * @returns {{n: number, column: string, movedAt: number, blocked: boolean}[]} One entry per open card.
 */
export function buildCards({ board, issues, prs, closes }) {
  const issueBy = new Map((issues || []).map((i) => [i.number, i]));
  const prsOf = (n) => (prs || []).filter((p) => closes(p.body || '').includes(n));
  const cards = [];
  for (const it of board || []) {
    const i = issueBy.get(it.number);
    if (!i || !it.column || !isOpenColumn(it.column)) {
      continue;
    } // only open issues (the PR shows up through the issue it closes)
    const times = [it.updatedAt, i.updatedAt];
    for (const p of prsOf(i.number)) {
      times.push(p.updatedAt);
      const c = (p.commits || []).at(-1);
      if (c?.committedDate) {
        times.push(c.committedDate);
      }
    }
    const t = Math.max(...times.map(ms).filter(Number.isFinite));
    if (!Number.isFinite(t)) {
      continue;
    }
    cards.push({
      n: i.number,
      column: it.column,
      movedAt: t,
      blocked: (i.labels || []).some((l) => (l.name ?? l) === 'blocked'),
    });
  }
  return cards;
}

/**
 * At most one finding: the oldest open card stalled for stallMin or more.
 * @param {object} o Inputs.
 * @param {{n: number, column: string, movedAt: number|string, blocked: boolean}[]} o.cards Cards from buildCards.
 * @param {number} o.now Current time in ms.
 * @param {number} o.stallMin Minutes without movement that count as stalled.
 * @returns {{key: string, sig: string, line: string}[]} Zero or one finding.
 */
export function findStalls({ cards, now, stallMin }) {
  const quiet = (cards || [])
    .filter((c) => !c.blocked && isOpenColumn(c.column) && now - ms(c.movedAt) >= stallMin * 60000)
    .sort((a, b) => ms(a.movedAt) - ms(b.movedAt) || a.n - b.n);
  const c = quiet[0];
  if (!c) {
    return [];
  }
  const col = stageName(c.column);
  return [
    {
      key: `stall:#${c.n}`,
      sig: new Date(ms(c.movedAt)).toISOString(),
      line: `stalled: #${c.n} in ${base(col)} for ${min(now - ms(c.movedAt))} min, owner: ${WHO[col].join('/')}`,
    },
  ];
}

/**
 * A finding when the PAUSE file has been on for pauseMin or more.
 * @param {object} o Inputs.
 * @param {number|string|null} o.pauseAt When PAUSE was created (ms or ISO), or null when there is none.
 * @param {number} o.now Current time in ms.
 * @param {number} o.pauseMin Minutes after which PAUSE is reported.
 * @param {string} [o.path] PAUSE path shown in the line.
 * @returns {{key: string, sig: string, line: string}[]} Zero or one finding.
 */
export function findPause({ pauseAt, now, pauseMin, path = '$FSD_STATE/PAUSE' }) {
  if (pauseAt == null || now - ms(pauseAt) < pauseMin * 60000) {
    return [];
  }
  return [
    {
      key: 'pause',
      sig: new Date(ms(pauseAt)).toISOString(),
      line: `PAUSE on for ${min(now - ms(pauseAt))} min (${path}); the file stays, it is the author's`,
    },
  ];
}

/**
 * One finding per agent whose oldest notice is inboxMin or older.
 * @param {object} o Inputs.
 * @param {Object<string, {t: string|number}[]>} o.inboxes Notices per agent.
 * @param {number} o.now Current time in ms.
 * @param {number} o.inboxMin Minutes after which a waiting notice counts as stalled.
 * @returns {{key: string, sig: string, line: string}[]} The findings, by agent name.
 */
export function findOldNotices({ inboxes, now, inboxMin }) {
  const out = [];
  for (const [agent, list] of Object.entries(inboxes || {}).sort(([a], [b]) => a.localeCompare(b))) {
    const ts = (list || []).map((n) => ms(n.t)).filter(Number.isFinite);
    if (!ts.length) {
      continue;
    }
    const oldest = Math.min(...ts);
    if (now - oldest >= inboxMin * 60000) {
      out.push({
        key: `inbox:${agent}`,
        sig: new Date(oldest).toISOString(),
        line: `notice waiting for ${min(now - oldest)} min in ${agent}'s box (${ts.length} in the queue)`,
      });
    }
  }
  return out;
}
