// The skills' scripts and the setup helpers, per process.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync, spawn } from 'node:child_process';
import { writeFileSync, mkdirSync, utimesSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { TEAM, SETUP, tmp, json } from '../setup/cmd-world.mjs';
const node = (f, a = [], input, env = {}) =>
    spawnSync(process.execPath, [f, ...a], { encoding: 'utf8', input, env: { ...process.env, ...env } }),
  is = (r, c, re) => {
    assert.equal(r.status, c, r.stdout + r.stderr);
    if (re) {
      assert.match(r.stdout + r.stderr, re);
    }
    return r;
  };
test('handoff-sections: each size, stdin and file, wrong use', () => {
  const f = join(TEAM, 'agents/mel/claude/skills/writing-handoffs/scripts/handoff-sections.mjs'),
    all = ['What to do', 'Files', 'Verification'].map((h) => `**${h}:** x`).join('\n');
  is(node(f, ['M', '-'], all), 0, /^ok/);
  is(node(f, ['L', '-'], all), 1, /missing: Contracts, Risks, Out of scope/);
  is(node(f, ['S', '-'], ''), 1, /has no handoff/);
  for (const a of [[], ['X', '-'], ['M']]) {
    is(node(f, a), 2);
  }
});
test('qa-verdict: pass, fail, a delivery that says otherwise', async () => {
  const f = join(TEAM, 'agents/bob/claude/skills/running-qa-workflow/scripts/qa-verdict.mjs'),
    d = join(tmp(), 'q.json'),
    w = (o) => {
      writeFileSync(d, JSON.stringify(o));
      return [d];
    },
    it = (...r) => r.map((result, i) => ({ item: i + 1, result }));
  is(node(f, w({ acceptance: it('pass', 'pass'), verdict: 'pass' })), 0, /^pass/);
  is(node(f, w({ acceptance: it('pass', 'fail') })), 0, /^fail/);
  is(node(f, w({ acceptance: it('fail'), verdict: 'pass' })), 1, /^fail/);
  is(node(f, w({ acceptance: [{ item: 5, result: 'pass' }] })), 1, /items without a result: 1/);
  is(node(f, w({})), 0, /^pass/);
});
test('check-claude-account: right, wrong, missing and not asked', () => {
  const f = join(SETUP, 'check-claude-account'),
    d = join(tmp(), 'c.json'),
    w = (o) => {
      writeFileSync(d, JSON.stringify(o));
      return [d];
    },
    env = (e) => ({ FSD_CLAUDE_ACCOUNT: e });
  is(
    node(f, w({ oauthAccount: { emailAddress: 'A@x', organizationName: 'Org' } }), '', env('a@X')),
    0,
    /right account: A@x \(Org\)/,
  );
  is(node(f, w({ oauthAccount: { emailAddress: 'a@x' } }), '', env('b@x')), 1, /wrong account/);
  is(node(f, w({ oauthAccount: { emailAddress: 'a@x' } }), '', env('')), 0, /Set FSD_CLAUDE_ACCOUNT/);
  is(node(f, w({})), 2, /no Claude account/);
  is(node(f, [], '', { HOME: tmp() }), 2);
});
test('fake-gh: calls at the same time neither see an empty state nor lose a write; a dead lock expires', async () => {
  // S1 and S21 failed in CI: fsd-cleanup in the background and the round called fake-gh together, and one read gh.json in the middle
  // of the other's write (empty state, issue list without #5) or wrote over it (the PR vanished).
  const d = tmp(),
    F = join(d, 'gh.json'),
    env = { ...process.env, FAKE_GH_STATE: F, FAKE_GH_DOWN: '' };
  writeFileSync(
    F,
    JSON.stringify({ issues: { 5: { number: 5, title: 't', state: 'OPEN', labels: [], comments: [] } } }),
  );
  const call = (a) =>
    new Promise((ok) => {
      const c = spawn(join(SETUP, 'fake-gh'), a, { env });
      let out = '';
      c.stdout.on('data', (b) => (out += b));
      c.on('close', (code) => ok({ code, out }));
    });
  const runs = await Promise.all(
    Array.from({ length: 40 }, (_, i) =>
      call(i % 2 ? ['pr', 'list', '--json', 'number'] : ['issue', 'list', '--json', 'number,labels']),
    ),
  );
  assert.ok(runs.every((r) => r.code === 0));
  assert.ok(runs.filter((_, i) => i % 2 === 0).every((r) => JSON.parse(r.out).some((x) => x.number === 5)));
  assert.equal(json(F).calls.length, 40);
  assert.ok(json(F).issues[5]);
  mkdirSync(`${F}.lock`);
  utimesSync(`${F}.lock`, new Date(Date.now() - 60000), new Date(Date.now() - 60000));
  assert.equal((await call(['issue', 'list', '--json', 'number'])).code, 0);
  assert.equal(existsSync(`${F}.lock`), false);
});
test('stub-claude and fake-gh refuse what they do not emulate, and the stub plays its part', () => {
  const d = tmp(),
    stub = (a, env = {}, input = '') => node(join(SETUP, 'stub-claude'), a, input, { STUB_CLAUDE_DIR: d, ...env });
  is(stub(['--help']), 0, /--bg/);
  is(stub(['agents', '--help']), 0, /--json/);
  is(stub(['stop', '--help']), 0, /Usage: claude stop/);
  is(stub(['auth', 'status']), 0, /"loggedIn":true/);
  is(stub(['auth', 'status'], { STUB_NOT_LOGGED_IN: '1' }), 1);
  is(stub(['--bg', 'x'], { STUB_NOT_LOGGED_IN: '1' }), 1, /Not logged in/);
  is(stub(['nothing']), 2, /not emulated/);
  is(stub(['stop', 'x']), 1, /no session x/);
  is(stub(['--bg', '--resume', 'none', 'x']), 1, /No conversation found/);
  is(stub(['--bg', '--session-id', 'z', '--name', 'mel', 'hi']), 0, /backgrounded · [0-9a-f]{8} · mel/);
  const s = json(join(d, 'state.json')).sessions[0];
  is(stub(['--bg', '--resume', s.sessionId, '--name', 'mel', 'more']), 0, /already running/);
  is(stub(['stop', s.id]), 0);
  is(stub(['--bg', '--resume', s.sessionId, 'wake up']), 0, /woke session/);
  is(stub(['agents', '--json', '--all']), 0, /"completed"|"idle"/);
  is(stub(['reboot']), 0);
  is(stub(['agents', '--json']), 0, /^\[\]/);
  writeFileSync(join(d, 'env.json'), JSON.stringify({ STUB_NOT_LOGGED_IN: '1', FSD_X: '1' }));
  is(stub(['auth', 'status']), 1);
  const st = json(join(d, 'state.json'));
  st.sessions[0].dead = true;
  st.sessions[0].alive = true;
  writeFileSync(join(d, 'state.json'), JSON.stringify(st));
  writeFileSync(join(d, 'env.json'), '{');
  is(stub(['stop', s.id]), 1, /couldn't confirm/);
  is(stub(['agents', '--json']), 0, /blocked/);
  const p = tmp(),
    play = join(p, 'play.json');
  writeFileSync(
    play,
    JSON.stringify([
      { bash: 'echo hi' },
      { write: { path: join(p, 'a'), content: { x: 1 } } },
      { write: { path: join(p, 'b'), content: 't' } },
      { tool: 'Read' },
    ]),
  );
  is(
    node(join(SETUP, 'stub-claude'), ['--bg', 'x'], 'prompt from stdin', {
      STUB_CLAUDE_DIR: p,
      STUB_PLAY: play,
      STUB_HOME_TRANSCRIPT: '1',
      HOME: p,
      STUB_RUN_HOOKS: '1',
      FSD_TEAM: TEAM,
      FSD_RUNNER: 'session',
      FSD_AGENT: 'mel',
      FSD_STATE: p,
    }),
    0,
  );
  assert.equal(json(join(p, 'state.json')).sessions[0].prompts[0], 'prompt from stdin');
  is(node(join(SETUP, 'stub-claude'), ['--bg', 'x'], '', { STUB_CLAUDE_DIR: p, STUB_PLAY: '/nothing' }), 0);
  const g = join(p, 'gh.json'),
    gh = (a, input = '', env = {}) =>
      node(join(SETUP, 'fake-gh'), a, input, { FAKE_GH_STATE: g, FSD_AGENT: 'mel', ...env });
  writeFileSync(
    g,
    JSON.stringify({
      issues: { 1: { number: 1, title: 'One', body: '', state: 'OPEN', labels: [], comments: [] } },
      prs: { 2: { number: 2, state: 'OPEN', headRefOid: 'h', reviews: [], body: 'Closes #1' } },
    }),
  );
  is(node(join(SETUP, 'fake-gh'), [], '', { FAKE_GH_STATE: '' }), 2, /not set/);
  is(gh(['nothing']), 2, /not emulated/);
  is(gh(['issue', 'view', '9']), 1, /Could not resolve/);
  is(gh(['pr', 'view', '9']), 1);
  is(gh(['issue', 'list', '--state', 'all', '--search', 'one in:title', '--json', 'number']), 0, /\[\{"number":1\}\]/);
  is(gh(['issue', 'close', '1']), 0);
  is(gh(['issue', 'view', '1']), 0, /CLOSED/);
  is(gh(['pr', 'comment', '2', '--body', 'x']), 0, /issuecomment-1/);
  is(gh(['api', '-X', 'POST', 'repos/o/r/pulls/2/reviews', '-f', 'event=NONE']), 2, /invalid event/);
  is(gh(['api', '-X', 'POST', 'repos/o/r/pulls/2/reviews', '-f', 'event=COMMENT', '-f', 'commit_id=z']), 1, /422/);
  is(gh(['api', '-X', 'POST', 'repos/o/r/pulls/2/reviews', '-f', 'event=COMMENT']), 0, /COMMENTED/);
  is(gh(['api', 'repos/o/r/pulls/2/comments']), 0, /\[\]/);
  is(gh(['api', 'repos/o/r/issues/1']), 0, /updated_at/);
  is(gh(['pr', 'merge', '2', '--match-head-commit', 'z']), 1, /modified/);
  is(gh(['pr', 'merge', '2']), 0);
  is(gh(['pr', 'merge', '2']), 1, /already merged/);
  is(gh(['pr', 'list', '--state', 'all', '--head', 'x']), 0, /\[\]/);
  is(gh(['pr', 'diff', '2']), 0);
  writeFileSync(join(p, 'down'), '');
  is(gh(['pr', 'list'], '', { FAKE_GH_DOWN: join(p, 'down') }), 1, /error connecting/);
  is(gh(['pr', 'create', '--head', 'b', '--title', 't', '--body-file', g]), 0, /pull\/100/);
  writeFileSync(g, '{');
  is(gh(['issue', 'list']), 0, /\[\]/);
});
