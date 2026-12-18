// The team commands as processes, case by case: fsd-review, fsd-issue, fsd-arch, fsd-dev, fsd-progress, fsd-alert, fsd-admit, fsd-audit, fsd-say…
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { world, gitRepo, PR, RV, RED, issue, labels, json, TEAM, exe } from '../setup/cmd-world.mjs';
const { STAGE: COL } = await import('./fsd-stages.mjs');
const ex = (k) => json(join(TEAM, 'contracts', 'examples', k, 'valid.json')),
  A = 'a'.repeat(40);
const is = (r, code, re) => {
  assert.equal(r.status, code, r.stdout + r.stderr);
  if (re) {
    assert.match(r.stdout, re);
  }
  return r;
};

test('fsd-review: start, diff with and without paths, read, post; refusals', () => {
  const diff =
    'diff --git a/src/a.ts b/src/a.ts\n+one\ndiff --git a/package-lock.json b/package-lock.json\n+lock\ndiff --git a/docs/b.md b/docs/b.md\n+two\n';
  const prs = {
    20: PR(20, 'stuart', {
      body: 'Closes #9',
      files: [
        { path: 'src/a.ts', additions: 3, deletions: 1 },
        { path: 'package-lock.json', additions: 9, deletions: 9 },
      ],
      diff,
      reviews: [RV('bob', 'CHANGES_REQUESTED', A, { body: 'missing the test' }), RV('mel', 'APPROVED', 'b'.repeat(40))],
      lineComments: [
        { path: 'src/a.ts', line: 3, user: { login: 'fsd-bob[bot]' }, body: 'wrong\n  here' },
        { path: 'x', line: null, body: 'velho' },
        { path: 'y', line: 1, in_reply_to_id: 4, body: 'resposta' },
      ],
    }),
    21: PR(21, 'stuart', { mergeable: 'CONFLICTING' }),
    22: PR(22, 'stuart'),
  };
  const x = world({ agent: 'mel', runner: '', prs, issues: { 9: issue(9) }, board: { 9: COL.review } }),
    r = (...a) => x.run('fsd-review', a);
  is(r('start', '20'), 0, /#20 pr 20 \| head aaaaaaa \| 2 files \(1 hidden\).*\nsrc\/a\.ts \+3 -1\n$/);
  is(r('diff', '20'), 0, /one[\s\S]*two/);
  assert.doesNotMatch(r('diff', '20').stdout, /lock/);
  is(r('diff', '20', 'package-lock.json'), 0, /lock/);
  is(r('diff', '20', 'docs/'), 0, /^diff --git a\/docs\/b\.md[\s\S]*two\n$/);
  is(r('diff', '20', 'nothing'), 0, /no file with that path/);
  is(
    r('read', '20'),
    0,
    /## fsd-bob \(CHANGES_REQUESTED, aaaaaaa\)\nmissing the test[\s\S]*src\/a\.ts:3 — fsd-bob: wrong here\n$/,
  );
  is(r('read', '22'), 0, /no open request/);
  const t = x.put('t', 'all good');
  is(r('post', '20', 'comment', t), 0, /#20 review comment posted \(aaaaaaa\)\n/);
  is(r('post', '20', 'approve', t), 0, /review approve posted/);
  is(r('post', '20', 'changes', t), 0, /review changes posted.*Changes Requested/);
  is(r('post', '20', 'approve', t), 1, /run fsd-review start 20/);
  r('start', '20');
  x.setGh((s) => {
    s.prs[20].headRefOid = 'c'.repeat(40);
  });
  is(r('post', '20', 'approve', t), 1, /new commit \(ccccccc\)/);
  is(r('post', '22', 'approve', x.put('v', ' ')), 2, /empty review/);
  for (const a of [
    ['start', '21'],
    ['post', '21', 'approve', t],
  ]) {
    is(r(...a), 1, /conflicts with develop/);
  }
  for (const a of [
    [],
    ['start'],
    ['start', 'x'],
    ['nothing', '20'],
    ['post', '20', 'x', t],
    ['post', '20', 'approve'],
  ]) {
    is(r(...a), 2);
  }
  is(r('start', '99'), 1, /not found/);
  const big = world({
    agent: 'mel',
    runner: '',
    prs: { 20: PR(20, 'stuart', { diff: 'diff --git a/a b/a\n' + '+l\n'.repeat(900) }) },
  });
  is(big.run('fsd-review', ['diff', '20']), 0, /… \+\d+ lines: pass paths \(fsd-review diff 20 <path>\)/);
  const dry = world({ agent: 'mel', runner: '', prs });
  dry.run('fsd-review', ['start', '22']);
  is(dry.run('fsd-review', ['post', '22', 'changes', t], { FSD_DRY: '1' }), 0, /\[dry\] /);
  assert.ok(existsSync('/tmp/fsd-mel/review-22.json'));
});
test('fsd-review in the session: the delivery must be of this PR, this head, this verdict and this role', () => {
  const x = world({ agent: 'mel', prs: { 20: PR(20, 'stuart') } });
  x.run('fsd-review', ['start', '20']);
  const t = x.put('t', 'ok'),
    post = (o) =>
      x.run('fsd-review', [
        'post',
        '20',
        'approve',
        t,
        ...(o
          ? ['--delivery', x.put('e.json', { ...ex('review'), card: 9, pr: 20, head: A, verdict: 'approve', ...o })]
          : []),
      ]);
  is(post(null), 1, /missing --delivery/);
  for (const bad of [{ pr: 21 }, { head: 'b'.repeat(40) }, { verdict: 'changes' }, { role: 'bob' }, { dod: {} }]) {
    is(post(bad), 1, /invalid delivery: nothing was posted/);
  }
  assert.equal(x.gh().prs[20].reviews.length, 0);
  is(post({}), 0);
  assert.equal(x.deliveries('review').length, 1);
});
test('fsd-issue show: short, whole, the handoff and the decisions', () => {
  const x = world({
      issues: {
        9: issue(9, {
          body: 'l\n'.repeat(60),
          labels: labels('size:S', 'bug'),
          comments: [
            { author: { login: 'fsd-mel' }, body: '**Architect handoff**\n\n**Plan:** p' },
            { body: 'Decision (PM, 2026-11-01): yes' },
            { body: 'Decision (author, 2026-11-02): no\nmore' },
            { body: 'chat' },
          ],
        }),
      },
    }),
    r = (...a) => x.run('fsd-issue', a);
  is(
    r('show', '9'),
    0,
    /^#9 t9 \[OPEN\] size:S,bug\n[\s\S]*… \+\d+ lines[\s\S]*--- handoff \(fsd-mel\)[\s\S]*--- decisions\nDecision \(PM, 2026-11-01\): yes\nDecision \(author, 2026-11-02\): no\n$/,
  );
  assert.doesNotMatch(r('show', '9', '--full').stdout, /… \+/);
  is(r('show'), 2);
  is(r('show', '8'), 1, /not found/);
  is(r(), 2);
  is(r('ask', '9'), 2);
});
test('fsd-issue new: sections by size, duplicates, labels, column, milestone; held in the session', () => {
  const x = world({ agent: 'kevin', runner: '', issues: { 9: issue(9, { title: 'wizard falha sempre' }) }, board: {} }),
    S = '## What\na\n## Acceptance\n- b',
    M = '## What\na\n## Why\nb\n## Acceptance\n- c\n## References\nd',
    n = (a, input) => x.run('fsd-issue', ['new', ...a], {}, input);
  is(n(['Novo defeito', '--area', 'cli', '--size', 'S', '-'], S), 0, /#100 https.*\| .*#100 → Backlog|#100→Backlog/);
  assert.deepEqual(
    x.gh().issues[100].labels.map((l) => l.name),
    ['area:cli', 'size:S'],
  );
  is(n(['Outro', '--area', 'cli', '--size', 'M', '--to', 'devReady', '--milestone', 'F1', '-'], M), 0);
  assert.equal(x.col(101), COL.devReady);
  is(n(['Outro', '--area', 'cli', '--size', 'M', '-'], S), 1, /missing sections: Why, References/);
  is(n(['Wizard falha sempre', '--area', 'cli', '--size', 'S', '-'], S), 1, /possible duplicates: #9/);
  is(n(['Wizard falha sempre', '--area', 'cli', '--size', 'S', '--force', '-'], S), 0);
  for (const a of [
    [],
    ['t'],
    ['t', '--area', 'x'],
    ['t', '--area', 'x', '--size', 'Z', '-'],
    ['--area', 'x', '--size', 'S', '-'],
  ]) {
    is(n(a, S), 2);
  }
});
test('fsd-issue decide and triage: only Kevin; each decision of the contract; invalid changes nothing', () => {
  const x = world({
    agent: 'kevin',
    issues: { 9: issue(9, { labels: labels('decision', 'size:L') }) },
    board: { 9: COL.backlog },
  });
  is(x.run('fsd-issue', ['decide', '9', 'vai']), 0, /decision recorded/);
  assert.match(x.gh().issues[9].comments[0].body, /^Decision \(PM, \d{4}-\d\d-\d\d\): vai$/);
  assert.ok(!x.gh().issues[9].labels.some((l) => l.name === 'decision'));
  is(x.run('fsd-issue', ['decide', '9']), 2);
  for (const c of [
    ['decide', '9', 'x'],
    ['triage', '9'],
  ]) {
    is(x.run('fsd-issue', c, { FSD_AGENT: 'mel' }), 1, /only kevin/);
  }
  const t = (o) =>
    x.run('fsd-issue', ['triage', '9', '--delivery', x.put('e.json', { ...ex('triage'), card: 9, ...o })]);
  is(x.run('fsd-issue', ['triage']), 2);
  is(x.run('fsd-issue', ['triage', '9']), 1, /missing --delivery/);
  is(t({ dod: {} }), 1, /nothing changed/);
  is(t({ card: 8 }), 1);
  is(t({}), 0, /#9 triaged: accept \| size:S/);
  assert.deepEqual(
    x.gh().issues[9].labels.map((l) => l.name),
    ['size:S'],
  );
  assert.equal(x.col(9), COL.devReady);
  is(t({ decision: 'author-decision' }), 0, /awaiting the author decision/);
  assert.match(x.gh().issues[9].comments.at(-1).body, /^Deadlock: author decision needed/);
  is(t({ decision: 'duplicate' }), 0, /closed as duplicate/);
  is(t({ decision: 'reject' }), 0, /declined and closed/);
  assert.equal(x.gh().issues[9].state, 'CLOSED');
});
test('fsd-arch: sections by size, the handoff once, the plan of the delivery, refusals', () => {
  const full = ['What to do', 'Files', 'Contracts', 'Risks', 'Out of scope', 'Verification']
      .map((h) => `**${h}:** x`)
      .join('\n'),
    mk = (o = {}, runner = '') =>
      world({
        agent: 'mel',
        runner,
        issues: { 9: issue(9, { labels: labels('size:L'), ...o }) },
        board: { 9: COL.archReady },
      });
  let x = mk();
  const pub = (body, ...a) => x.run('fsd-arch', ['publish', '9', '-', ...a], {}, body);
  is(x.run('fsd-arch', ['start', '9']), 0, /\[size:L: What to do, Files/);
  assert.equal(x.col(9), COL.arch);
  is(pub('**What to do:** x'), 1, /missing sections: Files/);
  is(pub(full), 0, /handoff published/);
  assert.match(x.gh().issues[9].comments[0].body, /^\*\*Architect handoff\*\*\n\n/);
  assert.equal(x.col(9), COL.devReady);
  is(pub(full), 1, /already has an Architect handoff/);
  is(pub(`**Architect handoff**\n${full}`, '--again'), 0);
  x = mk({ labels: labels('size:M'), body: 'none', state: 'CLOSED' });
  is(x.run('fsd-arch', ['start', '9']), 0, /\[CLOSED\][\s\S]*issue has no Acceptance section/);
  is(pub('**What to do** a **Files** b **Verification** c'), 0);
  is(mk({ labels: [] }).run('fsd-arch', ['start', '9']), 1, /has no size:S\|M\|L/);
  is(mk({ labels: labels('size:S') }).run('fsd-arch', ['start', '9']), 1, /is size:S: no handoff/);
  for (const a of [[], ['start'], ['none', '9']]) {
    is(mk().run('fsd-arch', a), 2);
  }
  x = mk({}, 'session');
  is(pub(full), 1, /missing --delivery/);
  const e = (o) => x.put('e.json', { ...ex('architecture'), card: 9, acceptance: ['item one', 'item two'], ...o });
  is(pub(full, '--delivery', e({ card: 8 })), 1, /nothing was published/);
  is(pub(full, '--delivery', e({})), 0);
  assert.match(x.gh().issues[9].comments[0].body, /\*\*Plan:\*\* mergeGate/);
  x = mk({}, 'session');
  is(pub(`**Plan:** my own\n${full}`, '--delivery', e({})), 0);
  assert.doesNotMatch(x.gh().issues[9].comments[0].body, /mergeGate/);
});
test('fsd-dev: start in and out of the session, one card at a time, a correction sends the other back, sync', () => {
  const g = gitRepo(),
    x = world({
      agent: 'stuart',
      runner: '',
      issues: { 9: issue(9, { title: 'feat(x): Ação Nova!' }), 8: issue(8) },
      board: { 9: COL.devReady, 8: COL.devReady },
    }),
    d = (...a) =>
      x.run('fsd-dev', a, {
        FSD_REPO: g.repo,
        GIT_AUTHOR_NAME: 't',
        GIT_AUTHOR_EMAIL: 't@t',
        GIT_COMMITTER_NAME: 't',
        GIT_COMMITTER_EMAIL: 't@t',
      });
  is(d('start', '9'), 0, /worktree .*\.claude\/worktrees\/feature-9-acao-nova \| branch feature\/9-acao-nova/);
  assert.equal(g.g(g.repo, 'config', 'branch.feature/9-acao-nova.fsd-issue'), '9');
  is(d('start', '8'), 1, /stuart already has #9 in Developing/);
  is(d('start', '9'), 0);
  is(d('start', '-', 'Só Docs', '--docs'), 0, /branch docs\/so-docs/);
  x.setGh((s) => {
    s.prs = {
      20: PR(20, 'stuart', { headRefName: 'fix/8-t8', body: 'Closes #8', reviews: [RV('bob', 'CHANGES_REQUESTED')] }),
    };
  });
  is(d('start', '8', '--fix'), 0, /#9→Ready for Development/);
  assert.equal(x.col(8), COL.dev);
  is(
    x.run('fsd-dev', ['start', '-', 'plain'], { FSD_REPO: g.repo, FSD_DRY: '1' }),
    0,
    /\[dry\] marks of feature\/plain: issue=- agent=stuart \(git config\)/,
  );
  for (const a of [['start'], ['start', 'x'], ['start', '-'], ['sync'], []]) {
    is(d(...a), 2);
  }
  is(d('start', '77'), 1, /not found/);
  const w = g.branch('fix/5-a');
  is(d('sync', '-C', w), 0, /^ok\n/);
  writeFileSync(join(w, 'f'), 'mine\n');
  g.g(w, 'commit', '-qam', 'fix: f');
  writeFileSync(join(g.repo, 'f'), 'theirs\n');
  g.g(g.repo, 'commit', '-qam', 'fix: g');
  g.g(g.repo, 'push', '-q', 'origin', 'develop');
  is(d('sync', '-C', w), 1, /conflict: f \(resolve/);
  const t = g.branch('fix/6-b');
  g.g(g.repo, 'remote', 'set-url', 'origin', '/nowhere');
  is(d('sync', '-C', t), 1, /merge failed/);
});
test('fsd-progress: reads the board, the issues, the PRs, the PAUSE and the boxes; respects everyMin; a failed reading is one line', () => {
  const old = new Date(Date.now() - 45 * 60000).toISOString(),
    x = world({ agent: 'kevin', issues: { 9: issue(9, { updatedAt: old }) }, board: { 9: COL.dev } });
  x.put('inbox/mel', JSON.stringify({ t: old, from: 'a', text: 'b' }) + '\n');
  x.put('PAUSE', '');
  is(
    x.run('fsd-progress', ['--now', '--dry']),
    0,
    /stalled: #9 in Developing for 45 min, owner: stuart[\s\S]*notice waiting for 45 min in mel's box/,
  );
  assert.deepEqual(x.notices(), []);
  is(x.run('fsd-progress'), 0, /stalled: #9/);
  assert.equal(x.notices().length, 2);
  assert.equal(x.run('fsd-progress').stdout, '');
  const f = world({ agent: 'kevin', gh: 'exit 1' }).run('fsd-progress', ['--now']);
  assert.equal(f.status, 0);
  assert.match(f.stderr, /read failed/);
  const fx = world({ agent: 'kevin' });
  assert.match(fx.run('fsd-progress', ['--now', '--fixture', fx.put('f.json', '{')]).stderr, /read failed/);
});
test('fsd-alert: toast, notify-send, file and the issue, in this order; what fails is said; dry shows the comment', () => {
  const mk = (o = {}) => {
    const x = world({ agent: 'kevin', issues: { 147: issue(147) }, ...o }),
      bin = join(x.st, 'bin');
    mkdirSync(bin);
    const on = (c, b) => exe(join(bin, c), b);
    on('powershell.exe', 'exit 1');
    on('notify-send', 'exit 1');
    return {
      x,
      on,
      run: (a, env = {}) => x.run('fsd-alert', a, { PATH: `${bin}:${process.env.PATH}`, ...env }),
      file: () => readFileSync(join(x.st, 'ALERT'), 'utf8'),
    };
  };
  let m = mk();
  is(m.run(['mel', 'stuck', 'a\nb']), 0, /^fsd-alert: file,github\n/);
  assert.equal(m.x.gh().issues[147].comments[0].body, '**fsd alert** mel: stuck — a b');
  assert.match(m.file(), /\tmel\tstuck\ta b\n/);
  m.on('notify-send', `echo "$*" > ${m.x.st}/ns`);
  is(m.run(['mel', 'x', 'y']), 0, /notify-send,file\n/);
  assert.match(readFileSync(join(m.x.st, 'ns'), 'utf8'), /fsd: mel x: y/);
  m.on('powershell.exe', `echo "$FSD_ALERT_TITLE|$FSD_ALERT_TEXT" > ${m.x.st}/ps`);
  is(m.run(['bob', 'x', 'y']), 0, /toast,file\n/);
  assert.equal(readFileSync(join(m.x.st, 'ps'), 'utf8'), 'fsd: bob|x: y\n');
  m = mk();
  const d = m.run(['mel', 'x', 'y'], { FSD_DRY: '1' });
  assert.match(d.stderr, /\[dry\] gh issue comment 147/);
  m = mk({ gh: 'echo offline >&2; exit 1' });
  const g = m.run(['mel', 'x', 'y']);
  assert.equal(g.stdout, 'fsd-alert: file\n');
  assert.match(g.stderr, /github: offline/);
  is(m.run([]), 0, /^usage/);
  is(m.run(['mel']), 0, /^usage/);
  m = mk({ gh: 'exit 1' });
  assert.match(m.run(['mel', 'x', 'y'], { FSD_STATE: '/dev/null/x' }).stdout, /no channel delivered/);
});
test('fsd-admit, fsd-audit, fsd-say, fsd-ask, fsd-await and fsd-deliver: use, success and refusal', () => {
  const x = world({
    agent: 'kevin',
    issues: {
      1: issue(1, {
        labels: labels('awaiting-author'),
        comments: [{ author: { login: 'fredericojacobi' }, body: 'Decision (author, 2026): aceito' }],
      }),
      2: issue(2, {
        labels: labels('awaiting-author'),
        comments: [{ author: { login: 'fredericojacobi' }, body: 'Decision (author, 2026): recuso' }],
      }),
    },
  });
  is(x.run('fsd-admit'), 0, /#1 → #1→Backlog[\s\S]*#2 closed/);
  assert.equal(x.gh().issues[2].state, 'CLOSED');
  is(world({ agent: 'kevin' }).run('fsd-admit'), 0, /nothing to do/);
  is(x.run('fsd-admit', [], { FSD_ADMIT_FIXTURE: x.put('a.json', '[]') }), 0, /nothing to do/);
  const t = x.put('t.jsonl', readFileSync(join(TEAM, 'docs', 'audit-fixtures', 'forbidden-command.jsonl'), 'utf8'));
  is(x.run('fsd-audit', [t, '--role', 'stuart', '--card', '5']), 1, /turn \d+ · forbidden-command/);
  is(x.run('fsd-audit', [t, '--role', 'stuart', '--json']), 1, /"total":/);
  is(x.run('fsd-audit', [x.put('v.jsonl', ''), '--role', 'mel']), 0);
  for (const a of [[], [t], [t, '--role', 'mel', '--card', 'x'], ['/none', '--role', 'mel']]) {
    is(x.run('fsd-audit', a), 2);
  }
  is(x.run('fsd-say', ['mel', 'hi', '--urgent', '--ref', '#5']), 0, /to mel \(urgent\)/);
  for (const a of [[], ['mel'], ['mel', 'a', 'b'], ['mel', 'a', '--ref']]) {
    is(x.run('fsd-say', a), 2);
  }
  for (const a of [
    ['eve', 'hi'],
    ['kevin', 'eu'],
    ['mel', ''],
    ['mel', 'x', '--ref', '5'],
  ]) {
    is(x.run('fsd-say', a), 1, /not saved/);
  }
  is(x.run('fsd-say', ['mel', 'a'], { FSD_AGENT: '' }), 1, /is not an agent/);
  is(x.run('fsd-ask', ['technical', 'como?', '--ref', '#5']), 0, /to mel/);
  is(x.run('fsd-ask', ['technical', 'como?'], { FSD_AGENT: 'mel' }), 0, /to kevin/);
  is(x.run('fsd-ask', ['flow', 'x'], { FSD_AGENT: 'bob' }), 0, /to kevin/);
  is(x.run('fsd-ask', ['flow', 'x']), 1, /needs --ref/);
  is(x.run('fsd-ask', ['author', 'x', '--ref', '#1']), 0, /comment on #1/);
  assert.match(x.gh().issues[1].comments.at(-1).body, /Deadlock: author decision needed/);
  is(x.run('fsd-ask', ['outra', 'x']), 1, /error: question type/);
  for (const a of [[], ['flow'], ['flow', 'x', '--ref', 'y'], ['flow', 'a', 'b']]) {
    is(x.run('fsd-ask', a), 2);
  }
  is(x.run('fsd-await', ['mel', 'x', '--ref', '#5', '--min', '9']), 0, /kevin waits for mel on #5/);
  is(x.run('fsd-await', ['end']), 0, /ended/);
  is(x.run('fsd-await', ['end']), 0, /no active wait/);
  is(x.run('fsd-await', ['kevin', 'x', '--ref', '#5']), 1);
  is(x.run('fsd-await', ['mel', 'x']), 2);
  is(x.run('fsd-deliver', ['template', 'qa']), 0, /"kind"/);
  is(x.run('fsd-deliver', ['template', 'x']), 2);
  is(x.run('fsd-deliver', []), 2);
  is(x.run('fsd-deliver', [x.put('e.json', ex('qa')), '--acceptance', '2']), 0, /valid qa delivery #12/);
  is(x.run('fsd-deliver', [x.put('e.json', ex('qa')), '--acceptance', 'x']), 2);
  is(
    x.run('fsd-deliver', [x.put('e.json', ex('qa')), '--acceptance', '3']),
    1,
    /missing acceptance item 3[\s\S]*run again: fsd-deliver .* --acceptance 3/,
  );
  is(x.run('fsd-deliver', [x.put('e.json', '{')]), 1, /is not valid JSON/);
  is(x.run('fsd-deliver', [x.put('e.json', {})]), 1, /no kind/);
});
test('the red CI after two approvals wakes the author from the review itself', () => {
  const x = world({
    agent: 'mel',
    runner: '',
    prs: { 20: PR(20, 'stuart', { statusCheckRollup: RED, reviews: [RV('bob')] }) },
  });
  x.run('fsd-review', ['start', '20']);
  is(
    x.run('fsd-review', ['post', '20', 'approve', x.put('t', 'ok')]),
    0,
    /2 approvals, CI red: the card stays where it is \| notified: stuart/,
  );
  assert.equal(x.outbox('mel')[0].quiet, undefined);
});
