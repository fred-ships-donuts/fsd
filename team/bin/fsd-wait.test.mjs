import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, readdirSync, existsSync, mkdirSync, chmodSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { REQUIRED_CI } from './fsd-lib.mjs';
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
// Fake GitHub and board, own state; the command is the real one, per process.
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

const L = (...l) => l.map((name) => ({ name }));
test('any: what matters to each role now, and ends', () => {
  const o = {
    issues: {
      1: issue(1),
      3: issue(3, { labels: L('decision') }),
      4: issue(4, { labels: L('blocked'), comments: [{ body: 'Blocked by #5: x' }] }),
      5: issue(5, { state: 'CLOSED' }),
      39: issue(39, { labels: L('decision') }),
    },
    board: { 1: COL.backlog, 39: COL.backlog, 6: COL.archReady, 7: COL.devReady },
    prs: { 20: PR(20, 'stuart', { reviews: [RV('mel', 'CHANGES_REQUESTED')] }), 21: PR(21, 'mel') },
  };
  const any = (agent) => {
    const r = world({ ...o, agent }).run('fsd-wait', ['any', '--now']);
    assert.equal(r.status, 0, r.stdout + r.stderr);
    return r.stdout;
  };
  const k = any('kevin');
  for (const re of [
    /review #21@h1/,
    /unblocked: #4 \(#5 closed\)/,
    /Backlog \(Kevin\): #1 /,
    /decision: #3 \(/,
    /end the turn/,
  ]) {
    assert.match(k, re);
  }
  assert.doesNotMatch(k, /#39/);
  assert.match(
    any('stuart'),
    /your PRs: #20 changes requested \(fsd-review read 20\)\nReady for Development \(Stuart\): #7/,
  );
  assert.match(any('mel'), /Ready for Architecture \(Mel\): #6/);
  assert.match(any('bob'), /review #20@h1 #21@h1|review #21@h1/);
  const empty = world({ agent: 'mel' }).run('fsd-wait', ['any']).stdout;
  assert.match(empty, /^nothing now\n/);
});
test('each case alone; wrong use; GitHub and board out of reach', () => {
  const g = REQUIRED_CI.map((name) => ({
    workflowName: 'regression',
    name,
    status: 'COMPLETED',
    conclusion: 'SUCCESS',
  }));
  const x = world({
    agent: 'kevin',
    prs: { 20: PR(20, 'stuart', { reviews: [RV('mel'), RV('bob')], statusCheckRollup: g }) },
    board: { 7: COL.devReady },
  });
  const w = (...a) => x.run('fsd-wait', a);
  assert.match(w('ready').stdout, /ready, the supervisor merges: #20/);
  assert.match(w('column', 'Ready for Development').stdout, /#7/);
  for (const k of ['blocked', 'decision', 'backlog', 'deadlock', 'todo']) {
    assert.equal(w(k).stdout, 'nothing now\n', k);
  }
  assert.match(
    world({ agent: 'stuart', prs: { 20: PR(20, 'stuart') } }).run('fsd-wait', ['mine']).stdout,
    /#20 approvals 0\/2/,
  );
  for (const a of [
    [],
    ['nothing'],
    ['column'],
    ['pr'],
    ['pr', 'x', 'merged'],
    ['pr', '20', 'x'],
    ['any', '--waiting-for', 'mel'],
    ['any', '--waiting-for', '--pr', 'x'],
    ['any', '--pr', '1'],
    ['any', '--waiting-for', 'mel', 'x', '--pr', 'y'],
    ['any', '--waiting-for', 'mel', 'x', '--pr', '1', '--issue', '2'],
    ['any', '--waiting-for', 'eve', 'x'],
    ['any', '--waiting-for', 'kevin', 'x'],
    ['any', '--waiting-for', 'author', 'x'],
    ['any', '--waiting-for', 'Autor', 'x'],
  ]) {
    assert.equal(w(...a).status, 2, a.join(' '));
  }
  assert.equal(x.run('fsd-wait', ['any'], { FSD_AGENT: '' }).status, 2);
  assert.equal(x.run('fsd-wait', ['deadlock', '--waiting-for', 'mel', 'x'], { FSD_AGENT: '' }).status, 2);
  assert.equal(x.run('fsd-wait', ['pr', '20', 'merged'], { FSD_AGENT: '' }).status, 2);
  const off = world({ agent: 'mel', gh: 'echo offline >&2; exit 1' }).run('fsd-wait', ['todo']);
  assert.equal(off.status, 4);
  assert.match(off.stdout, /offline/);
  const nb = world().run('fsd-wait', ['column', 'devReady'], { FSD_BOARD_FAKE: '', FSD_TOKEN_DIR: '/nothing' });
  assert.notEqual(nb.status, 0);
  assert.match(nb.stdout, /fsd-wait: /);
});
test('pr: met says so; not yet registers a wait with the condition; impossible says so; dry writes nothing', () => {
  const x = world({
    prs: { 20: PR(20, 'mel'), 21: PR(21, 'stuart'), 22: PR(22, 'mel', { state: 'MERGED' }), 23: PR(23, 'fred') },
  });
  const w = (...a) => x.run('fsd-wait', ['pr', ...a]);
  assert.equal(w('22', 'merged').stdout, '#22 merged\n');
  assert.match(w('22', 'approved').stdout, /is already merged: approved can no longer happen/);
  assert.equal(x.lease('stuart'), undefined);
  assert.match(w('20', 'new-head').stdout, /stuart waits for mel on #20 \(new-head\).*end the turn/);
  assert.deepEqual(x.lease('stuart').cond, { pr: 20, on: 'new-head', head: 'h1' });
  w('21', 'approved');
  assert.equal(x.lease('stuart').for, 'mel');
  w('23', 'approved');
  assert.equal(x.lease('stuart').for, 'mel');
  w('20', 'approved', '--waiting-for', 'bob', 'yours', '--pr', '20');
  assert.deepEqual([x.lease('stuart').for, x.lease('stuart').what], ['bob', 'yours']);
  const d = world({ prs: { 20: PR(20, 'mel') } });
  assert.match(
    d.run('fsd-wait', ['pr', '20', 'merged'], { FSD_DRY: '1' }).stdout,
    /\[dry\] wait stuart→mel #20 \(merged\)/,
  );
  assert.equal(d.lease('stuart'), undefined);
  assert.equal(w('99', 'merged').status, 1);
});
test('--waiting-for registers the wait; a wait that cannot be written is said; the box is shown first, but not in dry', () => {
  const x = world({ agent: 'stuart' });
  x.run('fsd-inbox', ['append', 'stuart', 'bob', 'line 1\nline 2']);
  assert.equal(x.run('fsd-wait', ['mine'], { FSD_DRY: '1' }).stdout, 'nothing now\n');
  const r = x.run('fsd-wait', ['mine', '--waiting-for', 'mel', 'handoff', '--issue', '8']);
  assert.match(
    r.stdout,
    /^notices \(1\): .* bob: line 1 line 2\nnothing now\nwait recorded: stuart waits for mel on #8 until/,
  );
  assert.deepEqual([x.lease('stuart').ref, x.lease('stuart').cond], ['#8', undefined]);
  assert.match(
    x.run('fsd-wait', ['mine', '--waiting-for', 'mel', 'x'], { FSD_DRY: '1' }).stdout,
    /\[dry\] wait stuart→mel /,
  );
  const c = world();
  mkdirSync(join(c.st, 'leases'));
  chmodSync(join(c.st, 'leases'), 0o500);
  const f = c.run('fsd-wait', ['mine', '--waiting-for', 'mel', 'x']);
  assert.equal(f.status, 1);
  assert.match(f.stdout, /fsd-wait: EACCES/);
});
