// fsd-stages.mjs — the board stages (columns of the Project Status field). The only place with the names:
// commands use the key (STAGE.devReady) and what comes from the command line or from GitHub goes through stageName().
// Kanban: "Ready …" = queue the role can pull from; "-ing" = someone working. No side effects
// (fsd-board imports this module without fsd-lib).
/**
 * The board columns, by key. The column name carries the owner in parentheses ("Ready for Development (Stuart)"). Name and
 * owner come from the same table row, so they do not diverge. `base`: the name without the owner · `who`: the roles that
 * work in it · `queue`: a role's queue, whose owners get the notice when a card arrives ({@link OWNERS}).
 * @type {Record<string, { base: string, who: string[], queue?: boolean }>}
 */
export const COLUMNS = {
  backlog: { base: 'Backlog', who: ['kevin'] },
  archReady: { base: 'Ready for Architecture', who: ['mel'], queue: true },
  arch: { base: 'Architecting', who: ['mel'] },
  devReady: { base: 'Ready for Development', who: ['stuart'], queue: true },
  dev: { base: 'Developing', who: ['stuart'] },
  review: { base: 'In Review', who: ['mel', 'bob'], queue: true },
  changes: { base: 'Changes Requested', who: ['stuart'] },
  mergeReady: { base: 'Ready to Merge', who: ['kevin'] },
  done: { base: 'Done', who: [] },
};
/**
 * Card transitions: `from`/`to` are {@link COLUMNS} keys (`'any'` in `from` = any column); `by` = the team/bin command that
 * writes the target, or `'manual'` (Kevin, fsd-board move, the GitHub UI). Pure data: fsd-flow draws the flow from here and
 * fsd-flow.test.mjs checks it against the command code (a column written by a command with no edge here, or an edge whose
 * command does not write the target, fails npm test).
 * @type {Array<{ from: string, to: string, by: string }>}
 */
export const TRANSITIONS = [
  { from: 'backlog', to: 'archReady', by: 'fsd-dispatch' },
  { from: 'backlog', to: 'devReady', by: 'fsd-dispatch' },
  { from: 'archReady', to: 'arch', by: 'fsd-arch' },
  { from: 'arch', to: 'devReady', by: 'fsd-arch' },
  { from: 'devReady', to: 'dev', by: 'fsd-dev' },
  { from: 'dev', to: 'review', by: 'fsd-pr' },
  { from: 'changes', to: 'review', by: 'fsd-pr' },
  { from: 'changes', to: 'review', by: 'fsd-dispatch' },
  { from: 'review', to: 'changes', by: 'fsd-review' },
  { from: 'review', to: 'changes', by: 'fsd-qa' },
  { from: 'review', to: 'mergeReady', by: 'fsd-review' },
  { from: 'review', to: 'mergeReady', by: 'fsd-qa' },
  { from: 'review', to: 'mergeReady', by: 'fsd-dispatch' },
  { from: 'review', to: 'changes', by: 'fsd-dispatch' }, // conflict with develop
  { from: 'mergeReady', to: 'changes', by: 'fsd-dispatch' },
  { from: 'mergeReady', to: 'done', by: 'fsd-merge' },
  { from: 'any', to: 'backlog', by: 'fsd-qa' },
  { from: 'any', to: 'backlog', by: 'fsd-issue' }, // fsd-issue new creates in Backlog (or in the --to column)
  { from: 'dev', to: 'devReady', by: 'manual' },
];

const cap = (a) => a[0].toUpperCase() + a.slice(1);
const full = (c) => (c.who.length ? `${c.base} (${c.who.map(cap).join(', ')})` : c.base);
export const STAGE = Object.fromEntries(Object.entries(COLUMNS).map(([k, c]) => [k, full(c)]));

/**
 * Owners of each queue, by full column name: who is notified when a card arrives in it (besides each command's own
 * notices). Only columns marked `queue` in {@link COLUMNS} are here.
 * @type {Record<string, string[]>}
 */
export const OWNERS = Object.fromEntries(
  Object.entries(COLUMNS)
    .filter(([, c]) => c.queue)
    .map(([k, c]) => [STAGE[k], c.who]),
);

// Owners of each stage (including those that are not queues): who works in it. fsd-dev start uses it for the one-card-at-a-time rule.
export const WHO = Object.fromEntries(Object.entries(COLUMNS).map(([k, c]) => [STAGE[k], c.who]));

// Old names, accepted for compatibility with handoffs and habits: the kanban ones without the owner (until 2026-11-15) and those from
// before the kanban (2026-11-08). They also serve while the GitHub board is not renamed yet (fsd-board rename).
const LEGACY = {
  ...Object.fromEntries(Object.entries(COLUMNS).map(([k, c]) => [c.base.toLowerCase(), STAGE[k]])),
  'waiting for architecture': STAGE.archReady,
  'waiting for development': STAGE.devReady,
  'waiting for review': STAGE.review,
  review: STAGE.review,
  'waiting for release': STAGE.mergeReady,
};

/**
 * Normalizes a stage to its current full name. Accepts a key (`devReady`), the current name with or without the owner (any
 * case) or an old name (before the owner suffix or before the kanban).
 * @param {string | null | undefined} x The stage as it came from the command line or from GitHub.
 * @returns {string} The current name with the owner, e.g. `Ready for Development (Stuart)`; an unknown name comes back
 *   trimmed, as it came.
 */
export function stageName(x) {
  const s = String(x || '').trim();
  const k = s.toLowerCase();
  if (STAGE[s]) {
    return STAGE[s];
  }
  const bare = k.replace(/\s*\([^)]*\)\s*$/, '');
  return Object.values(STAGE).find((n) => n.toLowerCase() === k) || LEGACY[bare] || s;
}
export const ownersOf = (name) => OWNERS[stageName(name)] || null;
