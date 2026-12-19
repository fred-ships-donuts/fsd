// cmd-world.mjs — the world of the command tests: own state, fake GitHub (fake-gh) and board, and the real command run as a process.
import { mkdtempSync, writeFileSync, readFileSync, readdirSync, mkdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
export const SETUP = dirname(fileURLToPath(import.meta.url)),
  TEAM = join(SETUP, '..'),
  BIN = join(TEAM, 'bin');
export const json = (f, d) => {
  try {
    return JSON.parse(readFileSync(f, 'utf8'));
  } catch {
    return d;
  }
};
export const tmp = (p = 'cmd-') => mkdtempSync(join(tmpdir(), p));
export const exe = (f, body) =>
  writeFileSync(f, body.startsWith('#!') ? body : `#!/bin/sh\n${body}\n`, { mode: 0o755 });
/**
 * The statusCheckRollup of a PR with the whole regression green: one SUCCESS check for each required job (the same as
 * REQUIRED_CI, in fsd-lib.mjs). For a fake PR ready to merge.
 *
 * @type {{ workflowName: string, name: string, status: string, conclusion: string }[]}
 */
export const GREEN = ['build', 'test', 'paths', 'format', 'docs', 'shellcheck'].map((name) => ({
  workflowName: 'regression',
  name,
  status: 'COMPLETED',
  conclusion: 'SUCCESS',
}));
export const RED = GREEN.map((c, i) => (i ? c : { ...c, conclusion: 'FAILURE' }));
export const PR = (number, who, o = {}) => ({
  number,
  title: `pr ${number}`,
  body: '',
  state: 'OPEN',
  isDraft: false,
  baseRefName: 'develop',
  headRefName: 'b',
  headRefOid: 'a'.repeat(40),
  author: { login: who === 'fred' ? 'fred' : `app/fsd-${who}` },
  reviews: [],
  comments: [],
  files: [],
  diff: '',
  reviewRequests: [],
  statusCheckRollup: [],
  mergeable: 'MERGEABLE',
  mergeCommit: null,
  url: 'u',
  ...o,
});
export const RV = (who, state = 'APPROVED', oid = 'a'.repeat(40), o = {}) => ({
  id: who + state + oid.slice(0, 2),
  author: { login: `fsd-${who}` },
  state,
  commit: { oid },
  body: 'x',
  submittedAt: '2026-11-21T11:00:00Z',
  ...o,
});
export const issue = (number, o = {}) => ({
  number,
  title: `t${number}`,
  body: '## What\nx\n\n## Acceptance\n1. a\n2. b\n',
  state: 'OPEN',
  labels: [],
  comments: [],
  ...o,
});
export const labels = (...l) => l.map((name) => ({ name }));
/**
 * A command test world: its own state folder, a fake GitHub (fake-gh) and a fake board, and the real commands run as processes.
 *
 * @param {object} [o] the starting world.
 * @param {object} [o.issues] fake GitHub issues by number.
 * @param {object} [o.prs] fake GitHub PRs by number.
 * @param {object} [o.board] fake board: the column of each card.
 * @param {string} [o.agent] FSD_AGENT of the commands (default stuart).
 * @param {string} [o.runner] FSD_RUNNER of the commands (default session).
 * @param {string} [o.gh] a piece of sh that runs before fake-gh (to fail or answer something else).
 * @returns {object} the state folder, the base environment and helpers to run commands and read or change the state.
 */
export function world({ issues = {}, prs = {}, board = {}, agent = 'stuart', runner = 'session', gh } = {}) {
  const st = tmp();
  writeFileSync(join(st, 'gh.json'), JSON.stringify({ issues, prs }));
  writeFileSync(join(st, 'board.json'), JSON.stringify(board));
  if (gh) {
    exe(join(st, 'gh'), `${gh}\nexec node ${join(SETUP, 'fake-gh')} "$@"`);
  }
  const base = {
    ...process.env,
    HOME: st,
    TMPDIR: st,
    FSD_STATE: st,
    FSD_GH: gh ? join(st, 'gh') : join(SETUP, 'fake-gh'),
    FAKE_GH_STATE: join(st, 'gh.json'),
    FSD_BOARD_FAKE: join(st, 'board.json'),
    FSD_AGENT: agent,
    FSD_RUNNER: runner,
    FSD_STATE_ROOT: '',
    FSD_SESSION_VIA: '',
    FSD_DRY: '',
    CLAUDE_CONFIG_DIR: '',
    FSD_REPO: st,
  };
  const read = (d) => {
    try {
      return readdirSync(join(st, d))
        .sort()
        .map((f) => json(join(st, d, f)));
    } catch {
      return [];
    }
  };
  return {
    st,
    base,
    run: (cmd, args = [], env = {}, input) =>
      spawnSync(...(cmd.endsWith('.mjs') ? [process.execPath, [join(BIN, cmd), ...args]] : [join(BIN, cmd), args]), {
        encoding: 'utf8',
        input,
        env: { ...base, ...env },
      }),
    put: (f, v) => {
      mkdirSync(dirname(join(st, f)), { recursive: true });
      writeFileSync(join(st, f), typeof v === 'string' ? v : JSON.stringify(v));
      return join(st, f);
    },
    outbox: (a) => read(`outbox/${a}`),
    notices: () => read('dispatch/notices'),
    deliveries: (k) => read(`entregas/${k}`),
    gh: () => json(join(st, 'gh.json')),
    setGh: (f) => {
      const s = json(join(st, 'gh.json'));
      f(s);
      writeFileSync(join(st, 'gh.json'), JSON.stringify(s));
    },
    col: (n) => json(join(st, 'board.json'))[n],
  };
}
/**
 * A real git repository with origin and develop, and a fake commitlint that refuses "wip".
 *
 * @returns {object} the folder, the bare origin, the repo, the git helper g and branch(b), which opens a worktree with a commit.
 */
export function gitRepo() {
  const d = tmp('git-'),
    o = join(d, 'o.git'),
    repo = join(d, 'repo');
  const g = (cwd, ...a) => {
    const r = spawnSync(
      'git',
      ['-C', cwd, '-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', ...a],
      { encoding: 'utf8' },
    );
    if (r.status !== 0) {
      throw new Error(`git ${a.join(' ')}: ${r.stderr}`);
    }
    return r.stdout.trim();
  };
  spawnSync('git', ['init', '-q', '--bare', '-b', 'develop', o]);
  spawnSync('git', ['init', '-q', '-b', 'develop', repo]);
  writeFileSync(join(repo, 'f'), 'base\n');
  g(repo, 'add', '-A');
  g(repo, 'commit', '-q', '-m', 'chore: base');
  g(repo, 'remote', 'add', 'origin', o);
  g(repo, 'push', '-q', '-u', 'origin', 'develop');
  mkdirSync(join(repo, 'node_modules', '.bin'), { recursive: true });
  exe(
    join(repo, 'node_modules', '.bin', 'commitlint'),
    'read l; case "$l" in wip*) echo "✖   subject may not be empty"; echo "✖   found 1 problems"; exit 1;; esac',
  );
  writeFileSync(join(repo, '.git', 'info', 'exclude'), 'node_modules\n');
  return {
    d,
    o,
    repo,
    g,
    branch: (b, msg = 'feat: x', file = b.replace('/', '-')) => {
      const dir = join(d, b.replace('/', '-'));
      g(repo, 'worktree', 'add', '-q', '--no-track', dir, '-b', b, 'origin/develop');
      writeFileSync(join(dir, file), b);
      g(dir, 'add', '-A');
      g(dir, 'commit', '-q', '-m', msg);
      return dir;
    },
  };
}
