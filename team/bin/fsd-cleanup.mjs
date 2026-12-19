// fsd-cleanup.mjs — what fsd-cleanup decides and what each role cleans in its own home (SPEC 1.10 of the native migration).
//   plan({ merged, open, remote, now, mergedMin })   { list: [{ branch, sha, n, ageMin, remote }], skipped: [{ branch, why }] }   pure
//        merged: merged PRs [{ number, headRefName, headRefOid, mergedAt }] · open: branch names with an open PR · remote: Map(name → sha)
//   cleanRole({ repo, home, list })                  in a role's home: [{ branch, done: [steps] } | { branch, why }]; nothing of its own, nothing
// Nothing is forced: a dirty worktree, a commit outside develop or a branch that moved after the merge stay, with the reason.
// CLI (the cleanup verb of fsd-session-exec, as the role): node fsd-cleanup.mjs role <file.json>   prints the cleanRole JSON
import { readFileSync, existsSync, realpathSync } from 'node:fs';
import { join, sep, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { markSet } from './fsd-mark.mjs';

export const PROTECTED = new Set(['main', 'develop', 'HEAD']);
export const SAFE = /^(?![-/])(?!.*(?:\.\.|\/\/|@\{|\.lock(?:\/|$)))[A-Za-z0-9._/-]+(?<![/.])$/;
const SHA = /^[0-9a-f]{40}$/;
export const valid = (x) =>
  !!x &&
  typeof x === 'object' &&
  typeof x.branch === 'string' &&
  SAFE.test(x.branch) &&
  !PROTECTED.has(x.branch) &&
  SHA.test(x.sha || '');

/**
 * Decides which merged branches can be cleaned. Pure. The newest merge of each name wins (a reused branch has several PRs);
 * protected names, branches with an open PR, merges younger than `mergedMin` and branches that moved after the merge are
 * skipped, with the reason.
 * @param {{ merged?: Array<{ number: number, headRefName: string, headRefOid: string, mergedAt: string }>, open?: string[], remote?: Map<string, string>, now: number, mergedMin: number | string }} input
 *   `merged`: the merged PRs · `open`: branch names with an open PR · `remote`: remote branch name to its sha · `now`: the
 *   current time in milliseconds · `mergedMin`: minimum minutes since the merge.
 * @returns {{ list: Array<{ branch: string, sha: string, n: number, ageMin: number, remote: boolean }>, skipped: Array<{ branch: string, why: string }> }}
 *   `list`: the branches to clean, with the merged commit, the PR number, the age in minutes and whether the remote branch
 *   still exists · `skipped`: the branches left alone and why.
 */
export function plan({ merged = [], open = [], remote = new Map(), now, mergedMin }) {
  const list = [],
    skipped = [],
    busy = new Set(open),
    seen = new Set();
  // The newest merge of each name wins: a reused branch has several PRs.
  for (const p of [...merged].sort((a, b) => Date.parse(b.mergedAt) - Date.parse(a.mergedAt))) {
    const branch = p.headRefName;
    if (!branch || seen.has(branch) || PROTECTED.has(branch)) {
      continue;
    }
    seen.add(branch);
    const skip = (why) => skipped.push({ branch, why });
    const at = Date.parse(p.mergedAt);
    if (!valid({ branch, sha: p.headRefOid })) {
      skip('name or commit out of pattern');
      continue;
    }
    if (busy.has(branch)) {
      skip('open PR');
      continue;
    }
    if (!Number.isFinite(at)) {
      skip('no merge time');
      continue;
    }
    const ageMin = Math.floor((now - at) / 60000);
    if (ageMin < Number(mergedMin)) {
      skip(`merged ${ageMin} min ago (minimum ${mergedMin})`);
      continue;
    }
    const there = remote.get(branch);
    if (there && there !== p.headRefOid) {
      skip('the branch has a commit after the merge');
      continue;
    }
    list.push({ branch, sha: p.headRefOid, n: p.number, ageMin, remote: !!there });
  }
  return { list, skipped };
}

const real = (p) => {
  try {
    return realpathSync(p);
  } catch {
    return resolve(p);
  }
};
/**
 * Cleans, in a role's home, the local branches (and their worktrees under `~/wt`) that {@link plan} listed. Nothing is
 * forced: a dirty worktree, a worktree outside `~/wt`, a commit outside develop or a branch that moved stays, with the reason.
 * Entries that are invalid or that are not local branches of `repo` are ignored. Runs git (fetches develop from origin).
 * @param {{ repo: string, home: string, list: Array<{ branch: string, sha: string }> }} input `repo`: the role's clone ·
 *   `home`: the role's home · `list`: the `list` of {@link plan}.
 * @returns {Array<{ branch: string, done: string[] } | { branch: string, why: string }>} Per branch, the steps done
 *   (`worktree`, `local branch`) or why it stayed. Empty when none of the branches is local.
 * @throws {Error} When the local branches of `repo` cannot be read.
 */
export function cleanRole({ repo, home, list }) {
  const git = (cwd, ...a) => {
    const r = spawnSync('git', ['-C', cwd, ...a], { encoding: 'utf8', timeout: 120000 });
    return {
      ok: r.status === 0,
      out: (r.stdout || '').trim(),
      err: (r.stderr || r.error?.code || '').trim().split('\n')[0].slice(0, 160),
    };
  };
  const heads = git(repo, 'for-each-ref', '--format=%(refname:short) %(objectname)', 'refs/heads');
  if (!heads.ok) {
    throw new Error(`could not read the branches of ${repo}: ${heads.err}`);
  }
  const local = new Map(
    heads.out
      .split('\n')
      .filter(Boolean)
      .map((l) => {
        const i = l.lastIndexOf(' ');
        return [l.slice(0, i), l.slice(i + 1)];
      }),
  );
  const trees = new Map(
    git(repo, 'worktree', 'list', '--porcelain')
      .out.split('\n\n')
      .map((b) => [/^branch refs\/heads\/(.+)$/m.exec(b)?.[1], /^worktree (.+)$/m.exec(b)?.[1]])
      .filter(([b, p]) => b && p),
  );
  const out = [],
    mine = (Array.isArray(list) ? list : []).filter((x) => valid(x) && local.has(x.branch));
  if (!mine.length) {
    return out;
  }
  if (!git(repo, 'fetch', '-q', '--no-write-fetch-head', 'origin', 'develop:refs/remotes/origin/develop').ok) {
    return mine.map((x) => ({ branch: x.branch, why: 'fetch of develop failed' }));
  }
  for (const { branch } of mine) {
    const tip = local.get(branch),
      path = trees.get(branch),
      skip = (why) => out.push({ branch, why });
    if (!git(repo, 'merge-base', '--is-ancestor', tip, 'refs/remotes/origin/develop').ok) {
      skip('commit outside develop');
      continue;
    }
    const done = [];
    if (path && existsSync(path)) {
      if (!(real(path) + sep).startsWith(real(join(home, 'wt')) + sep)) {
        skip(`worktree outside ~/wt (${path})`);
        continue;
      }
      const st = git(path, 'status', '--porcelain');
      if (!st.ok) {
        skip(`could not read the worktree: ${st.err}`);
        continue;
      }
      if (st.out) {
        skip('worktree with modified or new files');
        continue;
      }
      const rm = git(repo, 'worktree', 'remove', path);
      if (!rm.ok) {
        skip(`worktree remove: ${rm.err}`);
        continue;
      }
      done.push('worktree');
    }
    git(repo, 'worktree', 'prune');
    // With the expected commit: if the branch moved in the meantime, git refuses.
    const del = git(repo, 'update-ref', '-d', `refs/heads/${branch}`, tip);
    if (!del.ok) {
      skip(`branch: ${del.err}`);
      continue;
    }
    try {
      markSet(branch, { issue: null, agent: null }, { repo });
    } catch {}
    out.push({ branch, done: [...done, 'local branch'] });
  }
  return out;
}
if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [cmd, file] = process.argv.slice(2);
  if (cmd !== 'role' || !file) {
    console.error('usage: node fsd-cleanup.mjs role <file.json>');
    process.exit(2);
  }
  try {
    console.log(
      JSON.stringify(
        cleanRole({ repo: process.env.FSD_REPO, home: process.env.HOME, list: JSON.parse(readFileSync(file, 'utf8')) }),
      ),
    );
  } catch (e) {
    console.error(`fsd-cleanup: ${String(e.message).split('\n')[0]}`);
    process.exit(1);
  }
}
