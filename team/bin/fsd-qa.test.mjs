// fsd-qa end to end: with the real test terminal (tmux on its own socket), out of the session and in the session (fake fsd-run-exec).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { writeFileSync, existsSync, rmSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { world, gitRepo, PR, RV, issue, json, TEAM, exe } from '../setup/cmd-world.mjs';
const { STAGE: COL } = await import('./fsd-stages.mjs');
const is = (r, code, re) => {
  assert.equal(r.status, code, r.stdout + r.stderr);
  if (re) {
    assert.match(r.stdout, re);
  }
  return r;
};
const up = () => {
  const s = `qp-${process.pid}`,
    ok = spawnSync('tmux', ['-L', s, 'new-session', '-d', 'sleep 5']).status === 0;
  if (ok) {
    spawnSync('tmux', ['-L', s, 'kill-server']);
  }
  return ok;
};
const skip = spawnSync('tmux', ['-V']).status !== 0 || (!process.env.CI && !up()) ? 'no tmux' : false;
let k = 0;
const A = 'a'.repeat(40),
  ex = json(join(TEAM, 'contracts', 'examples', 'qa', 'valid.json'));
function qa({ runner = 'session', prs, rx = 'exit 0', issues, agent = 'bob', repo } = {}) {
  const x = world({
      agent,
      runner,
      prs: prs || { 20: PR(20, 'stuart', { body: 'Closes #9' }) },
      issues: issues || { 9: issue(9) },
      board: { 9: COL.dev },
    }),
    sock = `fsd-qt-${process.pid}-${++k}`;
  exe(
    join(x.st, 'rx'),
    `echo "$*" >> ${x.st}/rx.log\ncase "$1" in run) shift 3; exec bash -c "$*";; prep) ${rx};; esac`,
  );
  const run = (a, env = {}, input) =>
    x.run('fsd-qa', a, { FSD_QA_TMUX: sock, FSD_RUN_EXEC: join(x.st, 'rx'), FSD_REPO: repo || x.st, ...env }, input);
  return {
    x,
    sock,
    run,
    q: (...a) => run(a),
    end: () => spawnSync('tmux', ['-L', sock, 'kill-server']),
    state: () => json(join(x.st, 'qa', 'state.json')),
    log: () => readFileSync(join(x.st, 'rx.log'), 'utf8'),
  };
}
test(
  'session: prep, run, wait, the first fail repeated, finish with the delivery, and the PR of another head',
  { skip },
  () => {
    const m = qa();
    try {
      is(m.q('run', '1', 'true'), 1, /no verification in progress/);
      is(m.q('finish'), 1, /no verification/);
      is(
        m.q('prep', '20'),
        0,
        /PR #20 \| issue #9 \| aaaaaaa \| build ok \| 2 items \| #9→In Review \(Mel, Bob\)\n1\. a\n2\. b\n/,
      );
      assert.match(m.log(), /^prep qa-bob-20 https:\/\/github\.com\/.* a{40}$/m);
      is(m.q('run', '1', 'echo hi; echo $?'), 2, /command with \$\? refused[\s\S]*fsd-qa run 1 "echo hi"/);
      for (const a of [
        ['run'],
        ['run', '9', 'x'],
        ['run', '1'],
        ['key'],
        ['verdict'],
        ['verdict', '1'],
        ['verdict', '1', 'MAYBE'],
        ['wait', 'x'],
        ['wait', '600'],
        ['wait', '1', '2'],
        ['nothing'],
        [],
      ]) {
        assert.equal(m.q(...a).status, 2, a.join());
      }
      is(m.q('wait'), 1, /no item run/);
      is(m.q('run', 'x', 'echo early'), 2, /usage: fsd-qa run <k>/);
      is(m.q('run', '1', 'echo one'), 0, /\[item 1\] one\nEXIT=0/);
      is(m.q('wait'), 0, /item 1 already ended: EXIT=0/);
      is(m.q('verdict', '1', 'FAIL', 'two'), 0, /1st failure saved, it does not count yet/);
      is(m.q('verdict', '1', 'PASS'), 1, /was not run/);
      is(m.q('run', '1', 'exit 2'), 0, /EXIT=2/);
      is(m.q('verdict', '1', 'PASS'), 1, /exited with 2: PASS only with/);
      is(m.q('verdict', '1', 'PASS', 'fails on purpose'), 0, /1:PASS 2:-/);
      is(m.q('finish'), 1, /items without a verdict: 2/);
      is(m.q('run', '2', 'sleep 17; echo end'), 0, /INTERACTIVE SCREEN or slow command/);
      is(m.q('wait', '1'), 0, /STILL RUNNING after 1s/);
      is(m.q('wait', '20'), 0, /end\nEXIT=0/);
      is(m.q('verdict', '--all-pass'), 0, /1:PASS 2:PASS/);
      is(m.q('bug', 'breaks', 'does not break'), 0, /bug https.*#100→Backlog.*notified: kevin/);
      assert.match(m.x.gh().issues[100].body, /## Steps\n1\. `sleep 17; echo end`/);
      is(m.q('bug', 'x'), 2);
      is(m.q('finish'), 1, /missing --delivery/);
      const e = m.x.put('e.json', {
        ...ex,
        card: 9,
        pr: 20,
        head: A,
        verdict: 'pass',
        acceptance: [1, 2].map((item) => ({ item, command: 'echo', exit: 0, result: 'pass' })),
      });
      m.x.setGh((s) => {
        s.prs[20].headRefOid = 'b'.repeat(40);
      });
      is(m.q('finish', '--delivery', e), 1, /the PR changed \(bbbbbbb ≠ aaaaaaa\)/);
      m.x.setGh((s) => {
        s.prs[20].headRefOid = A;
      });
      is(m.q('finish', '--delivery', e), 0, /#20 approved/);
      const r = m.x.gh().prs[20].reviews[0];
      assert.equal(r.state, 'APPROVED');
      assert.match(r.body, /## Repeated items\n- Item 1: the 1st attempt failed \(exit 0[\s\S]*The result oscillated/);
      assert.equal(m.x.deliveries('qa').length, 1);
      // Once the report is published, nothing else runs on this PR: finish closes the terminal and the worktree.
      assert.equal(existsSync(join(m.x.st, 'qa', 'state.json')), false);
      assert.match(m.log(), /^clean qa-bob-20$/m);
      is(m.q('finish', '--delivery', e), 1, /no verification in progress/);
      is(m.q('run', '1', 'echo again'), 1, /no verification in progress/);
      is(m.q('bug', 'exits with 3', 'exits with 0', '1'), 1, /no verification in progress/);
      assert.equal(m.x.gh().prs[20].reviews.length, 1);
      is(m.q('clean'), 0, /clean/);
      is(m.q('prep', '20'), 0, /ALREADY VERIFIED on aaaaaaa/);
      m.x.setGh((s) => {
        s.issues[20] = { number: 20, comments: [] };
      });
      is(m.run(['prep', '20'], { FSD_QA_REDO: '20', FSD_AUTHOR: 'owner' }), 1, /FSD_QA_REDO refused/);
      m.x.setGh((s) => {
        s.issues[20] = {
          number: 20,
          comments: [{ author: { login: 'intruder' }, body: 'FSD_QA_REDO: verify' }, { author: null }],
        };
      });
      is(m.run(['prep', '20'], { FSD_QA_REDO: '20', FSD_AUTHOR: 'owner' }), 1, /FSD_QA_REDO refused/);
      m.x.setGh((s) => {
        s.issues[20] = { number: 20, comments: [{ author: { login: 'owner' }, body: 'FSD_QA_REDO: verify' }] };
      });
      is(m.run(['prep', '20'], { FSD_QA_REDO: '20', FSD_AUTHOR: 'owner' }), 0, /author decision on PR #20/);
      is(m.q('clean'), 0, /clean/);
      is(m.q('run', '1', 'x'), 1);
    } finally {
      m.end();
    }
  },
);
test(
  'session: a confirmed fail asks for changes with the steps; a broken build; a closed terminal; refusals of prep',
  { skip },
  () => {
    const m = qa();
    try {
      m.q('prep', '20');
      for (const i of [0, 1]) {
        void i;
        m.q('run', '1', 'echo bad; exit 1');
        m.q('verdict', '1', 'FAIL', 'good');
      }
      m.q('verdict', '2', 'FAIL', 'cannot be run');
      const e = m.x.put('e.json', {
        ...ex,
        card: 9,
        pr: 20,
        head: A,
        verdict: 'fail',
        acceptance: [1, 2].map((item) => ({ item, command: 'echo', exit: 1, result: 'fail' })),
      });
      is(m.q('finish', '--delivery', e), 0, /changes requested \(items 1,2\)/);
      const r = m.x.gh().prs[20].reviews[0];
      assert.equal(r.state, 'CHANGES_REQUESTED');
      assert.match(r.body, /## Steps to reproduce\n1\. `echo bad; exit 1`/);
    } finally {
      m.end();
    }
    const b = qa({ rx: 'echo "tsc failed" >&2; exit 1' });
    try {
      is(b.q('prep', '20'), 1, /BUILD FAILED on aaaaaaa: tsc failed/);
      const e = b.x.put('e.json', {
        ...ex,
        card: 9,
        pr: 20,
        head: A,
        verdict: 'fail',
        acceptance: [1, 2].map((item) => ({ item, command: 'npm ci', exit: 1, result: 'fail' })),
      });
      is(b.run(['finish', '--delivery', e], { FSD_DRY: '1' }), 0, /\[dry\]/);
      is(b.q('finish', '--delivery', e), 0, /changes requested \(items 1\)/);
      // broken build: finish cleans up, as on every PR
      assert.equal(existsSync(join(b.x.st, 'qa', 'state.json')), false);
      assert.match(b.log(), /^clean qa-bob-20$/m);
    } finally {
      b.end();
    }
    const c = qa();
    try {
      c.q('prep', '20');
      c.end();
      is(c.q('run', '1', 'x'), 1, /test terminal closed/);
    } finally {
      c.end();
    }
    const no = (o, re, code = 1) => {
      const n = qa(o);
      try {
        is(n.q('prep', '20'), code, re);
      } finally {
        n.end();
      }
    };
    no({ prs: { 20: PR(20, 'stuart', { state: 'MERGED' }) } }, /is MERGED/);
    no({ prs: { 20: PR(20, 'stuart', { mergeable: 'CONFLICTING', body: 'Closes #9' }) } }, /conflicts/);
    no({ prs: { 20: PR(20, 'stuart') } }, /without "Closes #<issue>"/);
    no({ issues: { 9: issue(9, { body: 'nothing' }) } }, /without acceptance items/);
    no(
      { prs: { 20: PR(20, 'stuart', { body: 'Closes #9', reviews: [RV('bob', 'CHANGES_REQUESTED')] }) } },
      /ALREADY VERIFIED/,
      0,
    );
    assert.equal(qa().q('prep').status, 2);
  },
);
test(
  'out of the session: the worktree of the PR, npm ci and build, keys on a screen, the previous item interrupted',
  { skip },
  () => {
    const g = gitRepo();
    g.g(g.repo, 'checkout', '-q', '-b', 'pr');
    writeFileSync(
      join(g.repo, 'package.json'),
      '{"name":"s","version":"1.0.0","scripts":{"build":"test ! -e broken"}}',
    );
    writeFileSync(
      join(g.repo, 'package-lock.json'),
      '{"name":"s","version":"1.0.0","lockfileVersion":3,"requires":true,"packages":{"":{"name":"s","version":"1.0.0"}}}',
    );
    g.g(g.repo, 'add', '-A');
    g.g(g.repo, 'commit', '-q', '-m', 'feat: x');
    const sha = g.g(g.repo, 'rev-parse', 'HEAD');
    g.g(g.repo, 'push', '-q', 'origin', 'HEAD:refs/pull/20/head');
    g.g(g.repo, 'checkout', '-q', 'develop');
    const agent = `bob`,
      Q = `/tmp/fsd-qa-${agent}`;
    rmSync(Q, { recursive: true, force: true });
    const m = qa({
      runner: '',
      repo: g.repo,
      agent,
      prs: { 20: PR(20, 'stuart', { body: 'Closes #9', headRefOid: sha }) },
    });
    try {
      is(m.q('prep', '20'), 0, new RegExp(`PR #20 \\| issue #9 \\| ${sha.slice(0, 7)} \\| build ok`));
      assert.ok(existsSync(join(Q, 'pr-20', 'package.json')));
      is(m.q('run', '1', 'echo $HOME'), 0, new RegExp(`${Q}/home\\nEXIT=0`));
      is(m.run(['run', '1', '-'], {}, 'seq 60'), 0, /\(\+\d+ lines above\)[\s\S]*60\nEXIT=0/);
      is(m.q('run', '2', 'read x; exit 5'), 0, /INTERACTIVE SCREEN/);
      is(m.q('run', '2', 'read x; echo "got $x"'), 0, /previous item ended with C-c/);
      is(m.q('key', '--text', 'hi'), 0);
      is(m.q('key', 'Enter'), 0, /got hi[\s\S]*EXIT=0/);
      is(m.q('run', '1', 'sleep 16; echo end'), 0, /INTERACTIVE SCREEN/);
      is(m.q('wait', '30'), 0, /end\nEXIT=0/);
      is(m.q('verdict', '--all-pass'), 0, /1:PASS 2:PASS/);
      is(m.q('finish'), 0, /#20 approved/);
      assert.equal(existsSync(join(Q, 'pr-20')), false);
      is(m.q('clean'), 0, /clean/);
    } finally {
      m.end();
      rmSync(Q, { recursive: true, force: true });
    }
  },
);
test('prep shows Bob what Stuart said changed in the wizard (the "## Wizard" of the PR)', { skip }, () => {
  const body = 'Closes #9\n\n## How I verified it\nnpm test\n\n## Wizard\nEsc on step 2 goes back to step 1.\n';
  const m = qa({ prs: { 20: PR(20, 'stuart', { body }) } });
  try {
    is(m.q('prep', '20'), 0, /\n2\. b\nwizard \(from the PR\):\nEsc on step 2 goes back to step 1\.\n$/);
  } finally {
    m.end();
  }
  const n = qa();
  try {
    assert.doesNotMatch(is(n.q('prep', '20'), 0).stdout, /wizard \(from the PR\)/);
  } finally {
    n.end();
  }
});
