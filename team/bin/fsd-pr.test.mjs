import { test } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync, rmSync, mkdirSync, utimesSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import { world, gitRepo, PR, RV, GREEN, issue, json, TEAM, exe } from '../setup/cmd-world.mjs';
const { STAGE: COL } = await import('./fsd-stages.mjs');
const ex = json(join(TEAM, 'contracts', 'examples', 'code-delivery', 'valid.json'));

test('listing: one line per PR with reviews, stale, changes, conflict, draft, closes and who you are; closed and missing', () => {
  const x = world({
    agent: 'mel',
    prs: {
      1: PR(1, 'stuart', { body: 'Closes #9', reviews: [RV('mel'), RV('bob', 'APPROVED', 'b'.repeat(40))] }),
      2: PR(2, 'stuart', { isDraft: true, mergeable: 'CONFLICTING', reviews: [RV('bob', 'CHANGES_REQUESTED')] }),
      3: PR(3, 'mel'),
      4: PR(4, 'stuart', { state: 'MERGED', mergeCommit: { oid: 'c'.repeat(40) } }),
      5: PR(5, 'stuart', { state: 'CLOSED' }),
    },
  });
  const r = (...a) => x.run('fsd-pr', a);
  const all = r().stdout;
  assert.match(
    all,
    /#1 b→develop fsd-stuart \| approvals 1 \(fsd-mel\) \| stale fsd-bob \| merge MERGEABLE \| closes #9 \| head aaaaaaa \| you ok/,
  );
  assert.match(all, /#2 .*\[draft\].*changes fsd-bob \| merge CONFLICTING \| closes -/);
  assert.match(all, /#3 .*you author/);
  assert.match(r('4').stdout, /#4 MERGED ccccccc \| pr 4/);
  assert.match(r('5').stdout, /^#5 CLOSED \|/);
  assert.equal(r('99').status, 1);
  assert.equal(r('x').status, 2);
  assert.equal(r('--todo').stdout, 'nothing\n');
  assert.match(r('--todo', 'bob').stdout, /#1 aaaaaaa\n#3 aaaaaaa/);
  assert.match(r('--mine').stdout, /#3/);
  assert.match(r('--mine', 'fsd-stuart').stdout, /#1 [\s\S]*#2 /);
  assert.equal(r('--mine', 'kevin').stdout, 'nothing\n');
  assert.equal(r('--todo', 'stuart').status, 2);
  assert.equal(r('--ready').stdout, 'nothing\n');
  assert.equal(world().run('fsd-pr').stdout, 'no open PR\n');
  assert.match(world({ agent: '', prs: { 1: PR(1, 'stuart') } }).run('fsd-pr').stdout, /head aaaaaaa\n/);
  const rd = world({
    agent: 'kevin',
    prs: { 7: PR(7, 'stuart', { reviews: [RV('mel'), RV('bob')], statusCheckRollup: GREEN }) },
  });
  assert.equal(rd.run('fsd-pr', ['--ready']).stdout, '#7 fsd-stuart\n');
});
test('reply: only with changes asked; the comment, the new request, the column and the waking notice', () => {
  const x = world({
    prs: { 1: PR(1, 'stuart', { body: 'Closes #9', reviews: [RV('bob', 'CHANGES_REQUESTED')] }), 2: PR(2, 'stuart') },
    issues: { 9: issue(9) },
    board: { 9: COL.changes },
  });
  const f = x.put('t', 'it is not a defect');
  const r = x.run('fsd-pr', ['reply', '1', f]);
  assert.equal(r.status, 0, r.stdout);
  assert.match(r.stdout, /PR #1 answered; review requested again from fsd-bob \| #9→In Review/);
  assert.equal(x.gh().prs[1].comments[0].body, 'it is not a defect');
  assert.deepEqual(x.gh().prs[1].reviewRequests, [{ login: 'fsd-bob' }]);
  assert.equal(x.col(9), COL.review);
  assert.equal(x.outbox('stuart')[0].quiet, undefined);
  assert.equal(x.run('fsd-pr', ['reply', '2', f]).status, 1);
  for (const a of [['reply'], ['reply', '1'], ['reply', 'x', f]]) {
    assert.equal(x.run('fsd-pr', a).status, 2);
  }
  assert.equal(x.run('fsd-pr', ['reply', '1', '-'], {}, 'from stdin').status, 0);
});
function dev({ issueN, agent = 'stuart', runner = '', prs, gh, body = '' } = {}) {
  const r = gitRepo(),
    x = world({ agent, runner, gh, prs, issues: { 9: issue(9, body ? { body } : {}) }, board: { 9: COL.dev } });
  const dir = r.branch(issueN ? `fix/${issueN}-x` : 'chore/x', issueN ? `fix: x (#${issueN})` : 'chore: x');
  if (issueN) {
    r.g(r.repo, 'config', `branch.fix/${issueN}-x.fsd-issue`, String(issueN));
  }
  const open = (args, env = {}, input) =>
    x.run(
      'fsd-pr',
      ['open', ...args, '-C', dir],
      { FSD_REPO: r.repo, FAKE_GH_HEAD: r.g(dir, 'rev-parse', 'HEAD'), ...env },
      input,
    );
  return { ...r, x, dir, open, remote: (b) => r.g(r.repo, 'ls-remote', 'origin', b) };
}
test('open: a new PR with a task, then an update with the reply and the verification', () => {
  const d = dev({ issueN: 9 });
  const a = d.open(['fix: x', '--verified', '-', '--dev', 'changed y'], {}, 'npm test');
  assert.equal(a.status, 0, a.stdout + a.stderr);
  assert.match(a.stdout, /PR #100 https.*#9→In Review/);
  const p = d.x.gh().prs[100];
  assert.match(
    p.body,
    /^Closes #9\n\n## What changed\n- fix: x \(#9\)\n\n## How I verified it\nnpm test\n\n## Deviations from the SPEC\nchanged y\n$/,
  );
  assert.ok(d.remote('fix/9-x'));
  assert.equal(d.x.col(9), COL.review);
  assert.ok(d.x.outbox('stuart').every((m) => m.quiet));
  writeFileSync(join(d.dir, 'z'), '');
  d.g(d.dir, 'add', '-A');
  d.g(d.dir, 'commit', '-q', '-m', 'fix: y (#9)');
  const b = d.open(['--reply', '-', '--verified', d.x.put('v', 'again')], {}, 'done');
  assert.equal(b.status, 0, b.stdout + b.stderr);
  assert.match(b.stdout, /PR #100 updated/);
  assert.deepEqual(
    d.x.gh().prs[100].comments.map((c) => c.body.split('\n')[0]),
    ['done', `Re-verified on ${d.g(d.dir, 'rev-parse', '--short', 'HEAD')}:`],
  );
  assert.equal(d.open(['--docs', 'x']).status, 2);
  const o = dev();
  assert.match(o.open(['chore: x', '--docs']).stdout, /PR #100/);
  assert.match(o.x.gh().prs[100].body, /^## What changed[\s\S]*Documentation only[\s\S]*None\.\n$/);
  const rv = dev({ agent: 'mel' });
  rv.open(['docs: x', '--docs']);
  assert.deepEqual(
    rv.x
      .outbox('mel')
      .map((m) => m.to)
      .sort(),
    ['bob', 'kevin'],
  );
});
test('open refuses before any push: wrong use, branch, closed issue, nothing new, commit out of the rule, conflict', () => {
  const no = (d, args, re, status = 1, env, input) => {
    const r = d.open(args, env, input);
    assert.equal(r.status, status, r.stdout);
    assert.match(r.stdout, re);
    assert.equal(d.remote('chore/x') + d.remote('fix/9-x'), '');
  };
  no(dev(), [], /usage: fsd-pr open/, 2);
  no(dev(), ['t', '--verified', '-', '--reply', '-'], /only one of --verified/, 2, {}, 'x');
  const nt = dev();
  const r = nt.open(['--docs', '--verified', nt.x.put('v', 'x')]);
  assert.match(r.stdout, /a new PR needs a title/);
  const nv = dev();
  assert.match(nv.open(['t', '--verified', nv.x.put('v', ' ')]).stdout, /a new PR needs --verified/);
  const b = dev();
  b.g(b.dir, 'branch', '-m', 'whatever');
  no(b, ['t', '--docs'], /outside the pattern/);
  const c = dev({ issueN: 9 });
  c.x.setGh((s) => {
    s.issues[9].state = 'CLOSED';
  });
  no(c, ['t', '--docs'], /the task's issue #9 is not open/);
  const e = dev();
  e.g(e.dir, 'reset', '-q', '--hard', 'origin/develop');
  no(e, ['t', '--docs'], /no new commit/);
  const w = dev();
  w.g(w.dir, 'commit', '-q', '--allow-empty', '-m', 'wip');
  no(
    w,
    ['t', '--docs'],
    /commit outside the rule \(no task\)[\s\S]*wip\n {4}✖ {3}subject may not be empty\nfix the message/,
  );
  const t = dev({ issueN: 9 });
  t.g(t.dir, 'commit', '-q', '--allow-empty', '-m', 'wip');
  no(t, ['t', '--docs'], /task #9: the header ends with \(#9\)/);
  const k = dev();
  writeFileSync(join(k.dir, 'f'), 'mine\n');
  k.g(k.dir, 'commit', '-qam', 'fix: f');
  writeFileSync(join(k.repo, 'f'), 'other\n');
  k.g(k.repo, 'commit', '-qam', 'fix: g');
  k.g(k.repo, 'push', '-q', 'origin', 'develop');
  no(k, ['t', '--docs'], /conflicts with develop; nothing was sent\. Files:\n {2}f\n/);
  const og = dev();
  const bin = join(og.d, 'bin');
  mkdirSync(bin);
  exe(
    join(bin, 'git'),
    `case "$*" in *merge-tree*) echo "error: unknown option" >&2; exit 129;; esac; exec /usr/bin/git "$@"`,
  );
  no(og, ['t', '--docs'], /needs git ≥ 2\.38/, 3, { PATH: `${bin}:${process.env.PATH}` });
});
test('open in the session: the delivery is required and checked for a task; a documents branch without a task goes without', () => {
  const mk = () => dev({ issueN: 9, runner: 'session' });
  const head = (d) => d.g(d.dir, 'rev-parse', 'HEAD');
  const env = (d) => {
    d.x.put('.fsd/marks.json', { 'fix/9-x': { issue: '9' } });
    return { FSD_AGENT: 'stuart' };
  };
  let d = mk();
  let r = d.open(['fix: x', '--verified', '-'], env(d), 'x');
  assert.equal(r.status, 1);
  assert.match(r.stdout, /invalid delivery: nothing was sent\.\n- missing --delivery/);
  assert.equal(d.remote('fix/9-x'), '');
  d = mk();
  const good = (o = {}) =>
    d.x.put('e.json', {
      ...ex,
      card: 9,
      head: head(d),
      branch: 'fix/9-x',
      acceptance: [1, 2].map((item) => ({ ...ex.acceptance[0], item })),
      ...o,
    });
  r = d.open(['fix: x', '--verified', '-', '--delivery', good()], env(d), 'x');
  assert.equal(r.status, 0, r.stdout);
  assert.match(r.stdout, /delivery 9-/);
  assert.equal(d.x.deliveries('code-delivery')[0].pr, 100);
  for (const bad of [
    { card: 8 },
    { head: 'b'.repeat(40) },
    { branch: 'other' },
    { role: 'mel' },
    { acceptance: [ex.acceptance[0]] },
  ]) {
    d = mk();
    r = d.open(['fix: x', '--verified', '-', '--delivery', good(bad)], env(d), 'x');
    assert.equal(r.status, 1, JSON.stringify(bad));
    assert.equal(d.remote('fix/9-x'), '');
  }
  const k = dev({ agent: 'kevin', runner: 'session' });
  assert.equal(k.open(['docs: x', '--docs']).status, 0);
});
test('open in the session: a branch that changes the wizard needs delivery.wizard, which goes to the "## Wizard" of the PR', () => {
  const d = dev({ issueN: 9, runner: 'session' });
  d.x.put('.fsd/marks.json', { 'fix/9-x': { issue: '9' } });
  mkdirSync(join(d.dir, 'src', 'cli', 'wizard'), { recursive: true });
  writeFileSync(join(d.dir, 'src', 'cli', 'wizard', 'steps.ts'), 'x');
  d.g(d.dir, 'add', '-A');
  d.g(d.dir, 'commit', '-q', '-m', 'fix: y (#9)');
  const e = (o = {}) =>
    d.x.put('e.json', {
      ...ex,
      card: 9,
      head: d.g(d.dir, 'rev-parse', 'HEAD'),
      branch: 'fix/9-x',
      acceptance: [1, 2].map((item) => ({ ...ex.acceptance[0], item })),
      ...o,
    });
  const open = (o) => d.open(['fix: x', '--verified', '-', '--delivery', e(o)], { FSD_AGENT: 'stuart' }, 'x');
  let r = open(); // files does not mention the wizard, but the branch's diff changes it
  assert.equal(r.status, 1);
  assert.match(r.stdout, /\$\.wizard: required because the delivery changes src\/cli\/wizard\/steps\.ts/);
  assert.equal(d.remote('fix/9-x'), '');
  r = open({ wizard: 'Esc on step 2 goes back to step 1.' });
  assert.equal(r.status, 0, r.stdout);
  assert.match(
    d.x.gh().prs[100].body,
    /## Deviations from the SPEC\nNone\.\n\n## Wizard\nEsc on step 2 goes back to step 1\.\n$/,
  );
  r = open({ wizard: 'Now Esc on step 2 leaves the wizard.' }); // a PR that already exists: the section is replaced, not repeated
  assert.equal(r.status, 0, r.stdout);
  const b = d.x.gh().prs[100].body;
  assert.equal(b.match(/## Wizard/g).length, 1);
  assert.match(b, /^Closes #9\n[\s\S]*## Wizard\nNow Esc on step 2 leaves the wizard\.\n$/);
});
test('open: right after the push, a stale head of GitHub does not send the card back', () => {
  const d = dev({ issueN: 9 });
  d.open(['fix: x', '--docs']);
  d.x.setGh((s) => {
    s.prs[100].reviews = [RV('bob', 'CHANGES_REQUESTED', s.prs[100].headRefOid)];
    s.prs[100].mergeable = 'CONFLICTING';
  });
  d.x.put('board.json', { 9: COL.changes });
  d.g(d.dir, 'commit', '-q', '--allow-empty', '-m', 'fix: z (#9)');
  assert.match(d.open(['--docs', '--verified', d.x.put('v', 'x')]).stdout, /updated/);
  assert.equal(d.x.col(9), COL.review);
});
test('commitlint missing: installed once with npm ci; fails clearly without package.json, npm, or the tool in it; an old lock is taken', async () => {
  const mk = () => {
    const d = dev();
    rmSync(join(d.repo, 'node_modules'), { recursive: true });
    const bin = join(d.d, 'bin');
    mkdirSync(bin);
    return {
      ...d,
      bin,
      npm: (b) => exe(join(bin, 'npm'), b),
      go: () => d.open(['chore: x', '--docs'], { PATH: `${bin}:${process.env.PATH}` }),
    };
  };
  let d = mk();
  assert.match(d.go().stdout, /commitlint is missing and there is no package\.json/);
  d = mk();
  writeFileSync(join(d.repo, 'package.json'), '{}');
  d.npm('echo broke >&2; exit 1');
  assert.match(d.go().stdout, /npm ci failed in .*broke/);
  assert.equal(existsSync(join(d.repo, '.git', 'fsd-npm-ci.lock')), false);
  d.npm('exit 0');
  assert.match(d.go().stdout, /npm ci finished but commitlint did not come/);
  d.npm(
    `mkdir -p ${d.repo}/node_modules/.bin; printf '#!/bin/sh\\nexit 0\\n' > ${d.repo}/node_modules/.bin/commitlint; chmod +x ${d.repo}/node_modules/.bin/commitlint`,
  );
  const lock = join(d.repo, '.git', 'fsd-npm-ci.lock');
  mkdirSync(lock);
  const old = new Date(Date.now() - 11 * 60000);
  utimesSync(lock, old, old);
  const r = d.go();
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /running npm ci/);
  assert.doesNotMatch(d.go().stdout, /npm ci/);
  const w = mk();
  writeFileSync(join(w.repo, 'package.json'), '{}');
  w.npm('exit 9');
  mkdirSync(join(w.repo, '.git', 'fsd-npm-ci.lock'));
  spawn(
    'sh',
    [
      '-c',
      `sleep 1; mkdir -p ${w.repo}/node_modules/.bin; printf '#!/bin/sh\\nexit 0\\n' > ${w.repo}/node_modules/.bin/commitlint; chmod +x ${w.repo}/node_modules/.bin/commitlint; rmdir ${w.repo}/.git/fsd-npm-ci.lock`,
    ],
    { stdio: 'ignore' },
  );
  const q = w.go();
  assert.equal(q.status, 0, q.stdout);
  assert.doesNotMatch(q.stdout, /running npm ci/);
});
