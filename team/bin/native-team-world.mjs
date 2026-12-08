// native-team-world.mjs: the world of the integration scenarios of the native team (native-team-*.test.mjs). The real
// supervisor (fsd-dispatch round, as a process) with simulated agents (setup/fake-agent) that run the real commands in a real
// git repository, against a fake GitHub, board and claude. Split out of native-team.test.mjs so the scenarios run in parallel files.
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, readdirSync, existsSync, mkdirSync, rmSync } from 'node:fs';
import { spawnSync, spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { REQUIRED_CI } from './fsd-lib.mjs';
const BIN = dirname(fileURLToPath(import.meta.url)),
  SETUP = join(BIN, '..', 'setup'),
  MIN = 60000;
const { STAGE: COL } = await import('./fsd-stages.mjs');
/**
 * Reads a JSON file, or gives the default when it is missing or not valid JSON.
 *
 * @param {string} f Path of the file.
 * @param {any} [d] Value returned when the file can't be read or parsed.
 * @returns {any} The parsed content, or `d`.
 */
const json = (f, d) => {
  try {
    return JSON.parse(readFileSync(f, 'utf8'));
  } catch {
    return d;
  }
};
/**
 * Labels in the shape the fake GitHub returns.
 *
 * @param {...string} l Names of the labels.
 * @returns {{ name: string }[]} One object per label.
 */
const L = (...l) => l.map((name) => ({ name }));
/**
 * An open issue of the fake GitHub, size S, with two acceptance items.
 *
 * @param {number} n Number of the issue.
 * @param {Record<string, any>} [o] Fields that override the defaults.
 * @returns {Record<string, any>} The issue.
 */
const issue = (n, o = {}) => ({
  number: n,
  title: `Tarefa ${n}`,
  body: '## What\nx\n\n## Acceptance\n1. faz a\n2. faz b\n',
  state: 'OPEN',
  labels: L('size:S'),
  comments: [],
  ...o,
});
/**
 * An open, mergeable PR of the fake GitHub into `develop`, with every required CI job green.
 *
 * @param {number} number Number of the PR.
 * @param {string} who Role that opened it, or `fred` for the author.
 * @param {Record<string, any>} [o] Fields that override the defaults.
 * @returns {Record<string, any>} The PR.
 */
const PR = (number, who, o = {}) => ({
  number,
  title: `pr ${number}`,
  body: '',
  state: 'OPEN',
  isDraft: false,
  baseRefName: 'develop',
  headRefName: `docs/${number}`,
  headRefOid: 'a'.repeat(40),
  author: { login: who === 'fred' ? 'fredericojacobi' : `app/fsd-${who}` },
  files: [],
  diff: '',
  reviews: [],
  comments: [],
  reviewRequests: [],
  statusCheckRollup: REQUIRED_CI.map((name) => ({
    workflowName: 'regression',
    name,
    status: 'COMPLETED',
    conclusion: 'SUCCESS',
  })),
  mergeable: 'MERGEABLE',
  mergeCommit: null,
  url: 'u',
  ...o,
});

/**
 * Builds the world of a scenario in a temporary dir: state, homes, a git repository with a bare remote, the fake GitHub,
 * board and claude, and the simulated agents (`setup/fake-agent`). Each `round` runs the real supervisor once.
 *
 * @param {{ issues?: Record<string, any>, prs?: Record<string, any>, board?: Record<string, string>,
 *   plan?: Record<string, any>, ctx?: any }} [opts] Issues and PRs of the fake GitHub, the board (number → column),
 *   the plan the simulated agents follow, and the context the fake claude reports.
 * @returns {Record<string, any>} The handle of the world: `round`, `until`, `gh`, `col`, `move`, `acts`, `turns` and the
 *   other readers and writers of its state.
 */
function team({ issues = {}, prs = {}, board = {}, plan = {}, ctx } = {}) {
  const w = mkdtempSync(join(tmpdir(), 'team-')),
    st = join(w, 'st'),
    home = join(w, 'home'),
    repo = join(w, 'repo'),
    stub = join(w, 'stub'),
    ag = join(w, 'agent');
  for (const d of [st, home, stub, ag, join(home, 'wt')]) {
    mkdirSync(d);
  }
  const g = (cwd, ...a) => {
    const r = spawnSync('git', ['-C', cwd, '-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { encoding: 'utf8' });
    if (r.status !== 0) {
      throw new Error(a.join(' ') + r.stderr);
    }
    return r.stdout.trim();
  };
  spawnSync('git', ['init', '-q', '--bare', '-b', 'develop', join(w, 'o.git')]);
  spawnSync('git', ['init', '-q', '-b', 'develop', repo]);
  writeFileSync(join(repo, 'base'), 'x');
  g(repo, 'add', '-A');
  g(repo, 'commit', '-q', '-m', 'a');
  g(repo, 'remote', 'add', 'origin', join(w, 'o.git'));
  g(repo, 'push', '-q', '-u', 'origin', 'develop');
  mkdirSync(join(repo, 'node_modules', '.bin'), { recursive: true });
  writeFileSync(join(repo, 'node_modules', '.bin', 'commitlint'), '#!/bin/sh\nexit 0\n', { mode: 0o755 });
  writeFileSync(join(repo, '.git', 'info', 'exclude'), 'node_modules\n');
  writeFileSync(join(st, 'gh.json'), JSON.stringify({ issues, prs }));
  writeFileSync(join(st, 'board.json'), JSON.stringify(board));
  writeFileSync(join(ag, 'plan.json'), JSON.stringify(plan));
  if (ctx) {
    writeFileSync(join(ag, 'ctx.json'), JSON.stringify(ctx));
  }
  const bin = join(w, 'bin');
  mkdirSync(bin);
  for (const c of ['notify-send', 'powershell.exe']) {
    writeFileSync(join(bin, c), '#!/bin/sh\nexit 1\n', { mode: 0o755 });
  } // nenhum aviso na área de trabalho de quem roda
  const env = {
    ...process.env,
    PATH: `${bin}:${process.env.PATH}`,
    HOME: home,
    FSD_STATE: st,
    FSD_GH: join(SETUP, 'fake-gh'),
    FAKE_GH_STATE: join(st, 'gh.json'),
    FAKE_GH_DOWN: join(w, 'down'),
    FSD_BOARD_FAKE: join(st, 'board.json'),
    STUB_CLAUDE_DIR: stub,
    FAKE_AGENT_DIR: ag,
    FSD_CLAUDE: join(SETUP, 'fake-agent'),
    FSD_REPO: repo,
    FSD_SESSION_ALLOW_UNISOLATED: '1',
    FSD_SESSION_POLL_MS: '1',
    FSD_RUNNER: 'session',
    FSD_AGENT: '',
    FSD_STATE_ROOT: '',
    FSD_SESSION_VIA: '',
    FSD_DRY: '',
    CLAUDE_CONFIG_DIR: '',
    FSD_CLEANUP_HOME: home,
    TMPDIR: w,
  };
  let now = Date.now();
  const cmd = (c, args = [], more = {}) =>
    spawnSync(join(BIN, c), args, { encoding: 'utf8', env: { ...env, FSD_NOW: String(now), ...more } });
  const x = {
    w,
    st,
    home,
    repo,
    g,
    ag,
    env,
    cmd,
    out: '',
    now: () => now,
    round: (dt = MIN) => {
      now += dt;
      const r = cmd('fsd-dispatch', ['round']);
      x.out += r.stdout + r.stderr;
      return r;
    },
    until: (ok, max = 25, dt = MIN) => {
      for (let i = 0; i < max; i++) {
        if (ok()) {
          return i;
        }
        x.round(dt);
      }
      assert.ok(ok(), `não chegou em ${max} rodadas\n${x.acts().join('\n')}\n${x.out.slice(-3000)}`);
      return max;
    },
    gh: () => json(join(st, 'gh.json')),
    setGh: (f) => {
      const s = x.gh();
      f(s);
      writeFileSync(join(st, 'gh.json'), JSON.stringify(s));
    },
    col: (n) => json(join(st, 'board.json'))[n],
    move: (n, c) => {
      const b = json(join(st, 'board.json'));
      b[n] = c;
      writeFileSync(join(st, 'board.json'), JSON.stringify(b));
    },
    acts: () => {
      try {
        return readFileSync(join(ag, 'acts'), 'utf8').trim().split('\n');
      } catch {
        return [];
      }
    },
    turns: (role, kind = '') => x.acts().filter((l) => l.startsWith(`${role} turno ${kind}`)).length,
    plan: (p) => writeFileSync(join(ag, 'plan.json'), JSON.stringify(p)),
    d: (f) => json(join(st, 'dispatch', f)),
    put: (f, v) => {
      mkdirSync(join(st, 'dispatch'), { recursive: true });
      writeFileSync(join(st, 'dispatch', f), typeof v === 'string' ? v : JSON.stringify(v));
    },
    hook: (r) => json(join(st, 'session-state', `${r}.json`)),
    journal: () =>
      readFileSync(join(st, 'dispatch', 'journal.jsonl'), 'utf8')
        .trim()
        .split('\n')
        .map((l) => JSON.parse(l)),
    prompts: (r) =>
      (json(join(stub, 'state.json'))?.sessions || []).filter((s) => s.agent === r).map((s) => s.prompts.at(-1)),
    alive: () => (json(join(stub, 'state.json'))?.sessions || []).filter((s) => s.alive && !s.dead).map((s) => s.agent),
    alerts: () => {
      try {
        return readFileSync(join(st, 'ALERT'), 'utf8').trim().split('\n');
      } catch {
        return [];
      }
    },
    down: (on) => (on ? writeFileSync(join(w, 'down'), '') : rmSync(join(w, 'down'), { force: true })),
  };
  return x;
}
/**
 * Condition for `until`: the card is in Done.
 *
 * @param {Record<string, any>} x The world built by `team`.
 * @param {number} n Number of the card.
 * @returns {() => boolean} True once the card is in Done.
 */
const done = (x, n) => () => x.col(n) === COL.done;
/**
 * The PR of the fake GitHub that closes an issue.
 *
 * @param {Record<string, any>} x The world built by `team`.
 * @param {number} n Number of the issue.
 * @returns {Record<string, any> | undefined} The PR whose body has `Closes #n`, if any.
 */
const pr = (x, n) => Object.values(x.gh().prs).find((p) => new RegExp(`Closes #${n}\\b`).test(p.body));
export { BIN, COL, L, MIN, PR, SETUP, done, issue, json, pr, team };
