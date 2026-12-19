// fsd-eod.mjs — end of day (F3.4, T3.4.2; D12). Near the context limit the supervisor asks for the wrap-up (handoff in ai-memory and on
// GitHub, commit and push through fsd-handoff, #202, #342); the session only closes when nothing of the role is only on disk; the next task opens a new session, which reads the handoff.
//   EOD_PROMPT · USAGE_CLOSE_PROMPT (#359) · NEW_DAY_NOTE
//   worktrees(role, { repo }) every worktree of the role (in its home, or with the agent mark), with dirty, ahead and head (#342)
//   unpushed(path, branch)    commits that are not in origin/<branch> (or in any remote); never @{u} (#348)
//   unsaved(role, { repo })   the role's worktrees with uncommitted changes or unpushed commits;
//                             a worktree that cannot be read comes in as unreadable (no blind retiring; the F2.6 wrapper solves it)
//   latestTranscript()        the role's newest transcript (this conversation's), or null
//   blownOf(transcript)       the conversation went past the API limit
//   ctxOf(transcript)         context of the last response (input + cache read + cache written + output), like fsd-stats
import { spawnSync } from 'node:child_process';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { markGet } from './fsd-mark.mjs';

/** What the handoff (memory_handoff_begin) must hold: detailed and complete, so the next session goes on without asking. */
export const HANDOFF_SPEC =
  'The handoff must be detailed and complete (the next session does not see this conversation): (a) task and card: type, number, column, the goal and the acceptance criteria; (b) what was done, with files, functions and commits (hashes); (c) what is left, in concrete steps and in order; (d) branch, worktree, PR and the CI state; (e) decisions taken and why, and what was ruled out; (f) blockers, risks, open questions and who decides; (g) commands already run and their result (tests, lint, build), and what still needs checking; (h) notices sent and pending in the box; (i) the first step of the next conversation.';
/** The end-of-day wrap-up request: handoff in ai-memory, comment on GitHub, fsd-handoff, end of turn. */
export const EOD_PROMPT = [
  '[fsd-end-of-day] Your context is near the limit: wrap up the day now, in this order, and end the turn.',
  '1. Save the handoff in ai-memory (memory_handoff_begin). ' + HANDOFF_SPEC,
  '2. On GitHub, leave a short comment with the same state on the PR or issue in progress.',
  '3. Save everything on disk: fsd-handoff (commit with --commit "<type>: <summary> (#n)", push without opening a PR) or, to deliver, fsd-pr open. Nothing may stay only on disk.',
  'Do not start new work. The next task opens a new session, which reads your handoff.',
].join('\n');
/** The wrap-up turn of the usage pause (#359): the account reached its limit; save everything with fsd-handoff and close the conversation. */
export const USAGE_CLOSE_PROMPT = [
  '[fsd-usage-pause] The team account usage reached its limit and the team is in PAUSE until the author resumes it. This is your wrap-up turn: close the conversation now and end the turn.',
  '1. Finish only what is already open (no new work; no fsd-dev start, fsd-review start, fsd-qa prep).',
  '2. Run fsd-handoff --commit "<type>: <summary> (#n)" --push --note: commit and push without opening a PR, and the handoff text.',
  '3. Save the handoff in ai-memory (memory_handoff_begin) with the fsd-handoff text. ' + HANDOFF_SPEC,
  'Then end the turn. The conversation closes; the next task opens another one, which reads your handoff.',
].join('\n');
/** The note at the top of a new session's first prompt: read the handoff and the state before following the card. */
export const NEW_DAY_NOTE =
  '[fsd] New session (the previous conversation closed): read the handoff from ai-memory, if there is one, and the state of the PR and of your worktrees before following the card.';

const git = (cwd, ...a) => spawnSync('git', ['-C', cwd, ...a], { encoding: 'utf8' });
/**
 * The role's worktrees with something only on disk: dirty, with an unpushed commit or unreadable.
 * @param {string} role The role.
 * @param {{ repo: string }} o `repo`: the main clone.
 * @returns {Array<{ path: string, branch: string, dirty: number | null, ahead: number | null, unreadable?: boolean }>}
 *   The worktrees with something to save, without the HEAD.
 */
export const unsaved = (role, o) =>
  worktrees(role, o)
    .filter((w) => w.unreadable || w.dirty || w.ahead)
    .map(({ head, ...w }) => w);
/**
 * The role's newest transcript, which is this conversation's.
 * @param {string} [base] The projects folder of the role's Claude Code configuration.
 * @returns {string | null} The path of the newest .jsonl, or null when there is none.
 */
