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

// Stage 3: what each role may do in the native session, with the lock in the command itself (the profile deny only opened what the lock holds).
const repo = () => {
  const d = mkdtempSync(join(tmpdir(), 'repo-')),
    g = (...a) => spawnSync('git', ['-C', d, '-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { encoding: 'utf8' });
  spawnSync('git', ['init', '-q', '--bare', join(d, 'o.git')]);
  g('init', '-q', '-b', 'develop');
  g('commit', '-q', '--allow-empty', '-m', 'a');
  g('remote', 'add', 'origin', join(d, 'o.git'));
  g('push', '-q', 'origin', 'develop');
  return d;
};
test('fsd-dev: Kevin and Mel open only a documents branch, without a card; Stuart as always; the card is never moved by them', () => {
  for (const agent of ['kevin', 'mel']) {
    const x = world({ agent, issues: { 5: issue(5) }, board: { 5: COL.devReady } }),
      R = { FSD_REPO: repo() };
    for (const a of [['5'], ['5', '--docs'], ['-', 'spec'], ['-', 'spec', '--fix']]) {
      const r = x.run('fsd-dev', ['start', ...a], R);
      assert.equal(r.status, 1, a.join());
      assert.match(r.stdout, /only opens document branches, with no card/);
    }
    const ok = x.run('fsd-dev', ['start', '-', 'new-spec', '--docs'], R);
    assert.equal(ok.status, 0, ok.stdout + ok.stderr);
    assert.match(ok.stdout, /branch docs\/new-spec/);
    assert.equal(x.run('fsd-dev', ['start', '-', 'faxina', '--chore'], R).status, 0);
    assert.equal(x.col(5), COL.devReady);
  }
  const s = world({ agent: 'stuart', issues: { 5: issue(5) }, board: { 5: COL.devReady } });
  const r = s.run('fsd-dev', ['start', '5'], { FSD_REPO: repo() });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.equal(s.col(5), COL.dev);
});
const delivery = (x, o) => {
  const f = join(x.st, 'e.json');
  writeFileSync(
    f,
    JSON.stringify({
      kind: 'review',
      card: 20,
      role: 'kevin',
      summary: 'li o diff inteiro',
      pr: 20,
      head: 'a'.repeat(40),
      verdict: 'approve',
      findings: [],
      acceptance: [{ item: 1, evidence: 'checked in the diff', result: 'ok' }],
      dod: { 'diff-read': true, 'acceptance-checked': true, 'ci-checked': true },
      ...o,
    }),
  );
  return f;
};
const ex = json(join(BIN, '..', 'contracts', 'examples', 'review', 'valid.json'));
test('fsd-review post: Kevin only on PRs of Mel and Bob, with a delivery in his own name; never the own PR', () => {
  const H = 'a'.repeat(40),
    mk = (agent, who, o = {}) => {
      const x = world({ agent, prs: { 20: PR(20, who, { headRefOid: H, ...o }) } });
      x.run('fsd-review', ['start', '20']);
      writeFileSync(join(x.st, 'txt'), 'ok');
      return x;
    };
  const post = (x, role, kind = 'approve', e = {}) => {
    const f = join(x.st, 'e.json');
    writeFileSync(
      f,
      JSON.stringify({
        ...ex,
        role,
        card: 20,
        pr: 20,
        head: H,
        verdict: kind === 'approve' ? 'approve' : 'changes',
        ...e,
      }),
    );
    return x.run('fsd-review', ['post', '20', kind, join(x.st, 'txt'), '--delivery', f]);
  };
  const k = mk('kevin', 'mel');
  const r = post(k, 'kevin');
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.equal(k.gh().prs[20].reviews[0].author.login, 'fsd-kevin');
  const no = post(mk('kevin', 'stuart'), 'kevin');
  assert.equal(no.status, 1);
  assert.match(no.stdout, /Kevin reviews only PRs by mel and bob \(#20 is by stuart\)/);
  const fake = post(mk('kevin', 'mel'), 'mel');
  assert.equal(fake.status, 1);
  assert.match(fake.stdout, /\$\.role/);
  const own = post(mk('mel', 'mel'), 'mel');
  assert.equal(own.status, 1);
  assert.match(own.stdout, /nobody reviews their own PR/);
  const b = post(mk('bob', 'fred'), 'bob');
  assert.equal(b.status, 0, b.stdout);
  for (const kind of ['approve', 'changes']) {
    assert.match(post(mk('bob', 'stuart', { body: 'Closes #5' }), 'bob', kind).stdout, /only through fsd-qa/);
  }
  assert.equal(post(mk('bob', 'stuart', { body: 'Closes #5' }), 'bob', 'comment').status, 0);
});
test('fsd-issue new by Mel in the session waits for the author, out of the board', () => {
  const x = world({ agent: 'mel' });
  const r = x.run(
    'fsd-issue',
    ['new', 'New defect here', '--area', 'process', '--size', 'S', '-'],
    {},
    '## What\nx\n## Acceptance\n- y',
  );
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.ok(x.gh().issues[100].labels.some((l) => l.name === 'awaiting-author'));
  assert.equal(x.col(100), undefined);
});
test('the profile of each role opens what the commands lock, and keeps the rest closed', () => {
  const deny = (r) => json(join(BIN, '..', 'agents', r, 'claude', 'settings.session.json')).permissions.deny;
  for (const r of ['kevin', 'mel', 'stuart', 'bob']) {
    for (const d of ['Monitor', 'SendMessage', 'Bash(fsd-merge*)', 'Bash(sudo*)']) {
      assert.ok(deny(r).includes(d), r + d);
    }
    for (const d of ['Bash(fsd-wait*)', 'Bash(fsd-restart*)']) {
      assert.ok(!deny(r).includes(d), r + d);
    }
  }
  for (const [r, d] of [
    ['stuart', 'Bash(fsd-review post*)'],
    ['bob', 'Bash(fsd-dev start*)'],
    ['bob', 'Bash(fsd-pr open*)'],
    ['kevin', 'Bash(fsd-qa*)'],
    ['mel', 'Bash(fsd-issue decide*)'],
  ]) {
    assert.ok(deny(r).includes(d), r + d);
  }
});
test('no text a session reads names a command it cannot run', () => {
  const texts = ['common/team.md', ...['kevin', 'mel', 'stuart', 'bob'].map((r) => `agents/${r}/claude/CLAUDE.md`)];
  const R = (f) => readFileSync(join(BIN, '..', f), 'utf8');
  for (const f of texts) {
    for (const m of R(f).matchAll(/`(fsd-[a-z-]+)/g)) {
      if (!/^fsd-(kevin|mel|stuart|bob|run|mensagens)$/.test(m[1])) {
        assert.ok(existsSync(join(BIN, m[1])), `${f}: ${m[1]}`);
      }
    }
  }
  for (const r of json(join(BIN, '..', 'redirects.json')).redirects) {
    for (const d of Object.values(r.do)) {
      assert.doesNotMatch(typeof d === 'string' ? d : d.say, /fsd-merge|fsd-wait|tmux|Monitor/, r.id);
    }
  }
  for (const f of ['fsd-context-guard', 'fsd-stop-guard', 'fsd-queue']) {
    assert.doesNotMatch(R(`bin/${f}`), /rode fsd-merge|arme o Monitor|fsd-wait any|fsd-restart AGORA/, f);
  }
});
