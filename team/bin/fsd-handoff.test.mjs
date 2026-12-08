import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, existsSync, mkdirSync } from 'node:fs';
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
const g = (cwd, ...a) => {
  const r = spawnSync('git', ['-C', cwd, '-c', 'user.name=s', '-c', 'user.email=s@s', ...a], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  return r.stdout.trim();
};
// Fake GitHub, own state, no git work unless asked; the command is the real one, run as a process.
function world({ agent = 'stuart', issues = {}, prs = {} } = {}) {
  const st = mkdtempSync(join(tmpdir(), 'handoff-'));
  writeFileSync(join(st, 'gh.json'), JSON.stringify({ issues, prs }));
  const base = {
    ...process.env,
    HOME: st,
    FSD_STATE: st,
    FSD_GH: join(SETUP, 'fake-gh'),
    FAKE_GH_STATE: join(st, 'gh.json'),
    FSD_BOARD_FAKE: join(st, 'board.json'),
    FSD_AGENT: agent,
    FSD_RUNNER: 'session',
    FSD_STATE_ROOT: '',
    FSD_SESSION_VIA: '',
    FSD_DRY: '',
    CLAUDE_CONFIG_DIR: '',
    FSD_REPO: st,
    FSD_ROLE_HOME_PREFIX: join(st, 'roles-'),
    GIT_AUTHOR_NAME: 's',
    GIT_AUTHOR_EMAIL: 's@s',
    GIT_COMMITTER_NAME: 's',
    GIT_COMMITTER_EMAIL: 's@s',
  };
  const x = {
    st,
    base,
    agent,
    run: (args, env = {}, input = '') => {
      const r = spawnSync(join(BIN, 'fsd-handoff'), args, { encoding: 'utf8', input, env: { ...base, ...env } });
      return { ...r, lines: r.stdout.split('\n').filter(Boolean) };
    },
    gh: () => json(join(st, 'gh.json')),
    asked: () => existsSync(join(st, 'session-state', `${agent}.restart`)),
    session: (tokens) => {
      const d = join(st, '.claude', 'projects', 'p');
      mkdirSync(d, { recursive: true });
      writeFileSync(
        join(d, 's.jsonl'),
        JSON.stringify({
          type: 'assistant',
          message: { model: 'x', usage: { input_tokens: tokens, output_tokens: 1 }, content: [] },
        }) + '\n',
      );
    },
    task: (n, delivered) => {
      mkdirSync(join(st, 'session-state'), { recursive: true });
      writeFileSync(
        join(st, 'session-state', `${agent}.task.json`),
        JSON.stringify({ kind: 'entrega-codigo', contract: 'entrega-codigo', n, at: 0 }),
      );
      if (delivered) {
        mkdirSync(join(st, 'entregas', 'entrega-codigo'), { recursive: true });
        writeFileSync(join(st, 'entregas', 'entrega-codigo', `${n}-1.json`), '{}');
      }
    },
  };
  return x;
}
// The main clone (develop, with a bare origin) and the role's worktree on fix/5-a, under the role's home prefix.
function repo(x, { dirty, ahead } = {}) {
  const r = join(x.st, 'repo'),
    w = join(x.st, `roles-${x.agent}`, 'wt');
  mkdirSync(r);
  mkdirSync(dirname(w), { recursive: true });
  g(r, 'init', '-q', '-b', 'develop');
  g(r, 'commit', '-q', '--allow-empty', '-m', 'a');
  g(x.st, 'clone', '-q', '--bare', r, join(x.st, 'o.git'));
  g(r, 'remote', 'add', 'origin', join(x.st, 'o.git'));
  g(r, 'fetch', '-q', 'origin');
  g(r, 'worktree', 'add', '-q', '-b', 'fix/5-a', w);
  g(r, 'config', 'branch.fix/5-a.fsd-issue', '5');
  if (ahead) {
    g(w, 'commit', '-q', '--allow-empty', '-m', 'fix: b (#5)');
  }
  if (dirty) {
    writeFileSync(join(w, 'f'), 'x');
  }
  // commitlint stand-in: a conventional header passes, anything else prints a problem.
  mkdirSync(join(r, 'node_modules', '.bin'), { recursive: true });
  writeFileSync(
    join(r, 'node_modules', '.bin', 'commitlint'),
    `#!/bin/sh\nif head -n1 | grep -Eq '^(feat|fix|docs|chore|refactor|test)(\\(.+\\))?!?: .+'; then exit 0; fi\necho '✖ bad'\nexit 1\n`,
    { mode: 0o755 },
  );
  x.base.FSD_REPO = r;
  return {
    r,
    w,
    remote: (b) =>
      spawnSync('git', ['--git-dir', join(x.st, 'o.git'), 'rev-parse', '-q', '--verify', `refs/heads/${b}`], {
        encoding: 'utf8',
      }).stdout.trim(),
  };
}
const line = (r, part) => r.lines.find((l) => l.startsWith(`${part}: `));

test('usage: outside a role session, unknown flag, --commit without a message, --comment without -', () => {
  const x = world();
  const o = x.run([], { FSD_AGENT: '' });
  assert.equal(o.status, 2);
  assert.match(o.stdout, /fsd-handoff: run it inside a role session \(FSD_AGENT\)/);
  assert.equal(x.run(['--force']).status, 2);
  assert.equal(x.run(['--commit']).status, 2);
  assert.equal(x.run(['--commit', '--push']).status, 2);
  assert.equal(x.run(['--comment']).status, 2);
  assert.equal(x.run(['--comment', 'text']).status, 2);
  assert.equal(x.run(['--ref', 'x']).status, 2);
});

for (const agent of ['kevin', 'mel', 'stuart', 'bob']) {
  test(`no flags, ${agent} with no worktree: every part done or skipped with its reason, exit 0`, () => {
    const x = world({ agent });
    const r = x.run([]);
    assert.equal(r.status, 0, r.stdout);
    assert.ok(r.lines.includes('  no worktree'));
    assert.ok(r.lines.includes('  task: none'));
    assert.equal(line(r, 'state'), 'state: done: 0 worktrees, 0 unpushed, 0 dirty, no task');
    assert.equal(line(r, 'commit'), 'commit: skipped: clean tree');
    assert.equal(line(r, 'push'), 'push: skipped: nothing to push');
    assert.equal(line(r, 'comment'), 'comment: skipped: no text (--comment -)');
    assert.equal(line(r, 'note'), 'note: done: call memory_handoff_begin with the text above');
    assert.equal(line(r, 'restart'), 'restart: skipped: context unknown, run fsd-handoff --restart to ask anyway');
    assert.deepEqual(
      r.lines.filter((l) => /^\w+: (done|skipped|failed): /.test(l)).map((l) => l.split(':')[0]),
      ['state', 'commit', 'push', 'comment', 'note', 'restart'],
    );
    assert.equal(x.asked(), false);
  });
}

test('no flags, dirty worktree: commit skipped with the dirty reason, nothing committed', () => {
  const x = world();
  const { w } = repo(x, { dirty: true });
  const head = g(w, 'rev-parse', 'HEAD');
  const r = x.run([]);
  assert.equal(r.status, 0, r.stdout);
  assert.equal(line(r, 'commit'), 'commit: skipped: dirty, give --commit "<type>: <summary> (#n)"');
  assert.equal(line(r, 'push'), 'push: skipped: nothing to push');
  assert.equal(g(w, 'rev-parse', 'HEAD'), head);
  assert.equal(g(w, 'status', '--porcelain'), '?? f');
});

test('no flags, unpushed commit and no PR: pushed, no PR opened', () => {
  const x = world();
  const { w, remote } = repo(x, { ahead: true });
  const r = x.run([]);
  assert.equal(r.status, 0, r.stdout);
  const h = g(w, 'rev-parse', '--short', 'HEAD');
  assert.ok(
    r.lines.some((l) => l === `  fix/5-a ${h} dirty=0 unpushed=1 pr=none ${w}`),
    r.stdout,
  );
  assert.equal(line(r, 'push'), `push: done: fix/5-a ${h} (no PR opened; run fsd-pr open when ready)`);
  assert.equal(remote('fix/5-a'), g(w, 'rev-parse', 'HEAD'));
  assert.deepEqual(x.gh().prs, {});
});

test('state alone: worktree with its PR, the task and its delivery; gh down does not fail it', () => {
  const x = world({ prs: { 7: { number: 7, state: 'OPEN', headRefName: 'fix/5-a', baseRefName: 'develop' } } });
  const { w } = repo(x, { dirty: true });
  x.task(5, true);
  const r = x.run(['--state']);
  assert.equal(r.status, 0, r.stdout);
  const h = g(w, 'rev-parse', '--short', 'HEAD');
  assert.ok(r.lines.includes(`  fix/5-a ${h} dirty=1 unpushed=0 pr=#7 ${w}`), r.stdout);
  assert.ok(r.lines.includes('  task: entrega-codigo #5, delivery: yes'));
  assert.equal(line(r, 'state'), 'state: done: 1 worktree, 0 unpushed, 1 dirty, task #5 with delivery');
  assert.equal(r.lines.length, 3);
  const down = x.run(['--state'], { FSD_GH: '/bin/false' });
  assert.equal(down.status, 0);
  assert.ok(
    down.lines.some((l) => l.startsWith('  PRs: unknown (')),
    down.stdout,
  );
  assert.equal(x.run(['--state', '-C', x.st]).status, 1);
});

test('commit alone: commits the dirty worktree with the message; clean tree is skipped', () => {
  const x = world();
  const { w } = repo(x, { dirty: true });
  const r = x.run(['--commit', 'fix: close the conversation (#5)']);
  assert.equal(r.status, 0, r.stdout);
  assert.equal(g(w, 'log', '-1', '--format=%s'), 'fix: close the conversation (#5)');
  assert.equal(g(w, 'status', '--porcelain'), '');
  assert.equal(line(r, 'commit'), `commit: done: fix/5-a ${g(w, 'rev-parse', '--short', 'HEAD')}`);
  assert.equal(r.lines.filter((l) => /^\w+: /.test(l)).length, 1);
  assert.equal(x.run(['--commit', 'fix: again (#5)']).lines.at(-1), 'commit: skipped: clean tree');
});

test('commit refusals: invalid message, develop, main, detached HEAD', () => {
  const x = world();
  const { r: main, w } = repo(x, { dirty: true });
  const head = g(w, 'rev-parse', 'HEAD');
  const bad = x.run(['--commit', 'did some stuff']);
  assert.equal(bad.status, 1);
  assert.ok(bad.lines.includes('    ✖ bad'), bad.stdout);
  assert.equal(line(bad, 'commit'), 'commit: failed: fix/5-a: invalid message: ✖ bad');
  assert.equal(g(w, 'rev-parse', 'HEAD'), head);
  writeFileSync(join(main, 'g'), 'x');
  const dev = x.run(['--commit', 'fix: a (#5)', '-C', main]);
  assert.equal(dev.status, 1);
  assert.equal(line(dev, 'commit'), 'commit: failed: develop: refusing main/develop');
  g(w, 'checkout', '-q', '-b', 'main');
  assert.equal(
    line(x.run(['--commit', 'fix: a (#5)', '-C', w]), 'commit'),
    'commit: failed: main: refusing main/develop',
  );
  g(w, 'checkout', '-q', '--detach');
  const det = x.run(['--commit', 'fix: a (#5)', '-C', w]);
  assert.equal(det.status, 1);
  assert.equal(line(det, 'commit'), 'commit: failed: (detached): detached HEAD');
  assert.equal(g(w, 'rev-parse', 'HEAD'), head);
});

test('push alone: pushes what is ahead, refuses develop, nothing ahead is skipped; a failed part does not stop the others', () => {
  const x = world();
  const { r: main, w, remote } = repo(x, { ahead: true });
  g(main, 'commit', '-q', '--allow-empty', '-m', 'on develop');
  const dev = x.run(['--push', '--note', '-C', main]);
  assert.equal(dev.status, 1);
  assert.equal(line(dev, 'push'), 'push: failed: develop: refusing main/develop');
  assert.equal(line(dev, 'note'), 'note: done: call memory_handoff_begin with the text above');
  assert.notEqual(remote('develop'), g(main, 'rev-parse', 'HEAD'));
  const r = x.run(['--push']);
  assert.equal(r.status, 0, r.stdout);
  assert.equal(remote('fix/5-a'), g(w, 'rev-parse', 'HEAD'));
  assert.equal(x.run(['--push']).lines.at(-1), 'push: skipped: nothing to push');
});

test('comment alone: from stdin on --ref or on the task; without ref or text it is skipped', () => {
  const x = world({
    issues: {
      5: { number: 5, title: 't', body: '', state: 'OPEN', labels: [], comments: [] },
      6: { number: 6, title: 't', body: '', state: 'OPEN', labels: [], comments: [] },
    },
  });
  assert.equal(x.run(['--comment', '-'], {}, 'state').lines.at(-1), 'comment: skipped: no ref (give --ref <n>)');
  assert.equal(x.run(['--comment', '-', '--ref', '6'], {}, '').lines.at(-1), 'comment: skipped: no text (--comment -)');
  const r = x.run(['--comment', '-', '--ref', '6'], {}, 'Stopped at the review.');
  assert.equal(r.status, 0, r.stdout);
  assert.equal(line(r, 'comment'), 'comment: done: #6');
  assert.equal(x.gh().issues[6].comments[0].body, 'Stopped at the review.');
  x.task(5);
  assert.equal(x.run(['--comment', '-'], {}, 'x').lines.at(-1), 'comment: done: #5');
  assert.equal(x.gh().issues[5].comments.length, 1);
});

test('note alone: the handoff text from the state, with next_steps to complete', () => {
  const x = world();
  const { w } = repo(x, { ahead: true, dirty: true });
  x.task(5);
  const r = x.run(['--note']);
  assert.equal(r.status, 0);
  assert.ok(
    r.lines.some((l) => l.includes('task: entrega-codigo #5, delivery no')),
    r.stdout,
  );
  assert.ok(
    r.lines.includes(`    - fix/5-a @ ${g(w, 'rev-parse', '--short', 'HEAD')}, no PR, 1 dirty, 1 unpushed (${w})`),
  );
  assert.ok(r.lines.some((l) => l.startsWith('  next_steps: ')));
  assert.equal(r.lines.at(-1), 'note: done: call memory_handoff_begin with the text above');
});

test('restart: no flags asks only above restartAbove; --restart always asks fsd-restart', () => {
  const x = world();
  x.session(10);
  const below = x.run([]);
  assert.equal(below.status, 0);
  assert.equal(line(below, 'restart'), 'restart: skipped: context 0k ≤ 150k');
  assert.equal(x.asked(), false);
  x.session(150001);
  const above = x.run([]);
  assert.equal(above.status, 0, above.stdout);
  assert.equal(line(above, 'restart'), 'restart: done: new conversation requested; end the turn now');
  assert.equal(x.asked(), true);
  const y = world({ agent: 'mel' });
  const r = y.run(['--restart']);
  assert.equal(r.status, 0, r.stdout);
  assert.deepEqual(r.lines, ['restart: done: new conversation requested; end the turn now']);
  assert.equal(y.asked(), true);
});

test('no flags: an earlier failed part skips the restart', () => {
  const x = world();
  x.session(150001);
  const r = x.run(['-C', x.st]);
  assert.equal(r.status, 1);
  assert.equal(line(r, 'restart'), 'restart: skipped: an earlier part failed');
  assert.equal(x.asked(), false);
});

test('FSD_DRY=1 changes nothing: worktree, remote, GitHub and the restart request stay as they were', () => {
  const x = world({ issues: { 5: { number: 5, title: 't', body: '', state: 'OPEN', labels: [], comments: [] } } });
  const { w, remote } = repo(x, { ahead: true, dirty: true });
  x.session(150001);
  const head = g(w, 'rev-parse', 'HEAD'),
    gh = JSON.stringify(x.gh());
  const r = x.run(
    ['--commit', 'fix: a (#5)', '--push', '--comment', '-', '--ref', '5', '--restart'],
    { FSD_DRY: '1' },
    'note',
  );
  assert.equal(r.status, 0, r.stdout);
  const writes = r.lines.filter((l) => !/^\w+: /.test(l));
  assert.ok(writes.length >= 5, r.stdout);
  assert.ok(
    writes.every((l) => l.startsWith('[dry] ')),
    r.stdout,
  );
  assert.ok(
    r.lines.some((l) => /^\[dry\] git -C \S+ push -q origin fix\/5-a$/.test(l)),
    r.stdout,
  );
  assert.equal(g(w, 'rev-parse', 'HEAD'), head);
  assert.equal(g(w, 'status', '--porcelain'), '?? f');
  assert.equal(remote('fix/5-a'), '');
  assert.equal(JSON.stringify(x.gh()), gh);
  assert.equal(x.asked(), false);
});