export function latestTranscript(
  base = join(process.env.CLAUDE_CONFIG_DIR || join(process.env.HOME || '', '.claude'), 'projects'),
) {
  let best = null;
  try {
    for (const d of readdirSync(base)) {
      let fs = [];
      try {
        fs = readdirSync(join(base, d));
      } catch {
        continue;
      }
      for (const f of fs.filter((x) => x.endsWith('.jsonl'))) {
        const p = join(base, d, f),
          m = statSync(p).mtimeMs;
        if (!best || m > best.m) {
          best = { p, m };
        }
      }
    }
  } catch {}
  return best?.p || null;
}
/**
 * The worktree's commits that are not on GitHub (#348): the ones missing from `origin/<branch>`; without that remote branch, the ones not in
 * any remote. Never reads `@{u}`: a branch created from `origin/develop` tracks develop, and every commit of it looked unpushed.
 * @param {string} path The worktree.
 * @param {string} branch Its branch ('' = detached HEAD: counts what is in no remote).
 * @returns {number} How many commits were not pushed.
 */
export function unpushed(path, branch) {
  const remote = branch ? `refs/remotes/origin/${branch}` : '';
  const has = remote && git(path, 'rev-parse', '--verify', '--quiet', remote).status === 0;
  const r = has
    ? git(path, 'rev-list', '--count', `${remote}..HEAD`)
    : git(path, 'rev-list', '--count', 'HEAD', '--not', '--remotes');
  return Number(r.stdout.trim() || 0);
}
/**
 * The role's worktrees with the state of each one: changes on disk, commits ahead of the remote and HEAD.
 * @param {string} role The owner role (by the home in the new session, by the branch mark outside it).
 * @param {{ repo: string }} opts `repo`: the main clone.
 * @returns {Array<{ path: string, branch: string, dirty: number | null, ahead: number | null, head?: string,
 *   unreadable?: boolean }>} One item per worktree; without access, `unreadable` and null counts.
 */
export function worktrees(role, { repo }) {
  const out = [];
  const wt = git(repo, 'worktree', 'list', '--porcelain')
    .stdout.split('\n\n')
    .map((b) => ({ path: /^worktree (.+)$/m.exec(b)?.[1], branch: /^branch refs\/heads\/(.+)$/m.exec(b)?.[1] }))
    .filter((w) => w.path && w.branch);
  for (const w of wt) {
    // Owner: in the new session (F2.2) the worktree is in the role's home; outside it, the branch.<b>.fsd-agent mark.
    const owner = w.path.startsWith(`${process.env.FSD_ROLE_HOME_PREFIX || '/home/fsd-'}${role}/`)
      ? role
      : markGet(w.branch, 'agent', { cwd: repo });
    if (owner !== role) {
      continue;
    }
    if (spawnSync('test', ['-r', w.path]).status !== 0) {
      out.push({ path: w.path, branch: w.branch, dirty: null, ahead: null, unreadable: true });
      continue;
    } // no access: cannot say it is clean
    const dirty = git(w.path, 'status', '--porcelain').stdout.trim().split('\n').filter(Boolean).length;
    const ahead = unpushed(w.path, w.branch);
    const head = git(w.path, 'rev-parse', '--short', 'HEAD').stdout.trim();
    out.push({ path: w.path, branch: w.branch, dirty, ahead, head });
  }
  return out;
}
/**
 * The conversation blew up: the last response is the API size error (synthetic message). No turn in it works again.
 * @param {string} transcript Path of the session's .jsonl transcript.
 * @returns {boolean} True when the last assistant response is that error.
 */
export function blownOf(transcript) {
  let blown = false;
  try {
    for (const l of readFileSync(transcript, 'utf8').split('\n')) {
      if (!l.includes('"assistant"')) {
        continue;
      }
      let j;
      try {
        j = JSON.parse(l);
      } catch {
        continue;
      }
      if (j?.type !== 'assistant' || j.isSidechain) {
        continue;
      }
      blown =
        j.message?.model === '<synthetic>' &&
        /Prompt is too long|Context limit reached/i.test(JSON.stringify(j.message.content || ''));
    }
  } catch {}
  return blown;
}
export function ctxOf(transcript) {
  let last = 0;
  try {
    for (const l of readFileSync(transcript, 'utf8').split('\n')) {
      if (!l.includes('"usage"')) {
        continue;
      }
      let j;
      try {
        j = JSON.parse(l);
      } catch {
        continue;
      }
      const u = j.message?.usage;
      if (j.type === 'assistant' && u) {
        last =
          (u.input_tokens || 0) +
          (u.cache_read_input_tokens || 0) +
          (u.cache_creation_input_tokens || 0) +
          (u.output_tokens || 0);
      }
    }
  } catch {}
  return last;
}
