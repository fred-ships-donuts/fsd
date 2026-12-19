#!/usr/bin/env node
// fsd-profile.mjs <profile/.claude.json> <repo> — first start with no human (#161): writes, idempotently, the onboarding and
// trust state in the agent profile's .claude.json: hasCompletedOnboarding and, per project, hasTrustDialogAccepted
// (the repo and .claude/worktrees/*). It only adds: it never undoes a key that already exists. With no change, it does not rewrite the file.
import { realpathSync } from 'node:fs';
import { readFileSync, writeFileSync, renameSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * The paths the agent must trust: the repo and each folder in .claude/worktrees.
 * @param {string} repo Repository path.
 * @returns {string[]} The repo first, then its worktrees.
 */
export function trustedPaths(repo) {
  const w = join(repo, '.claude', 'worktrees');
  let sub = [];
  try {
    sub = readdirSync(w, { withFileTypes: true })
      .filter((e) => e.isDirectory())
      .map((e) => join(w, e.name));
  } catch {}
  return [repo, ...sub];
}
/**
 * Adds the first-run keys to a .claude.json (pure).
 * @param {object} json The current .claude.json content.
 * @param {string[]} paths Projects that get hasTrustDialogAccepted.
 * @param {string} [version] Claude version for lastOnboardingVersion, when missing.
 * @returns {{json: object, changed: boolean}} The new content and whether anything changed.
 */
export function withFirstRun(json, paths, version) {
  const j = { ...json };
  let changed = false;
  if (j.hasCompletedOnboarding !== true) {
    j.hasCompletedOnboarding = true;
    changed = true;
  }
  if (version && !j.lastOnboardingVersion) {
    j.lastOnboardingVersion = version;
    changed = true;
  }
  const projects = { ...(j.projects || {}) };
  for (const p of paths) {
    if (projects[p]?.hasTrustDialogAccepted !== true) {
      projects[p] = { ...(projects[p] || {}), hasTrustDialogAccepted: true };
      changed = true;
    }
  }
  j.projects = projects;
  return { json: j, changed };
}
/**
 * Writes the first-run state to the profile file. Runs only when the wrapper starts, before claude opens: the rename does not race
 * with it rewriting the .claude.json. Worktrees created later stay untrusted until the next start (fsd-dev start does not pass here).
 * @param {string} file Path of the profile's .claude.json.
 * @param {string} repo Repository path.
 * @param {string} [version] Claude version for lastOnboardingVersion.
 * @returns {'written'|'current'|'unreadable'} What happened to the file.
 */
export function ensureFirstRun(file, repo, version) {
  let cur = {};
  if (existsSync(file)) {
    try {
      cur = JSON.parse(readFileSync(file, 'utf8'));
    } catch {
      return 'unreadable';
    }
  } // unreadable file: leave it alone
  const { json, changed } = withFirstRun(cur, trustedPaths(repo), version);
  if (!changed) {
    return 'current';
  }
  const t = `${file}.${process.pid}.tmp`;
  writeFileSync(t, JSON.stringify(json, null, 2) + '\n', { mode: 0o600 });
  renameSync(t, file);
  return 'written';
}
if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [file, repo, version] = process.argv.slice(2);
  if (!file || !repo) {
    console.error('usage: fsd-profile.mjs <.claude.json> <repo> [version]');
    process.exit(2);
  }
  const r = ensureFirstRun(file, repo, version);
  console.log(r);
  process.exit(r === 'unreadable' ? 1 : 0);
}
