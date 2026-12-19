// fsd-commitlint.mjs — the commitlint of the main clone, for whoever checks commit messages (fsd-pr open, fsd-handoff).
//   commitlintBin()               path of the binary; when missing, runs npm ci once (L.die with 2 or 3 if that fails)
//   lintMessage(msg, { issue, dir }) checks a message with the commitlint.config.mjs of dir (or of the main clone):
//                                 { ok, problems: [✖ lines] }
import * as L from './fsd-lib.mjs';
import { existsSync, mkdirSync, rmdirSync, statSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';

/**
 * Path of commitlint, which comes from the devDependencies of the main clone. When missing, runs npm ci once (lock in
 * .git/fsd-npm-ci.lock against two fsd-pr at the same time, with a deadline) and checks again: no retry.
 * @returns {string} The `node_modules/.bin/commitlint` executable of the main clone; without it, exits with an error.
 */
export function commitlintBin() {
  const bin = join(L.REPO_DIR, 'node_modules', '.bin', 'commitlint');
  if (existsSync(bin)) {
    return bin;
  }
  const pkg = join(L.REPO_DIR, 'package.json');
  if (!existsSync(pkg)) {
    L.die(`commitlint is missing and there is no package.json in ${L.REPO_DIR} (is FSD_REPO right?)`, 2);
  }
  const lock = join(L.REPO_DIR, '.git', 'fsd-npm-ci.lock'),
    WAIT_MS = 10 * 60000,
    deadline = Date.now() + WAIT_MS;
  for (;;) {
    try {
      mkdirSync(lock);
      break;
    } catch (e) {
      if (e.code !== 'EEXIST') {
        L.die(`could not create ${lock}: ${e.code}`, 3);
      }
      let age = 0;
      try {
        age = Date.now() - statSync(lock).mtimeMs;
      } catch {
        continue;
      }
      if (age > WAIT_MS) {
        try {
          rmdirSync(lock);
        } catch (x) {
          L.die(`stale lock ${lock} cannot be removed (${x.code}): delete it by hand`, 3);
        }
        continue;
      } // an npm ci that died
      if (Date.now() > deadline) {
        L.die(`another npm ci has been running in ${L.REPO_DIR} for more than 10 min; try again`, 3);
      }
      spawnSync('sleep', ['5']);
    }
  }
  let r = null;
  if (!existsSync(bin)) {
    // another fsd-pr may have installed it while we waited
    console.log(`commitlint is missing: running npm ci in ${L.REPO_DIR} (once)…`);
    r = spawnSync('npm', ['ci', '--no-audit', '--no-fund'], {
      cwd: L.REPO_DIR,
      encoding: 'utf8',
      timeout: WAIT_MS,
      killSignal: 'SIGKILL',
    });
  }
  try {
    rmdirSync(lock);
  } catch {} // releases the lock before any exit
  if (r && (r.error || r.status !== 0)) {
    L.die(
      `npm ci failed in ${L.REPO_DIR}: ${L.firstLine(r.stderr || r.stdout || String(/** @type {NodeJS.ErrnoException | undefined} */ (r.error)?.code || r.signal))}`,
      3,
    );
  }
  if (!existsSync(bin)) {
    L.die(
      `npm ci finished but commitlint did not come: the package.json of ${L.REPO_DIR} does not have it (update develop with git pull)`,
      2,
    );
  }
  return bin;
}
/**
 * Checks a commit message with the commitlint.config.mjs of the worktree (or of the main clone).
 * @param {string} msg The whole message (header, body and footer).
 * @param {{ issue?: number | string, dir?: string }} [opts] `issue`: the task whose (#n) the header must carry;
 *   `dir`: the worktree where the commit will be made.
 * @returns {{ ok: boolean, problems: string[] }} `ok` when it passes; `problems`: the ✖ lines of commitlint.
 */
export function lintMessage(msg, { issue, dir } = {}) {
  const bin = commitlintBin();
  const cfg = [dir && join(dir, 'commitlint.config.mjs'), join(L.REPO_DIR, 'commitlint.config.mjs')].find(
    (p) => p && existsSync(p),
  );
  const r = spawnSync(bin, cfg ? ['--config', cfg] : [], {
    input: msg,
    cwd: dir || L.REPO_DIR,
    encoding: 'utf8',
    env: { ...process.env, FSD_ISSUE: issue ? String(issue) : '' },
    timeout: 90000,
    killSignal: 'SIGKILL',
  });
  const problems = `${r.stdout || ''}\n${r.stderr || ''}`
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.startsWith('✖') && !/found \d+ problems/.test(l));
  const ok = r.status === 0 && !r.error;
  if (!ok && !problems.length) {
    problems.push(
      `✖ commitlint: ${L.firstLine(r.stderr || r.stdout || String(/** @type {NodeJS.ErrnoException | undefined} */ (r.error)?.code || r.signal))}`,
    );
  }
  return { ok, problems };
}
