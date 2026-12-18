// fsd-lib.mjs — shared code of the fsd-* commands (the fred-ships-donuts agents).
// Short output, one line when possible. Exit codes: 0 ok · 1 rule not met · 2 usage · 3 transient · 4 GitHub/network.
import { execFileSync, spawnSync } from 'node:child_process';
import {
  readFileSync,
  writeFileSync,
  existsSync,
  mkdirSync,
  appendFileSync,
  renameSync,
  readdirSync,
  unlinkSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const BIN = dirname(fileURLToPath(import.meta.url));
export const ROOT = join(BIN, '..');
export const CFG = JSON.parse(readFileSync(join(ROOT, 'agents.json'), 'utf8'));
export const REPO = process.env.FSD_REPO_SLUG || CFG.board?.repo || 'fred-ships-donuts/fsd';
/**
 * Branch types (<type>/<n>-<slug> with a task, <type>/<slug> without one): the commitlint commit types, plus feature.
 *
 * @type {string[]}
 */
export const BRANCH_TYPES = [
  'feature',
  'feat',
  'fix',
  'docs',
  'chore',
  'refactor',
  'test',
  'perf',
  'build',
  'ci',
  'style',
  'revert',
];
/**
 * The clone that team/bin/ lives in (FSD_REPO overrides it).
 *
 * @type {string}
 */
export const REPO_DIR = process.env.FSD_REPO || join(BIN, '..', '..');
export const ME = process.env.FSD_AGENT || '';
export const AGENTS = Object.keys(CFG.agents);
export const today = () => new Date().toISOString().slice(0, 10);
export const REVIEWERS = CFG.reviewers || ['mel', 'bob'];
// Owner of each column: who is notified when a card reaches it (apart from each command's own notices).
// Board stages and the owners of each queue: only in fsd-stages.mjs.
import { STAGE, OWNERS, WHO, stageName, ownersOf } from './fsd-stages.mjs';
import { timing } from './fsd-timing.mjs';
import { cardColumn, prFromGh } from './fsd-column.mjs';
export { STAGE, OWNERS, WHO, stageName, ownersOf };
export { cardColumn, prFromGraphQL, prFromGh, PR_GRAPHQL } from './fsd-column.mjs';
const NAME = String(process.argv[1] || 'fsd')
  .split('/')
  .pop();
// die throws; it never exits the process. The caller may handle it (the fsd-dispatch loop fails the round and goes on); unhandled, the
// command ends here, with the message as it is and its code. Any other error gets the command name in front (ENOENT → 2, no code → 4).
class Fatal extends Error {
  constructor(msg, code) {
    super(msg);
    this.code = code;
  }
}
function quit(e) {
  if (e instanceof Fatal) {
    console.log(e.message);
    process.exit(e.code);
  }
  console.log(
    `${NAME}: ${String(e?.message || e)
      .split('\n')[0]
      .slice(0, 200)}`,
  );
  process.exit(e?.code === 'ENOENT' ? 2 : Number.isInteger(e?.code) ? e.code : 4);
}
process.on('uncaughtException', quit);
process.on('unhandledRejection', quit);

export function die(msg, code = 1) {
  throw new Fatal(msg, code);
}
export const firstLine = (s) =>
  String(s || '')
    .trim()
    .split('\n')
    .filter(Boolean)
    .slice(-1)[0] || '';

/**
 * Runs a command; on error, exits with the last useful stderr line (no dump).
 *
 * @param {string} cmd The executable.
 * @param {string[]} args Its arguments.
 * @param {{ input?: string, allowFail?: boolean, cwd?: string }} [opts] input: stdin; allowFail: return the result
 *   instead of dying; cwd: working directory.
 * @returns {any} The trimmed stdout, or { ok, out, err } with allowFail.
 */
export function run(cmd, args, { input, allowFail = false, cwd } = {}) {
  const r = spawnSync(cmd, args, {
    input,
    cwd,
    encoding: 'utf8',
    maxBuffer: 64 << 20,
    env: process.env,
    timeout: 90000,
    killSignal: 'SIGKILL',
  });
  if ((r.error || r.signal) && !allowFail) {
    die(`${cmd} ${args[0] ?? ''}: no response (${/** @type {any} */ (r.error)?.code || r.signal}); try again`, 3);
  }
  if (r.status !== 0 && !allowFail) {
    die(`${cmd} ${args[0] ?? ''} failed: ${firstLine(r.stderr || r.stdout).slice(0, 200)}`, 4);
  }
  return allowFail
    ? { ok: r.status === 0, out: (r.stdout || '').trim(), err: firstLine(r.stderr || r.stdout) }
    : (r.stdout || '').trim();
}
/**
 * The gh to run. FSD_GH: a gh in place of the wrapper, only for tests and dry cycles (team/setup/fake-gh). No token and no
 * network: whoever uses it only fools themselves.
 *
 * @type {string}
 */
export const GH = process.env.FSD_GH || join(BIN, 'gh');
export const gh = (args, o) => run(GH, args, o);
/**
 * Writes to GitHub/the board/notices: with FSD_DRY=1 they only print what they would do (for tests).
 *
 * @type {boolean}
 */
export const DRY = !!process.env.FSD_DRY;
export function write(cmd, args, o = {}) {
  if (DRY) {
    console.log(
      `[dry] ${cmd.split('/').pop()} ${args.map((x) => (/\s/.test(x) ? JSON.stringify(x) : x)).join(' ')}${o.input ? ` <<${JSON.stringify(o.input.slice(0, 120))}${o.input.length > 120 ? '…' : ''}` : ''}`,
    );
    return o.allowFail ? { ok: true, out: '', err: '' } : 'https://github.com/x/y/issues/0';
  }
  return run(cmd, args, o);
}
export const ghw = (args, o) => write(GH, args, o);
export const ghJson = (args) => JSON.parse(gh(args) || 'null');
/**
 * Size of the issue from the size:S|M|L label. Documentation scales by it: S only the essentials, L the whole chain.
 *
 * @param {any} i The issue JSON (with labels).
 * @returns {string | null} 'S', 'M' or 'L'; null without the label.
 */
export const sizeOf = (i) =>
  ((i.labels || []).map((l) => l.name).find((x) => /^size:[SML]$/.test(x)) || '').slice(5) || null;

/**
 * Normalizes a login: "app/fsd-kevin", "fsd-kevin[bot]" and "fsd-kevin" are the same person.
 *
 * @param {string} l The login.
 * @returns {string} The login without the "app/" prefix and the "[bot]" suffix.
 */
export const norm = (l) =>
  String(l || '')
    .replace(/^app\//, '')
    .replace(/\[bot\]$/, '');
export const meLogin = () => (ME ? `fsd-${ME}` : '');

/**
 * Issues closed by the PR (the same rule as GitHub, accepts "Closes: #N").
 *
 * @param {string} body The PR body.
 * @returns {number[]} The issue numbers, without repeats.
 */
export function closes(body) {
  const out = new Set();
  for (const m of String(body || '').matchAll(/\b(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?):?\s+#(\d+)/gi)) {
    out.add(Number(m[1]));
  }
  return [...out];
}

const PR_FIELDS =
  'number,title,url,state,isDraft,baseRefName,headRefName,headRefOid,author,reviews,mergeable,body,mergeCommit,reviewRequests,statusCheckRollup,reviewDecision,updatedAt';
/**
 * Reads a PR from gh, with the reviews marked by markBots. Dies with 1 when the PR does not exist and 4 when gh fails.
 *
 * @param {number | string} n The PR number.
 * @returns {any} The gh PR JSON.
 */
export function pr(n) {
  const r = run(GH, ['pr', 'view', String(n), '--json', PR_FIELDS], { allowFail: true });
  if (!r.ok) {
    die(
      /not found|Could not resolve/i.test(r.err) ? `PR #${n} not found` : `gh failed: ${r.err.slice(0, 200)}`,
      /not found|Could not resolve/i.test(r.err) ? 1 : 4,
    );
  }
  return markBots(JSON.parse(r.out));
}
export const openPrs = () => markBots(ghJson(['pr', 'list', '--state', 'open', '--limit', '100', '--json', PR_FIELDS]));
/**
 * Marks author.bot on each review. gh strips "[bot]" from the login in reviews: a human user called fsd-mel would look the
 * same as the App (A10; the repository is public and those user logins are free). A single GraphQL query (one alias per PR)
 * brings the __typename of each review. A review without the mark (outside the last 100) does not count. A gh failure ends
 * the command, as in pr().
 *
 * @param {any} prs A PR JSON or a list of them.
 * @param {(q: string) => any} [query] Runs the GraphQL query (gh by default).
 * @returns {any} The same prs, marked in place.
 */
export function markBots(prs, query = (q) => ghJson(['api', 'graphql', '-f', `query=${q}`])) {
  const list = (Array.isArray(prs) ? prs : [prs]).filter((p) => p?.number && p.reviews?.length);
  if (!list.length) {
    return prs;
  }
  const [owner, name] = REPO.split('/');
  const q = `query{repository(owner:${JSON.stringify(owner)},name:${JSON.stringify(name)}){${list.map((p) => `p${Number(p.number)}:pullRequest(number:${Number(p.number)}){reviews(last:100){nodes{id author{__typename}}}}`).join(' ')}}}`;
  const repo = query(q)?.data?.repository || {};
  const type = new Map();
  for (const k of Object.keys(repo)) {
    for (const r of repo[k]?.reviews?.nodes || []) {
      type.set(r.id, r.author?.__typename);
    }
  }
  for (const p of list) {
    for (const r of p.reviews) {
      if (r.author) {
        r.author.bot = type.get(r.id) === 'Bot';
      }
    }
  }
  return prs;
}
/**
 * The team's bot logins. A team reviewer = one of the team's Apps (slug from agents.json). A bot by the GraphQL mark
 * (markBots) or by a login with "[bot]" / "app/", which only an App has (a user cannot have those characters). A human
 * user with the same name does not count.
 *
 * @type {Set<string>}
 */
export const TEAM_BOTS = new Set(AGENTS.map((a) => CFG.agents[a].slug || `fsd-${a}`));
export function isTeamBot(author) {
  const l = String(author?.login || '');
  return TEAM_BOTS.has(norm(l)) && (author?.bot === true || /\[bot\]$|^app\//.test(l));
}

/**
 * Reviews: the last decisive one from each team bot (APPROVED / CHANGES_REQUESTED / DISMISSED), in chronological order.
 * A review from someone who is not a team bot (isTeamBot) neither approves nor requests changes (A10).
 *
 * @param {any} p The PR JSON.
 * @returns {{ author: string, approvers: string[], stale: string[], changes: string[], last: Map<string, any> }} The
 *   author, who approved the head, who approved an older commit, who requested changes, and the last review of each.
 */
export function reviewState(p) {
  const author = norm(p.author?.login);
  const last = new Map();
  for (const r of p.reviews || []) {
    if (!['APPROVED', 'CHANGES_REQUESTED', 'DISMISSED'].includes(r.state) || !isTeamBot(r.author)) {
      continue;
    }
    last.set(norm(r.author?.login), r);
  }
  const approvers = [],
    stale = [],
    changes = [];
  for (const [who, r] of last) {
    if (who === author) {
      continue;
    }
    if (r.state === 'CHANGES_REQUESTED') {
      changes.push(who);
    } else if (r.state === 'APPROVED') {
      (r.commit?.oid === p.headRefOid ? approvers : stale).push(who);
    } // without a commit there is no telling it is from the head: stale
  }
  return { author, approvers, stale, changes, last };
}
/**
 * Where an agent stands on the PR.
 *
 * @param {any} p The PR JSON.
 * @param {string} [login] The agent login (the current agent by default).
 * @returns {string} author | todo | ok | stale | changes, or '-' without a login.
 */
export function myStatus(p, login = meLogin()) {
  const { author, last } = reviewState(p);
  if (!login) {
    return '-';
  }
  if (author === login) {
    return 'author';
  }
  const r = last.get(login);
  if (!r || r.state === 'DISMISSED') {
    return 'todo';
  }
  if (r.state === 'CHANGES_REQUESTED') {
    return r.commit?.oid === p.headRefOid ? 'changes' : 'todo';
  }
  return r.commit?.oid && r.commit.oid !== p.headRefOid ? 'stale' : 'ok';
}

/**
 * Moves cards on the board. Board and notices never bring the main command down; they return a short summary.
 *
 * @param {string} col The column (stage key or name).
 * @param {number[]} nums The card numbers.
 * @param {{ quiet?: boolean }} [opts] quiet: fsd-board does not notify the column owners.
 * @returns {string} The summary ('' without cards).
 */
export function board(col, nums, { quiet = true } = {}) {
  if (!nums.length) {
    return '';
  }
  col = stageName(col);
  const r = write(join(BIN, 'fsd-board'), ['move', col, ...nums.map(String), ...(quiet ? ['--quiet'] : [])], {
    allowFail: true,
  });
  if (!r.ok && !quiet && ownersOf(col)) {
    notify(ownersOf(col), `${nums.map((n) => '#' + n).join(',')} → ${col}`);
  }
  return r.ok
    ? `${nums.map((n) => '#' + n).join(',')}→${col}`
    : `board not updated (${r.err.replace(/^fsd-board: /, '').slice(0, 80)})`;
}
/**
 * A command's notice. Use noticeSummary(r) to print the result. Without wake, it goes with the target's next turn: the
 * task the supervisor sends already says what to do, and opening a turn just for the notice would cost for nothing.
 *
 * @param {string[]} agents The targets (with or without the fsd- prefix).
 * @param {string} text The notice.
 * @param {{ wake?: boolean }} [opts] wake: open a turn for the target now.
 * @returns {{ delivered: string[], queued: string[] }} Who got it and who did not.
 */
export function notify(agents, text, { wake = false } = {}) {
  const res = { delivered: [], queued: [] };
  const to = [...new Set(agents.map((a) => a.replace(/^fsd-/, '')).filter((a) => AGENTS.includes(a) && a !== ME))];
  if (!to.length) {
    return res;
  }
  // A dry run (FSD_DRY) neither delivers nor queues anything: it goes through write(), which only prints. Called directly, fsd-notify handles FSD_DRY itself.
  const r = (DRY ? write : run)(join(BIN, 'fsd-notify'), [to.join(','), text, ...(wake ? [] : ['--quiet'])], {
    allowFail: true,
  });
  for (const l of r.out.split('\n')) {
    const d = l.match(/^sent: (.+)$/);
    const q = l.match(/^(\S+) did not receive: /);
    if (d) {
      res.delivered.push(...d[1].split(','));
    } else if (q) {
      res.queued.push(q[1]);
    }
  }
  return res;
}
/**
 * One line for the result of notify().
 *
 * @param {{ delivered: string[], queued: string[] }} r The notify() result.
 * @returns {string} "notified: … | not notified: …" ('' when nobody).
 */
export const noticeSummary = (r) =>
  [
    r.delivered.length ? `notified: ${r.delivered.join(',')}` : '',
    r.queued.length ? `not notified: ${r.queued.join(',')}` : '',
  ]
    .filter(Boolean)
    .join(' | ');
/**
 * Inbox of undelivered notices: <agent state>/inbox/<agent>, one JSON line per notice. Only agents.json names become a
 * path. In the native team the inbox is in the role folder (roleStateDir), which the supervisor writes through the
 * fsd-dispatch group ACL.
 *
 * @param {string} [agent] The agent (the stateDir() inbox without one).
 * @returns {string} The inbox folder.
 */
export const inboxDir = (agent) => join(agent ? roleStateDir(agent) : stateDir(), 'inbox');
export const inboxValid = (a) => typeof a === 'string' && /^[a-z0-9_-]+$/.test(a) && AGENTS.includes(a);
const inboxFile = (a) => {
  if (!inboxValid(a)) {
    throw new Error(`unknown agent: ${a}`);
  }
  return join(inboxDir(a), a);
};
export function inboxAppend(agent, from, text) {
  const f = inboxFile(agent);
  mkdirSync(inboxDir(agent), { recursive: true });
  appendFileSync(f, JSON.stringify({ t: new Date().toISOString(), from, text }) + '\n');
}
/**
 * Empties the inbox by rename: a notice that arrives during the read lands in a new file, with no loss and no double read.
 *
 * @param {string} agent The agent.
 * @returns {{ t: string, from: string, text: string }[]} The notices, oldest first.
 */
export function inboxDrain(agent) {
  const f = inboxFile(agent);
  const tmp = `${f}.${process.pid}`;
  try {
    renameSync(f, tmp);
  } catch {
    return [];
  }
  let raw = '';
  try {
    raw = readFileSync(tmp, 'utf8');
  } catch {}
  try {
    unlinkSync(tmp);
  } catch {}
  const out = [];
  for (const l of raw.split('\n')) {
    if (!l.trim()) {
      continue;
    }
    try {
      const n = JSON.parse(l);
      if (n && typeof n.text === 'string') {
        out.push({ t: String(n.t || ''), from: String(n.from || '?'), text: n.text });
      }
    } catch {}
  }
  return out;
}
export function inboxCount(agent) {
  try {
    return readFileSync(inboxFile(agent), 'utf8')
      .split('\n')
      .filter((l) => l.trim()).length;
  } catch {
    return 0;
  }
}
export const noticeLine = (n) => `[${n.t.slice(0, 16).replace('T', ' ')}] ${n.from}: ${n.text}`;
export const stateDir = () => process.env.FSD_STATE || join(process.env.HOME || '', '.config', 'fsd-agents');
/**
 * Validation R1: in the native team (FSD_STATE_ROOT, the container default is /var/lib/fsd-state) each role keeps its
 * state in $FSD_STATE_ROOT/<role>: owned by the role, group fsd-dispatch, 2770 with a default ACL for the role and the
 * supervisor (fsd-users). A role's outbox, inbox, hook state, card, task, leases and deliveries live there, and the
 * supervisor reads and writes each one's folder. Without FSD_STATE_ROOT (single-uid tests), everything stays in stateDir().
 *
 * @returns {string} The state root ('' without one).
 */
export const stateRoot = () => process.env.FSD_STATE_ROOT || '';
/**
 * The state folder of a role: $FSD_STATE_ROOT/<role>, or stateDir() without a root.
 *
 * @param {string} role The agent.
 * @returns {string} The folder.
 * @throws {Error} `unknown agent: <role>` when the role is not in agents.json (only with a root).
 */
export function roleStateDir(role) {
  if (!stateRoot()) {
    return stateDir();
  }
  if (!AGENTS.includes(role)) {
    throw new Error(`unknown agent: ${role}`);
  }
  return join(stateRoot(), role);
}
/**
 * Validation R12: a PAUSE that stops only the native team, at the state root; without a root, the usual PAUSE.
 *
 * @param {string} [name] The file name (PAUSE by default).
 * @returns {string} The path.
 */
export const pausePath = (name = 'PAUSE') => join(stateRoot() || stateDir(), name);
/**
 * Mode for a role state file: with the root (ACL), the requested mode also applies to the group, otherwise the ACL mask
 * zeroes the access of the supervisor and of the role; without the root, the usual mode.
 *
 * @param {number} mode The file mode.
 * @returns {number} The mode to use.
 */
export const shareMode = (mode) => (stateRoot() ? mode | ((mode & 0o700) >> 3) : mode);
/**
 * Clock of the deadlock detector (#91): FSD_NOW (ms or an ISO date) gives the tests a "simulated" time; without it, Date.now().
 *
 * @returns {number} Now, in ms.
 */
export const clock = () => {
  const v = process.env.FSD_NOW;
  if (v) {
    const n = /^\d+$/.test(v) ? Number(v) : Date.parse(v);
    if (Number.isFinite(n)) {
      return n;
    }
  }
  return Date.now();
};
/**
 * Last activity of a PR/issue: updated_at moves with a comment, review, label and push. Moving the card on the board does
 * NOT count: accepted, so the board is not queried.
 *
 * @param {number | string} ref The number (with or without #).
 * @returns {number} The time in ms.
 */
export const activityOf = (ref) =>
  Date.parse(ghJson(['api', `repos/${REPO}/issues/${String(ref).replace(/^#/, '')}`]).updated_at);
/**
 * Finds stuck waits. Pure: no file, network or Date.now(); everything comes in by parameter. activityOf is only called for
 * candidates, at most once per ref. DEADLOCK: a cycle of waits on the same ref, quiet for cycleMin. STALLED: a ref without a
 * cycle where everyone waits and nothing moves for stallMin.
 *
 * @param {any[]} waits The waits ({ agent, for, ref, what, since }).
 * @param {{ now: number, activityOf: (ref: string) => number, cycleMin: number, stallMin: number }} opts now in ms, the
 *   last activity of a ref in ms, and the minutes for each kind.
 * @returns {{ kind: string, ref: string, line: string, sig: string, key: string }[]} The findings.
 */
export function findDeadlocks(waits, { now, activityOf: act, cycleMin, stallMin }) {
  const groups = new Map();
  for (const w of waits) {
    if (w.ref) {
      if (!groups.has(w.ref)) {
        groups.set(w.ref, []);
      }
      groups.get(w.ref).push(w);
    }
  }
  const t = (w) => Date.parse(w.since);
  const out = [];
  const quiet = {};
  const activity = (ref) => (ref in quiet ? quiet[ref] : (quiet[ref] = act(ref)));
  const sigOf = (ws) =>
    ws
      .map((w) => `${w.agent}>${w.for}@${w.since}`)
      .sort()
      .join(',');
  for (const [ref, ws] of [...groups].sort((a, b) => a[0].localeCompare(b[0], 'en', { numeric: true }))) {
    const by = new Map(ws.map((w) => [w.agent, w]));
    const seen = new Set();
    const cycles = [];
    for (const a of [...by.keys()].sort()) {
      if (seen.has(a)) {
        continue;
      }
      const path = [];
      let cur = a;
      while (cur && by.has(cur) && !path.includes(cur) && !seen.has(cur)) {
        path.push(cur);
        cur = by.get(cur).for;
      }
      path.forEach((x) => seen.add(x));
      if (cur && path.includes(cur)) {
        cycles.push(path.slice(path.indexOf(cur)));
      }
    }
    if (cycles.length) {
      for (const c of cycles) {
        const i = c.indexOf([...c].sort()[0]);
        const cyc = [...c.slice(i), ...c.slice(0, i)];
        const cw = cyc.map((a) => by.get(a));
        const newest = Math.max(...cw.map(t));
        if (!(now - newest >= cycleMin * 60000)) {
          continue;
        }
        if (!(now - Math.max(activity(ref), newest) >= cycleMin * 60000)) {
          continue;
        }
        const chain = [...cyc, cyc[0]].join('→');
        out.push({
          kind: 'DEADLOCK',
          ref,
          line: `DEADLOCK ${ref}: ${chain}`,
          sig: sigOf(cw),
          key: cycles.length > 1 ? `DEADLOCK ${ref} ${chain}` : `DEADLOCK ${ref}`,
        });
      }
    } else if (ws.every((w) => now - t(w) >= stallMin * 60000) && now - activity(ref) >= stallMin * 60000) {
      const sorted = [...ws].sort((a, b) => a.agent.localeCompare(b.agent));
      out.push({
        kind: 'STALLED',
        ref,
        line: `STALLED ${ref}: ${sorted.map((w) => `${w.agent}→${w.for} "${w.what}"`).join('; ')}`,
        sig: sigOf(ws),
        key: `STALLED ${ref}`,
      });
    }
  }
  return out;
}
/**
 * Persisted memory ($FSD_STATE/<file>.json = { key: sig }): the supervisor restarts, so the memory cannot live in the process.
 * Returns only what is new or changed; keeps what is present and forgets what is gone (the same finding formed again counts
 * again). Only Kevin writes (persist = ME === 'kevin'): whoever is not Kevin reads without consuming, so Kevin's notice is not
 * lost. The supervisor and fsd-progress pass persist: true.
 *
 * @param {string} name The file name in the state folder.
 * @param {{ key: string, sig: string }[]} findings The current findings.
 * @param {boolean} [all] Return every finding, not only the new ones.
 * @param {boolean} [persist] Save the current findings.
 * @returns {any[]} The new (or all) findings.
 */
export function seenNew(name, findings, all = false, persist = ME === 'kevin') {
  const file = join(stateDir(), name);
  let seen = {};
  try {
    seen = JSON.parse(readFileSync(file, 'utf8')) || {};
  } catch {}
  const next = Object.fromEntries(findings.map((f) => [f.key, f.sig]));
  if (persist && JSON.stringify(next) !== JSON.stringify(seen)) {
    try {
      mkdirSync(dirname(file), { recursive: true });
      const tmp = `${file}.${process.pid}.tmp`;
      writeFileSync(tmp, JSON.stringify(next));
      renameSync(tmp, file);
    } catch {}
  }
  return all ? findings : findings.filter((f) => seen[f.key] !== f.sig);
}
export const deadlocksNew = (findings, all = false) => seenNew('deadlocks.json', findings, all);

/**
 * Cards with the `blocked` label whose block is over. The block comes from the LAST comment that starts with
 * "Blocked by #<m>[, #<k>]: <what unblocks it>"; with every #<m> out of OPEN (closed, or PR merged/closed) the card is in.
 * A block still open, or a card without that comment, is not. One GitHub call per blocked card (the list costs only one).
 * The script never removes the label: that is Kevin's.
 *
 * @returns {{ key: string, sig: string, line: string }[]} The unblocked cards.
 */
export function unblocked() {
  const out = [];
  for (const i of ghJson([
    'issue',
    'list',
    '--label',
    'blocked',
    '--state',
    'open',
    '--json',
    'number',
    '--limit',
    '100',
  ]) || []) {
    const last = [...(ghJson(['issue', 'view', String(i.number), '--json', 'comments'])?.comments || [])]
      .reverse()
      .find((c) => /^\s*Blocked by\b/i.test(c.body));
    const head = last
      ? last.body
          .trim()
          .split('\n')[0]
          .replace(/^Blocked by\b/i, '')
          .split(':')[0]
      : '';
    const refs = [...new Set((head.match(/#(\d+)/g) || []).map((x) => Number(x.slice(1))))].filter(
      (m) => m !== i.number,
    );
    if (!refs.length || refs.some((m) => ghJson(['issue', 'view', String(m), '--json', 'state'])?.state === 'OPEN')) {
      continue;
    }
    out.push({
      key: `#${i.number}`,
      sig: refs.join(','),
      line: `unblocked: #${i.number} (${refs.map((m) => '#' + m).join(', ')} closed)`,
    });
  }
  return out;
}
export const unblockedNew = (findings, all = false) => seenNew('blocked.json', findings, all);
export const agentOf = (login) => norm(login).replace(/^fsd-/, '');

/**
 * Acceptance section of an issue: from the "Acceptance" heading (or the Portuguese "aceite"/"Como verificar" of older
 * issues) to the next heading of the same level or above.
 *
 * @param {string} body The issue body.
 * @returns {{ found: boolean, items: string[] }} Whether the section exists, and its items (or its lines without a list).
 */
export function acceptance(body) {
  const lines = String(body || '').split('\n');
  let on = false,
    lvl = 0;
  const out = [];
  for (const l of lines) {
    const h = l.match(/^(#+)\s/);
    if (h) {
      if (on && h[1].length <= lvl) {
        break;
      }
      if (!on && /acceptance|aceite|como verificar/i.test(l)) {
        on = true;
        lvl = h[1].length;
        continue;
      }
    }
    if (on) {
      out.push(l);
    }
  }
  const items = out
    .filter((l) => /^\s*(\d+\.|- \[[ xX]\]|[-*] )/.test(l))
    .map((l) => l.replace(/^\s*(\d+\.|- \[[ xX]\]|[-*])\s*/, '').trim());
  const fallback = items.length ? items : out.map((l) => l.trim()).filter((l) => l && !/^#/.test(l));
  return { found: on, items: fallback };
}
/**
 * Reads the file given as an argument; '-' reads standard input. Dies with 2 without a file.
 *
 * @param {string} f The path, or '-'.
 * @returns {string} The content.
 */
export function readArgFile(f) {
  if (!f || f.startsWith('--')) {
    die('missing file (or - to read standard input)', 2);
  }
  return f === '-' ? readFileSync(0, 'utf8') : readFileSync(f, 'utf8');
}
export function state(file) {
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
}
export function saveState(file, s) {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(s, null, 1));
}
export { existsSync };

/**
 * Cards in a board column. Board down or not configured: [] (the caller decides whether that is enough).
 *
 * @param {string} col The column (stage key or name).
 * @returns {number[]} The card numbers.
 */
export function columnCards(col) {
  const r = run(join(BIN, 'fsd-board'), ['list', stageName(col)], { allowFail: true });
  const m = r.ok && r.out.match(/\((\d+)\):\s*(.*)/);
  return m ? (m[2].match(/(?<![A-Za-z])#(\d+)/g) || []).map((x) => Number(x.slice(1))) : [];
}
/**
 * The developer's cards in progress: Changes Requested and Developing (in that order), with each one's column. Waiting for
 * review does not count.
 *
 * @returns {{ n: number, col: string }[]} The cards.
 */
export function devCards() {
  return [STAGE.changes, STAGE.dev].flatMap((col) => columnCards(col).map((n) => ({ n, col })));
}
/**
 * One card at a time (#185): only Developing counts; Changes Requested is a queue.
 *
 * @param {{ n: number, col: string }[]} cards The developer's cards (devCards()).
 * @param {number} n The requested card.
 * @param {boolean} pulling The requested card already has a PR (a fix).
 * @returns {{ refuse: { n: number, col: string } | null, back: number[] }} The card that blocks the start, and the cards
 *   to send back.
 */
export function oneCardRule(cards, n, pulling) {
  const dev = cards.filter((c) => c.col === STAGE.dev && c.n !== n);
  return pulling ? { refuse: null, back: dev.map((c) => c.n) } : { refuse: dev[0] || null, back: [] };
}
/**
 * Moves the card of a PR to the column cardColumn computes (#187); null (closed, draft) leaves the card where it is.
 *
 * @param {any} p The gh PR JSON (L.pr).
 * @param {{ pulled?: boolean, state?: string }} [opts] pulled: the card was pulled back to Developing; state: overrides
 *   the PR state.
 * @returns {string} The board() summary ('' when the card stays).
 */
export function boardPr(p, { pulled = false, state } = {}) {
  const n = prFromGh(p);
  if (state) {
    n.state = state;
  }
  const col = cardColumn(n, { pulled });
  return col ? board(col, closes(p.body)) : '';
}
/**
 * The jobs of the regression.yml workflow that must be green for a PR to go to Ready to Merge and be merged (#152).
 * A new job in the workflow only blocks the merge after it is added here.
 *
 * @type {readonly string[]}
 */
export const REQUIRED_CI = ['build', 'test', 'paths', 'format', 'docs', 'shellcheck'];
const CI_BAD = ['FAILURE', 'CANCELLED', 'TIMED_OUT', 'ACTION_REQUIRED', 'STARTUP_FAILURE', 'ERROR'];
/**
 * The regression CI state of a PR.
 *
 * @param {any} p The PR JSON (with statusCheckRollup).
 * @returns {string} 'green' only with every REQUIRED_CI job present and SUCCESS; 'red' if any failed; 'pending' if a job
 *   is missing or has not finished (includes "no checks yet").
 */
export function ciState(p) {
  const by = new Map(
    (p.statusCheckRollup || []).filter((c) => c.workflowName === 'regression').map((c) => [c.name, c]),
  );
  const res = REQUIRED_CI.map((k) => by.get(k));
  if (res.some((c) => c && CI_BAD.includes(c.conclusion))) {
    return 'red';
  }
  return res.every((c) => c && c.status === 'COMPLETED' && c.conclusion === 'SUCCESS') ? 'green' : 'pending';
}
/**
 * 2 approvals and green CI: moves to Ready to Merge (Kevin) and notifies the author.
 *
 * @param {any} p The PR JSON.
 * @returns {string} The summary of the move and the notice.
 */
export function promote(p) {
  const n = p.number;
  const cl = closes(p.body);
  const author = agentOf(p.author?.login);
  return [
    board(STAGE.mergeReady, cl),
    noticeSummary(notify([author], `PR #${n} has 2 approvals and green CI: the supervisor merges.`)),
  ]
    .filter(Boolean)
    .join(' | ');
}
/**
 * The pure decision of afterReview (no gh and no notices).
 *
 * @param {any} p The PR JSON.
 * @returns {string} 'changes' | 'promote' | 'hold-ci' (2 approvals, CI not green) | 'count'.
 */
export function reviewOutcome(p) {
  const s = reviewState(p);
  if (s.changes.length) {
    return 'changes';
  }
  if (s.approvers.length >= 2) {
    return ciState(p) === 'green' ? 'promote' : 'hold-ci';
  }
  return 'count';
}
/**
 * After a review: changes requested → Changes Requested (Stuart) + notifies the author (and, if they are on another card,
 * tells them to finish the commit, return the new card to Ready for Development and go to the fix); 2 current approvals →
 * Ready to Merge (Kevin) + notifies the author.
 *
 * @param {number} n The PR number.
 * @returns {string} The summary of the move and the notices.
 */
export function afterReview(n) {
  const p = pr(n);
  const s = reviewState(p);
  const cl = closes(p.body);
  const author = agentOf(p.author?.login);
  const col = cardColumn(prFromGh(p));
  if (reviewOutcome(p) === 'changes') {
    const other = devCards().filter((c) => !cl.includes(c.n) && c.col === STAGE.dev);
    const rework = other.length
      ? ` You are on ${other.map((c) => '#' + c.n).join(', ')} (${STAGE.dev}): finish the current commit, return the card with fsd-board move "${STAGE.devReady}" ${other.map((c) => c.n).join(' ')} (keep the worktree) and go to the fix.`
      : '';
    return [
      board(col, cl),
      noticeSummary(
        notify(
          [author],
          `PR #${n}: changes requested by ${s.changes.join(',') || 'conflict'}. Read the review.${rework}`,
        ),
      ),
    ]
      .filter(Boolean)
      .join(' | ');
  }
  if (s.approvers.length >= 2) {
    const ci = ciState(p);
    if (reviewOutcome(p) === 'hold-ci') {
      return [
        `2 approvals, CI ${ci}: the card stays where it is`,
        noticeSummary(
          notify(
            [author],
            `PR #${n} has 2 approvals, but the regression CI is ${ci}: the card only goes to ${STAGE.mergeReady} with green CI.`,
            { wake: ci === 'red' },
          ),
        ),
      ]
        .filter(Boolean)
        .join(' | ');
    }
    return promote(p);
  }
  return `approvals ${s.approvers.length}/2`;
}

/**
 * Validation R22 (the author's decision): a code PR (from Stuart) only gets in with the approval of Mel (review) and Bob (QA).
 *
 * @type {Record<string, string[]>}
 */
export const MUST_APPROVE = { stuart: ['mel', 'bob'] };
const missingApprovers = (p, s) =>
  (MUST_APPROVE[agentOf(p.author?.login)] || []).filter((r) => !s.approvers.map(agentOf).includes(r));
/**
 * Merge gate, a pure decision. Requires 2 current approvals, no change request, base develop, no conflict and a green
 * regression CI: red or pending refuses (the develop ruleset also requires the jobs, this gate only refuses before calling
 * GitHub).
 *
 * @param {any} p The PR JSON.
 * @returns {{ fail: string[], approvers: string[], calculating: boolean }} The reasons that block the merge (empty = it
 *   can get in), the approvers, and whether GitHub is still computing the conflict.
 */
export function mergeGate(p) {
  const s = reviewState(p);
  const fail = [];
  if (p.state !== 'OPEN') {
    fail.push(`state ${p.state}`);
  }
  if (p.isDraft) {
    fail.push('draft');
  }
  if (p.baseRefName !== 'develop') {
    fail.push(`base ${p.baseRefName} (develop only; main belongs to the author)`);
  }
  if (p.mergeable === 'CONFLICTING') {
    fail.push('conflict with develop');
  }
  if (s.approvers.length < 2) {
    fail.push(`${s.approvers.length}/2 current approvals${s.stale.length ? ` (stale: ${s.stale.join(',')})` : ''}`);
  }
  const miss = missingApprovers(p, s);
  if (miss.length) {
    fail.push(`missing approval from ${miss.join(', ')} (code PR)`);
  }
  if (s.changes.length) {
    fail.push(`changes requested by ${s.changes.join(',')}`);
  }
  const ci = ciState(p);
  if (ci !== 'green') {
    fail.push(`regression CI ${ci === 'red' ? 'red' : 'pending'} (${REQUIRED_CI.join(', ')})`);
  }
  return { fail, approvers: s.approvers, calculating: p.mergeable === 'UNKNOWN' };
}
/**
 * PRs ready to get in: open, not draft, base develop, 2+ current approvals, no change request, no conflict, green CI.
 *
 * @param {any} p The PR JSON.
 * @returns {boolean} Whether the PR is ready.
 */
export const ready = (p) => {
  const s = reviewState(p);
  return (
    p.state === 'OPEN' &&
    !p.isDraft &&
    p.baseRefName === 'develop' &&
    s.approvers.length >= 2 &&
    !missingApprovers(p, s).length &&
    !s.changes.length &&
    p.mergeable !== 'CONFLICTING' &&
    ciState(p) === 'green'
  );
};
/**
 * "Idle" ready PRs: from agents (an author PR only by number), with the 2nd approval older than agents.json →
 * timing.readyGraceMin (FSD_READY_GRACE overrides it). So the PR author merges first; --now skips the wait.
 *
 * @param {any} p The PR JSON.
 * @param {boolean} [now] Skip the wait (--now on the command line by default).
 * @returns {boolean} Whether the PR is ready and idle.
 */
export function readyIdle(p, now = process.argv.includes('--now')) {
  if (!ready(p) || !AGENTS.includes(agentOf(p.author?.login))) {
    return false;
  }
  if (now) {
    return true;
  }
  const s = reviewState(p);
  const t = s.approvers.map((w) => Date.parse(s.last.get(w)?.submittedAt || 0)).sort((x, y) => x - y)[1] || 0;
  return Date.now() - t > Number(timing().readyGraceMin) * 60000;
}
/**
 * PRs a reviewer (mel, bob) needs to look at now; the other agents do not review by default.
 *
 * @param {string} login The reviewer login.
 * @returns {any[]} The PRs to review.
 */
export function todo(login) {
  const me = login.replace(/^fsd-/, '');
  const rev = REVIEWERS.includes(me);
  if (!rev && me !== 'kevin') {
    die(`only ${REVIEWERS.join(', ')} and kevin (reviewer PRs) review; ${login} has no review queue`, 2);
  }
  return openPrs().filter(
    (p) =>
      !p.isDraft &&
      p.baseRefName === 'develop' &&
      (rev || REVIEWERS.includes(agentOf(p.author?.login))) &&
      ['todo', 'stale'].includes(myStatus(p, login)),
  );
}
/**
 * Reads an issue from gh. Dies with 1 when the issue does not exist and 4 when gh fails.
 *
 * @param {number | string} n The issue number.
 * @returns {any} The gh issue JSON (number, title, body, state, labels, comments).
 */
export function issue(n) {
  const r = run(GH, ['issue', 'view', String(n), '--json', 'number,title,body,state,labels,comments'], {
    allowFail: true,
  });
  if (!r.ok) {
    die(
      /not found|Could not resolve/i.test(r.err) ? `issue #${n} not found` : `gh failed: ${r.err.slice(0, 200)}`,
      /not found|Could not resolve/i.test(r.err) ? 1 : 4,
    );
  }
  return JSON.parse(r.out);
}
export const handoffOf = (i) =>
  [...(i.comments || [])]
    .reverse()
    .find((c) => /^\*\*(Architect handoff|Arquiteto: passagem)\*\*/i.test(c.body.trim()));
/**
 * Clips a text to max lines and a number of characters.
 *
 * @param {string} t The text.
 * @param {number} max The maximum number of lines.
 * @param {number} [chars] The maximum number of characters.
 * @returns {string} The text, with "… +N lines" or "… (+N characters; use --full)" when cut.
 */
export const clip = (t, max, chars = 2500) => {
  const l = String(t || '')
    .trim()
    .split('\n');
  let o = l.length > max ? l.slice(0, max).join('\n') + `\n… +${l.length - max} lines` : l.join('\n');
  if (o.length > chars) {
    o = o.slice(0, chars) + ` … (+${o.length - chars} characters; use --full)`;
  }
  return o;
};
