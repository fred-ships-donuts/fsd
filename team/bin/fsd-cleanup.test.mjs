import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  mkdtempSync,
  writeFileSync,
  readFileSync,
  readdirSync,
  existsSync,
  mkdirSync,
  chmodSync,
  rmSync,
  symlinkSync,
} from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const BIN = dirname(fileURLToPath(import.meta.url)),
  SETUP = join(BIN, '..', 'setup');
const json = (f, d) => {
  try {
    return JSON.parse(readFileSync(f, 'utf8'));
  } catch {
    return d;
  }
};
const { STAGE: COL } = await import('./fsd-stages.mjs');
// Fake GitHub and board, own state; the command is the real one, as a process.
function world({ issues = {}, prs = {}, board = {}, agent = 'stuart', gh } = {}) {
  const st = mkdtempSync(join(tmpdir(), 'cmd-'));
  writeFileSync(join(st, 'gh.json'), JSON.stringify({ issues, prs }));
  writeFileSync(join(st, 'board.json'), JSON.stringify(board));
  if (gh) {
    writeFileSync(join(st, 'gh'), `#!/bin/sh\n${gh}\nexec node ${join(SETUP, 'fake-gh')} "$@"\n`, { mode: 0o755 });
  }
  const base = {
    ...process.env,
    HOME: st,
    FSD_STATE: st,
    FSD_GH: gh ? join(st, 'gh') : join(SETUP, 'fake-gh'),
    FAKE_GH_STATE: join(st, 'gh.json'),
    FSD_BOARD_FAKE: join(st, 'board.json'),
    FSD_AGENT: agent,
    FSD_RUNNER: 'session',
    FSD_STATE_ROOT: '',
    FSD_SESSION_VIA: '',
    FSD_DRY: '',
    CLAUDE_CONFIG_DIR: '',
    FSD_REPO: st,
  };
  const run = (cmd, args, env = {}, input) =>
    spawnSync(join(BIN, cmd), args, { encoding: 'utf8', input, env: { ...base, ...env } });
  const outbox = (a) => {
    try {
      return readdirSync(join(st, 'outbox', a))
        .sort()
        .map((f) => json(join(st, 'outbox', a, f)));
    } catch {
      return [];
    }
  };
  const notices = () => {
    try {
      return readdirSync(join(st, 'dispatch', 'notices'))
        .sort()
        .map((f) => json(join(st, 'dispatch', 'notices', f)));
    } catch {
      return [];
    }
  };
  return {
    st,
    base,
    run,
    outbox,
    notices,
    lease: (a) => json(join(st, 'leases', `${a}.json`)),
    gh: () => json(join(st, 'gh.json')),
    col: (n) => json(join(st, 'board.json'))[n],
  };
}
const PR = (number, who, o = {}) => ({
  number,
  title: 't',
  body: '',
  state: 'OPEN',
  isDraft: false,
  baseRefName: 'develop',
  headRefName: 'b',
  headRefOid: 'h1',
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
const RV = (who, state = 'APPROVED', oid = 'h1') => ({
  id: who + state,
  author: { login: `fsd-${who}` },
  state,
  commit: { oid },
  body: 'x',
});
const issue = (number, o = {}) => ({
  number,
  title: `t${number}`,
  body: '## Acceptance\n- a',
  state: 'OPEN',
  labels: [],
  comments: [],
  ...o,
});

const C = await import('./fsd-cleanup.mjs');
const NOW = Date.parse('2026-11-25T12:00:00Z'),
  AGO = (m) => new Date(NOW - m * 60000).toISOString(),
  H = (c) => c.repeat(40);
const p = (branch, o = {}) => ({ number: 1, headRefName: branch, headRefOid: H('a'), mergedAt: AGO(61), ...o });
test('plan: only what was merged long enough ago, is closed, safe, and did not move after the merge', () => {
  const go = (merged, o = {}) =>
    C.plan({ merged: [].concat(merged), now: NOW, mergedMin: 60, remote: new Map([['fix/1', H('a')]]), ...o });
  assert.deepEqual(go(p('fix/1')).list, [{ branch: 'fix/1', sha: H('a'), n: 1, ageMin: 61, remote: true }]);
  assert.equal(go(p('fix/2')).list[0].remote, false);
  assert.equal(go(p('fix/1', { mergedAt: AGO(60) })).list.length, 1);
  for (const [x, o, re] of [
    [p('fix/1', { mergedAt: AGO(59) }), {}, /merged 59 min ago/],
    [p('fix/1'), { open: ['fix/1'] }, /open PR/],
    [p('fix/1', { mergedAt: 'x' }), {}, /no merge time/],
    [p('fix/1'), { remote: new Map([['fix/1', H('b')]]) }, /commit after the merge/],
    [p('a b'), {}, /out of pattern/],
    [p('fix/1', { headRefOid: 'x' }), {}, /out of pattern/],
  ]) {
    const r = go(x, o);
    assert.deepEqual(r.list, []);
    assert.match(r.skipped[0].why, re);
  }
  for (const b of ['main', 'develop', 'HEAD', '', null]) {
    assert.deepEqual(go(p(b)), { list: [], skipped: [] });
  }
  const two = go([p('fix/1', { number: 1, mergedAt: AGO(500), headRefOid: H('c') }), p('fix/1', { number: 2 })]);
  assert.deepEqual(
    two.list.map((x) => x.n),
    [2],
  );
  assert.deepEqual(C.plan({ now: NOW, mergedMin: 1 }), { list: [], skipped: [] });
});
test('valid: no name that git or a path could read as something else', () => {
  for (const b of [
    '-x',
    '/x',
    'a..b',
    'a//b',
    'a@{1}',
    'a b',
    'a;b',
    '$(id)',
    'x/',
    'x.',
    'a.lock',
    'a.lock/b',
    '~x',
    'main',
    'develop',
    '',
    5,
    null,
  ]) {
    assert.equal(C.valid({ branch: b, sha: H('a') }), false, String(b));
  }
  for (const b of ['fix/1-a', 'docs/x.y', 'a_b']) {
    assert.equal(C.valid({ branch: b, sha: H('a') }), true, b);
  }
  for (const s of ['', H('A'), 'abc', null]) {
    assert.equal(C.valid({ branch: 'x', sha: s }), false);
  }
  for (const x of [null, 'x', 5]) {
    assert.equal(C.valid(x), false);
  }
});

// A real role clone: origin, develop and branches with a worktree in ~/wt.
function clone() {
  const d = mkdtempSync(join(tmpdir(), 'cl-')),
    home = join(d, 'home'),
    repo = join(home, 'repo'),
    o = join(d, 'o.git');
  mkdirSync(join(home, 'wt'), { recursive: true });
  const g = (cwd, ...a) => {
    const r = spawnSync('git', ['-C', cwd, '-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { encoding: 'utf8' });
    if (r.status !== 0) {
      throw new Error(a.join(' ') + r.stderr);
    }
    return r.stdout.trim();
  };
  spawnSync('git', ['init', '-q', '--bare', '-b', 'develop', o]);
  spawnSync('git', ['init', '-q', '-b', 'develop', repo]);
  g(repo, 'commit', '-q', '--allow-empty', '-m', 'a');
  g(repo, 'remote', 'add', 'origin', o);
  g(repo, 'push', '-q', 'origin', 'develop');
  const branch = (b, { merge = true, wt = true, push = true } = {}) => {
    const path = join(home, 'wt', b.replace('/', '-'));
    g(repo, 'worktree', 'add', '-q', path, '-b', b, 'origin/develop');
    writeFileSync(join(path, b.replace('/', '-')), 'x');
    g(path, 'add', '-A');
    g(path, 'commit', '-q', '-m', b);
    const sha = g(path, 'rev-parse', 'HEAD');
    if (push) {
      g(repo, 'push', '-q', 'origin', b);
    }
    if (merge) {
      g(repo, 'merge', '-q', '--no-ff', '-m', 'm', b);
      g(repo, 'push', '-q', 'origin', 'develop');
    }
    if (!wt) {
      g(repo, 'worktree', 'remove', path);
    }
    return { branch: b, sha, path };
  };
  const has = (b) => spawnSync('git', ['-C', repo, 'rev-parse', '-q', '--verify', 'refs/heads/' + b]).status === 0;
  return { d, home, repo, o, g, branch, has, run: (list) => C.cleanRole({ repo, home, list }) };
}
test('cleanRole: a clean merged worktree and branch go; nothing of others is touched', () => {
  const c = clone(),
    a = c.branch('fix/1'),
    b = c.branch('fix/2', { wt: false }),
    k = c.branch('fix/3');
  assert.deepEqual(c.run([a, b, { branch: 'fix/9', sha: H('a') }, { branch: 'develop', sha: H('a') }, null]), [
    { branch: 'fix/1', done: ['worktree', 'local branch'] },
    { branch: 'fix/2', done: ['local branch'] },
  ]);
  assert.deepEqual(
    [c.has('fix/1'), c.has('fix/2'), c.has('fix/3'), existsSync(a.path), existsSync(k.path)],
    [false, false, true, false, true],
  );
  assert.deepEqual(c.run('garbage'), []);
});
test('cleanRole: dirty, unpushed, outside ~/wt, vanished and unreadable worktrees; fetch out of reach', () => {
  const c = clone(),
    why = (x) => c.run([x])[0]?.why;
  const dirty = c.branch('fix/1');
  writeFileSync(join(dirty.path, 'new'), '');
  assert.match(why(dirty), /modified or new files/);
  assert.ok(c.has('fix/1'));
  const un = c.branch('fix/2', { merge: false });
  assert.match(why(un), /commit outside develop/);
  assert.ok(existsSync(un.path));
  const more = c.branch('fix/3');
  writeFileSync(join(more.path, 'z'), '');
  c.g(more.path, 'add', '-A');
  c.g(more.path, 'commit', '-q', '-m', 'after the merge');
  assert.match(why(more), /commit outside develop/);
  const out = c.branch('fix/4', { wt: false });
  c.g(c.repo, 'worktree', 'add', '-q', join(c.d, 'outside'), 'fix/4');
  assert.match(why(out), /outside ~\/wt/);
  assert.ok(existsSync(join(c.d, 'outside')));
  const gone = c.branch('fix/5');
  rmSync(gone.path, { recursive: true });
  assert.deepEqual(c.run([gone]), [{ branch: 'fix/5', done: ['local branch'] }]);
  const bad = c.branch('fix/6');
  writeFileSync(join(bad.path, '.git'), 'gitdir: /none');
  assert.match(why(bad), /could not read the worktree/);
  const lock = c.branch('fix/7');
  c.g(c.repo, 'worktree', 'lock', lock.path);
  assert.match(why(lock), /worktree remove:/);
  assert.ok(c.has('fix/7'));
  const f = clone(),
    x = f.branch('fix/1');
  rmSync(f.o, { recursive: true });
  assert.deepEqual(f.run([x]), [{ branch: 'fix/1', why: 'fetch of develop failed' }]);
  assert.throws(() => C.cleanRole({ repo: '/none', home: '/', list: [] }), /could not read the branches/);
});
test('the verb of the wrapper: a list in a file, JSON out; wrong use and garbage', () => {
  const c = clone(),
    a = c.branch('fix/1'),
    f = join(c.d, 'l.json');
  writeFileSync(f, JSON.stringify([a]));
  const run = (...x) =>
    spawnSync(process.execPath, [join(BIN, 'fsd-cleanup.mjs'), ...x], {
      encoding: 'utf8',
      env: { ...process.env, HOME: c.home, FSD_REPO: c.repo, FSD_RUNNER: 'session' },
    });
  mkdirSync(join(c.home, '.fsd'));
  writeFileSync(join(c.home, '.fsd', 'marks.json'), JSON.stringify({ 'fix/1': { issue: '1' }, z: { issue: '2' } }));
  assert.deepEqual(JSON.parse(run('role', f).stdout)[0].done, ['worktree', 'local branch']);
  assert.deepEqual(json(join(c.home, '.fsd', 'marks.json')), { z: { issue: '2' } });
  assert.equal(run().status, 2);
  assert.equal(run('role').status, 2);
  writeFileSync(f, '{');
  const bad = run('role', f);
  assert.equal(bad.status, 1);
  assert.match(bad.stderr, /^fsd-cleanup: /);
});

// ── the command ──
function cmd({ prs = {}, gh, more = () => {} } = {}) {
  const c = clone(),
    x = world({ agent: '', prs: {}, gh });
  more(c, x);
  const set = (o) => {
    const f = join(x.st, 'gh.json');
    writeFileSync(f, JSON.stringify({ ...json(f), ...o }));
  };
  return {
    c,
    x,
    set,
    log: () => {
      try {
        return readFileSync(join(x.st, 'cleanup.log'), 'utf8');
      } catch {
        return '';
      }
    },
    run: (args = [], env = {}) =>
      x.run('fsd-cleanup', args, { FSD_REPO: c.repo, FSD_CLEANUP_HOME: c.home, FSD_NOW: String(NOW), ...env }),
    deleted: () => x.gh().deleted || [],
  };
}
const prOf = (n, b, o = {}) => ({
  [n]: {
    number: n,
    headRefName: b.branch,
    headRefOid: b.sha,
    mergedAt: AGO(90),
    baseRefName: 'develop',
    state: 'MERGED',
    ...o,
  },
});
test('a round: local and remote of the merged go; the dirty one keeps its remote copy; --dry only says', () => {
  const k = cmd(),
    a = k.c.branch('fix/1'),
    b = k.c.branch('fix/2'),
    n = k.c.branch('fix/3');
  writeFileSync(join(b.path, 'new'), '');
  k.set({ prs: { ...prOf(1, a), ...prOf(2, b), ...prOf(3, n, { mergedAt: AGO(5) }) } });
  const d = k.run(['--dry']);
  assert.equal(d.status, 0, d.stderr);
  assert.match(d.stdout, /\[dry\] would remove fix\/1 \(PR #1, merged 90 min ago\)/);
  assert.deepEqual(k.deleted(), []);
  assert.equal(k.log(), '');
  assert.ok(k.c.has('fix/1'));
  assert.equal(existsSync(join(k.x.st, 'cleanup.pid')), false);
  const r = k.run();
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.deepEqual(k.deleted(), ['fix/1']);
  assert.match(k.log(), /local: removed fix\/1: worktree, local branch/);
  assert.match(k.log(), /skipped fix\/2 \(local\): worktree with modified/);
  assert.match(k.log(), /skipped fix\/3: merged 5 min ago/);
  assert.equal(k.c.has('fix/1'), false);
  assert.ok(existsSync(b.path));
  assert.equal(existsSync(join(k.x.st, 'cleanup.pid')), false);
});
test('PAUSE, nothing to do, a remote that refuses, GitHub and origin out of reach, two at once, wrong use', async () => {
  const k = cmd(),
    a = k.c.branch('fix/1');
  k.set({ prs: prOf(1, a), protected: ['fix/1'] });
  writeFileSync(join(k.x.st, 'PAUSE'), '');
  assert.match(k.run().stdout, /PAUSE: nothing/);
  assert.ok(k.c.has('fix/1'));
  rmSync(join(k.x.st, 'PAUSE'));
  assert.match(k.run().stdout, /fix\/1: origin refused: .*cannot be deleted/);
  assert.match(cmd().run().stdout, /nothing merged to clean/);
  assert.match(cmd().run(['--dry']).stdout, /nothing merged on origin to clean/);
  const off = cmd({ gh: 'echo offline >&2; exit 1' }).run();
  assert.equal(off.status, 4);
  assert.match(off.stdout, /round failed: .*offline/);
  const no = cmd({ more: (c) => rmSync(c.o, { recursive: true }) }).run();
  assert.equal(no.status, 4);
  assert.match(no.stdout, /fetch of the team clone failed[\s\S]*could not read the origin branches/);
  const { takePidFile } = await import('./fsd-pid.mjs');
  const two = cmd();
  takePidFile(join(two.x.st, 'cleanup.pid'));
  const t = two.run();
  assert.equal(t.status, 0);
  assert.match(t.stdout, /already running \(pid \d+\)/);
  for (const w of [['x'], ['--loop', '-2'], ['5']]) {
    assert.equal(cmd().run(w).status, 2);
  }
});
test('--loop: rounds that fail are said and it goes on; the same skip is logged once; the checkout follows develop', () => {
  const k = cmd(),
    b = k.c.branch('fix/2');
  writeFileSync(join(b.path, 'new'), '');
  k.set({ prs: prOf(2, b) });
  const other = mkdtempSync(join(tmpdir(), 'ot-'));
  spawnSync('git', ['clone', '-q', k.c.o, other]);
  k.c.g(other, 'commit', '-q', '--allow-empty', '-m', 'new');
  k.c.g(other, 'push', '-q', 'origin', 'develop');
  assert.match(k.run(['--dry']).stdout, /would do: main checkout behind develop \(1 commits\)/);
  const r = k.run(['--loop', '0.01'], { FSD_CLEANUP_ROUNDS: '3' });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(k.log().match(/skipped fix\/2/g).length, 1);
  assert.match(k.log(), /main checkout moved 1 commits/);
  const f = cmd({ gh: 'exit 1' }).run(['--loop', '0.01'], { FSD_CLEANUP_ROUNDS: '2' });
  assert.equal(f.status, 0);
  assert.equal(f.stdout.match(/round failed/g).length, 2);
});
test('in the container each role cleans its own home by the wrapper; one that fails keeps the remote copies', () => {
  const k = cmd(),
    a = k.c.branch('fix/1');
  k.set({ prs: prOf(1, a) });
  const bin = join(k.x.st, 'bin');
  mkdirSync(bin);
  const sudo = (body) =>
    writeFileSync(join(bin, 'sudo'), `#!/bin/sh\necho "$3 $5" >> ${k.x.st}/sudo\n${body}\n`, { mode: 0o755 });
  const run = () => k.run([], { FSD_SESSION_VIA: 'sudo', PATH: `${bin}:${process.env.PATH}` });
  sudo('case "$3" in fsd-mel) echo broke >&2; exit 1;; *) echo "[]";; esac');
  assert.match(run().stdout, /mel: cleaning the home failed: broke/);
  assert.deepEqual(k.deleted(), []);
  assert.deepEqual(readFileSync(join(k.x.st, 'sudo'), 'utf8').trim().split('\n'), [
    'fsd-kevin cleanup',
    'fsd-mel cleanup',
    'fsd-stuart cleanup',
    'fsd-bob cleanup',
  ]);
  sudo('echo garbage');
  assert.match(run().stdout, /kevin: cleaning the home failed/);
  sudo('case "$3" in fsd-bob) echo \'[{"branch":"fix/1","done":["local branch"]}]\';; *) echo "[]";; esac');
  assert.match(run().stdout, /bob: removed fix\/1: local branch/);
  assert.deepEqual(k.deleted(), ['fix/1']);
});
