import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, readdirSync, existsSync, mkdirSync, chmodSync } from 'node:fs';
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

const H = await import('./fsd-host.mjs');
// fake docker: records the argv and returns what the test asks for.
function host(body = 'exit 0', env = {}) {
  const d = mkdtempSync(join(tmpdir(), 'host-'));
  writeFileSync(
    join(d, 'docker'),
    `#!/bin/sh\nfor a in "$@"; do printf '%s\\037' "$a" >> ${d}/calls; done; echo >> ${d}/calls\n${body}\n`,
    { mode: 0o755 },
  );
  const e = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^FSD_/.test(k)));
  const run = (cmd, args = [], more = {}) =>
    spawnSync(...(cmd.endsWith('.mjs') ? [process.execPath, [join(BIN, cmd), ...args]] : [join(BIN, cmd), args]), {
      encoding: 'utf8',
      env: { ...e, HOME: d, FSD_DOCKER: join(d, 'docker'), FSD_HOST_MARK: join(d, 'does-not-exist'), ...env, ...more },
    });
  return {
    d,
    run,
    calls: () => {
      try {
        return readFileSync(join(d, 'calls'), 'utf8')
          .trim()
          .split('\n')
          .map((l) => l.split('\x1f').slice(0, -1));
      } catch {
        return [];
      }
    },
  };
}
test('where: the session, the supervisor and the tests are local; the machine goes by docker; root changes user; the human inside is refused', () => {
  const w = (env, o) => H.where(env, { mark: '/nothing', user: 'fred', ...o });
  assert.equal(w({ FSD_STATE: 'x' }), 'local');
  assert.equal(w({ FSD_STATE_ROOT: 'x' }), 'local');
  assert.equal(w({}), 'host');
  assert.equal(w({}, { mark: '/', user: 'root' }), 'root');
  assert.equal(w({}, { mark: '/', user: 'fsd-dispatch' }), 'local');
  assert.equal(w({}, { mark: '/', user: 'fsd' }), 'closed');
  assert.equal(typeof H.where(), 'string');
  assert.equal(H.where({ FSD_HOST_MARK: '/', FSD_HOST_USER: 'root' }), 'root');
});
test('command: every argument is one element, whatever it has inside', () => {
  const nasty = ['a b', '$(id)', "x'; rm -rf /", '"', '\n', ''];
  const c = H.command('fsd-mel', ['cmd', ...nasty], { env: { A: '1 2' }, cwd: '/w', tty: true }, 'host');
  assert.deepEqual(c.slice(1), ['exec', '-it', '-u', 'fsd-mel', '-w', '/w', '-e', 'A=1 2', 'fsd', 'cmd', ...nasty]);
  assert.deepEqual(H.command('fsd-mel', ['cmd', ...nasty], { env: { A: '1' }, cwd: '/w' }, 'root'), [
    'runuser',
    '-u',
    'fsd-mel',
    '--',
    'env',
    '-C',
    '/w',
    'A=1',
    'cmd',
    ...nasty,
  ]);
  assert.equal(H.command('u', ['c'], {}, 'host')[2], '-i');
  assert.equal(H.roleEnv('bob').FSD_STATE, '/var/lib/fsd-state/bob');
  assert.equal(H.supervisorEnv().FSD_NOTIFY_FROM, 'author');
});
test('relay: every command of the author runs in the container as the supervisor, with the same arguments and exit code', () => {
  for (const [cmd, args] of [
    ['fsd-stats', []],
    ['fsd-stats', ['dashboard']],
    ['fsd-watch', ['--fix']],
    ['fsd-stop', ['mel', '--force']],
    ['fsd-notify', ['mel', 'hi $(id)']],
    ['fsd-progress', ['--dry']],
    ['fsd-usage.mjs', ['status']],
    ['fsd-session', ['status']],
    ['fsd-dispatch', ['status']],
    ['fsd-cleanup', ['--dry']],
  ]) {
    const x = host('case "$*" in *" true") exit 0;; esac; echo out; exit 7');
    const mjs = cmd.endsWith('.mjs');
    const r = x.run(cmd, args);
    assert.equal(r.status, 7, cmd + r.stdout + r.stderr);
    assert.equal(r.stdout, 'out\n', cmd);
    const c = x.calls().at(-1);
    assert.deepEqual(c.slice(0, 4), ['exec', '-i', '-u', 'fsd-dispatch']);
    const i = c.indexOf('fsd');
    assert.deepEqual(c.slice(i), ['fsd', ...(mjs ? ['node'] : []), `/srv/fsd/team/bin/${cmd}`, ...args], cmd);
    assert.ok(c.includes('FSD_SESSION_VIA=sudo'));
  }
});
test('relay: container stopped, missing docker, a name of its own, and the human inside the container', () => {
  const down = host('echo "Error response from daemon: container fsd is not running" >&2; exit 1').run('fsd-stats');
  assert.equal(down.status, 4);
  assert.match(down.stderr, /the container fsd does not answer \(stopped or missing\); start it with docker start fsd/);
  assert.match(host('echo "something new" >&2; exit 1').run('fsd-stats').stderr, /\(something new\)/);
  assert.match(host('exit 9').run('fsd-stats').stderr, /\(exit 9\)/);
  const no = host().run('fsd-watch', [], { FSD_DOCKER: '/nothing/docker' });
  assert.equal(no.status, 4);
  assert.match(no.stderr, /not found on this machine/);
  const n = host();
  n.run('fsd-stats', [], { FSD_CONTAINER: 'other' });
  assert.ok(n.calls()[0].includes('other'));
  const c = host().run('fsd-stats', [], { FSD_HOST_MARK: '/', FSD_HOST_USER: 'fsd' });
  assert.equal(c.status, 4);
  assert.match(c.stderr, /only root and the team users/);
  assert.equal(H.dockerDown({}), false);
  const broken = host('exit 0').run('fsd-stats', [], {
    FSD_HOST_MARK: '/',
    FSD_HOST_USER: 'root',
    PATH: '/nothing:' + dirname(process.execPath),
  });
  assert.equal(broken.status, 4);
  assert.match(broken.stderr, /runuser not found/);
});
test('wrong use is refused before any docker call', () => {
  for (const [cmd, args] of [
    ['fsd-stats', ['x']],
    ['fsd-stats', ['dashboard', 'x']],
    ['fsd-watch', ['x']],
    ['fsd-watch', ['--loop', '-1']],
    ['fsd-stop', []],
    ['fsd-stop', ['--x']],
    ['fsd-stop', ['mel', '--all']],
    ['fsd-cleanup', ['x']],
    ['fsd-cleanup', ['--loop', 'x']],
    ['fsd-agent', []],
    ['fsd-agent', ['fred']],
  ]) {
    const x = host();
    assert.equal(x.run(cmd, args).status, 2, cmd + args);
    assert.deepEqual(x.calls(), []);
  }
});

