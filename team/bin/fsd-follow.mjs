// fsd-follow.mjs — the main checkout follows origin/develop (#173). No side effects on import; tested in fsd-follow.test.mjs.
//   checkoutState(repo)       { state: 'ok'|'behind'|'other-branch'|'dirty'|'error', behind, branch, msg }  read only
//   followDevelop(repo)       state + if 'behind' (on develop, clean tree): git merge --ff-only origin/develop → { ...state, moved: true }
// Never touches another branch or a dirty tree; with local commits of its own the ff-only also refuses by itself. The caller fetches first.
import { spawnSync } from 'node:child_process';

const git = (repo, args) => {
  const r = spawnSync('git', ['-C', repo, ...args], { encoding: 'utf8', timeout: 60000 });
  return {
    ok: r.status === 0,
    out: (r.stdout || '').trim(),
    err: (r.stderr || '').trim().split('\n')[0].slice(0, 200),
  };
};

/**
 * Reads, without changing anything, whether the main checkout can follow origin/develop. Does not fetch: the caller does.
 * @param {string} repo Path of the main checkout.
 * @returns {{ state: 'ok' | 'behind' | 'other-branch' | 'dirty' | 'error', branch: string, behind: number, msg: string }}
 *   `ok`: on develop and up to date (`msg` empty) · `behind`: on develop, clean, `behind` commits behind · `other-branch`:
 *   on another branch or detached · `dirty`: behind with local changes · `error`: could not compare. `msg` is the line to log.
 */
export function checkoutState(repo) {
  const br = git(repo, ['symbolic-ref', '--short', '-q', 'HEAD']);
  if (!br.ok) {
    return {
      state: 'other-branch',
      branch: '(detached)',
      behind: 0,
      msg: 'main checkout off develop (detached HEAD): not updating',
    };
  }
  if (br.out !== 'develop') {
    return {
      state: 'other-branch',
      branch: br.out,
      behind: 0,
      msg: `main checkout on ${br.out}, not on develop: not updating`,
    };
  }
  const n = git(repo, ['rev-list', '--count', 'HEAD..origin/develop']);
  if (!n.ok) {
    return {
      state: 'error',
      branch: 'develop',
      behind: 0,
      msg: `main checkout: could not compare with origin/develop (${n.err})`,
    };
  }
  const behind = Number(n.out);
  if (!behind) {
    return { state: 'ok', branch: 'develop', behind: 0, msg: '' };
  }
  const dirty = git(repo, ['status', '--porcelain', '-uno']);
  if (!dirty.ok || dirty.out) {
    return {
      state: 'dirty',
      branch: 'develop',
      behind,
      msg: `main checkout behind develop (${behind} commits) with local changes: not updating`,
    };
  }
  return { state: 'behind', branch: 'develop', behind, msg: `main checkout behind develop (${behind} commits)` };
}

/**
 * Moves the main checkout up to origin/develop when {@link checkoutState} says `behind`, with `git merge --ff-only`. Never
 * touches another branch or a dirty tree; with local commits of its own the ff-only refuses by itself.
 * @param {string} repo Path of the main checkout.
 * @returns {{ state: string, branch: string, behind: number, msg: string, moved?: boolean }} The state of
 *   {@link checkoutState} when not behind; after the merge, `state: 'ok'` with `moved: true`, or `state: 'error'` when the
 *   ff-only was refused.
 */
export function followDevelop(repo) {
  const s = checkoutState(repo);
  if (s.state !== 'behind') {
    return s;
  }
  const m = git(repo, ['merge', '--ff-only', '-q', 'origin/develop']);
  if (!m.ok) {
    return { ...s, state: 'error', msg: `main checkout: ff-only refused (${m.err})` };
  }
  return { ...s, state: 'ok', moved: true, msg: `main checkout moved ${s.behind} commits up to origin/develop` };
}