// ── fsd-agent ──
const LIVE = JSON.stringify([
  { id: 'ab12cd34', name: 'mel', kind: 'background', pid: 5 },
  { id: 'zz', name: 'mel', kind: 'interactive', pid: 6 },
]);
test('fsd-agent: a shell or a command as the role, with its identity', () => {
  const x = host('exit 3');
  assert.equal(x.run('fsd-agent', ['mel', 'git', 'log', '--oneline']).status, 3);
  const c = x.calls().at(-1);
  assert.deepEqual(c.slice(2, 6), ['-u', 'fsd-mel', '-w', '/home/fsd-mel']);
  assert.deepEqual(c.slice(c.indexOf('fsd')), ['fsd', 'git', 'log', '--oneline']);
  assert.ok(c.includes('FSD_AGENT=mel'));
  const s = host();
  s.run('fsd-agent', ['bob']);
  assert.deepEqual(s.calls().at(-1).slice(-2), ['bash', '-l']);
  const off = host('echo "No such container: fsd" >&2; exit 1').run('fsd-agent', ['mel', 'claude']);
  assert.equal(off.status, 4);
  assert.match(off.stderr, /is not running \(docker start fsd\)/);
  assert.equal(host().run('fsd-agent', ['mel', 'ls'], { FSD_DOCKER: '/nothing' }).status, 4);
  const role = host().run('fsd-agent', ['mel', 'ls'], { FSD_AGENT: 'bob' });
  assert.equal(role.status, 2);
  assert.match(role.stderr, /fsd-say/);
});
test('fsd-agent claude: attaches to the live conversation; off, dead row and garbage are said; options are refused', () => {
  const on = (list) => host(`case "$*" in *"agents --json") printf '%s' '${list}';; *attach*) exit 5;; esac`);
  const x = on(LIVE);
  assert.equal(x.run('fsd-agent', ['mel', 'claude']).status, 5);
  assert.deepEqual(x.calls().at(-1).slice(-3), ['/usr/local/bin/claude', 'attach', 'ab12cd34']);
  for (const l of ['[]', '{}', '', JSON.stringify([{ id: 'a', name: 'mel', kind: 'background', state: 'blocked' }])]) {
    const r = on(l).run('fsd-agent', ['mel', 'claude']);
    assert.equal(r.status, 1, l);
    assert.match(r.stderr, /mel is off/);
  }
  const g = on('junk').run('fsd-agent', ['mel', 'claude']);
  assert.equal(g.status, 4);
  assert.match(g.stderr, /could not read the sessions/);
  for (const a of [
    ['--effort', 'high'],
    ['--model', 'x'],
    ['-p', 'x'],
  ]) {
    assert.equal(host().run('fsd-agent', ['mel', 'claude', ...a]).status, 2);
  }
});
test('fsd-agent claude "text": the role comes back if it was stopped, and the text goes as the author', () => {
  const x = host(
    'case "$*" in *relaunch*) echo "mel: relaunched; the supervisor gives the next task";; *fsd-notify*) echo "sent: mel";; esac',
  );
  const r = x.run('fsd-agent', ['mel', 'claude', 'see', '#5']);
  assert.equal(r.status, 0);
  assert.equal(r.stdout, 'mel: relaunched; the supervisor gives the next task\nsent: mel\n');
  assert.deepEqual(
    x.calls().map((c) => c.slice(c.indexOf('fsd') + 1)),
    [
      ['/srv/fsd/team/bin/fsd-stop', '--relaunch', 'mel'],
      ['/srv/fsd/team/bin/fsd-notify', 'mel', 'see #5'],
    ],
  );
  assert.ok(x.calls()[1].includes('FSD_NOTIFY_FROM=author'));
  const no = host(
    'case "$*" in *fsd-notify*) echo "mel did not receive: x"; exit 1;; *) echo "mel: was not stopped";; esac',
  ).run('fsd-agent', ['mel', 'claude', 'hi']);
  assert.equal(no.status, 1);
  assert.equal(no.stdout, 'mel did not receive: x\n');
});
