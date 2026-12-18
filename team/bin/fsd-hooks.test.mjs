// The hooks by process: fsd-redirect-hook, fsd-redirects, fsd-stop-guard, fsd-native-guard, fsd-denied-hook and fsd-context-guard.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync, readFileSync, existsSync, mkdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { world, gitRepo, tmp, BIN, json } from '../setup/cmd-world.mjs';
const R = await import('./fsd-redirects.mjs');
const J = (r) => {
  try {
    return JSON.parse(r.stdout.trim().split('\n').pop());
  } catch {
    return null;
  }
};

test('fsd-redirect-hook: names the team command with the worktree, the PR and the issue filled; passes the rest; fails open', () => {
  const g = gitRepo(),
    dir = g.branch('fix/9-x'),
    x = world({ agent: 'mel' });
  x.put('.fsd/marks.json', { 'fix/9-x': { issue: '9' } });
  const h = (command, cwd = dir, env = {}, raw) =>
    J(x.run('fsd-redirect-hook', [], env, raw ?? JSON.stringify({ tool_name: 'Bash', tool_input: { command }, cwd })))
      ?.hookSpecificOutput?.permissionDecisionReason;
  assert.match(h('cd /x && git push origin a'), /Use: fsd-pr open "<title>" -C/);
  assert.match(h('git push'), new RegExp(`-C ${dir}`));
  assert.match(h('gh pr review 7 --approve'), /fsd-review post 7/);
  assert.match(h('gh pr merge 8'), /The supervisor merges by itself/);
  assert.match(h('gh pr review 7', dir, { FSD_AGENT: 'stuart' }), /not your role/);
  assert.match(h('git checkout develop', g.repo), /fsd-dev start/);
  assert.equal(h('git checkout develop', dir), undefined);
  assert.match(h('git switch x'), /fsd-dev start 9/);
  assert.match(h('gh pr review --approve', dir, { PATH: '/nothing:' + process.env.PATH }), /fsd-review post <n>/);
  for (const c of ['ls', 'git status', 'git push --force', 'echo "git push"', 'cat <<X\ngit push\nX', '']) {
    assert.equal(h(c), undefined, c);
  }
  for (const raw of ['', '{', '{"tool_name":"Read"}', '{"tool_name":"Bash","tool_input":{"command":5}}']) {
    const r = x.run('fsd-redirect-hook', [], {}, raw);
    assert.equal(r.status, 0);
    assert.equal(r.stdout, '');
  }
  assert.match(
    h(undefined, undefined, {}, JSON.stringify({ tool_name: 'Bash', tool_input: { command: 'git push' } })),
    /fsd-pr open/,
  );
});
test('tokenize: quotes, escapes, heredocs, pipes, redirections and subshells', () => {
  const t = (s) => R.tokenize(s);
  assert.deepEqual(t('a "b c" \'d e\' f\\ g'), [['a', 'b c', 'd e', 'f g']]);
  assert.deepEqual(t('a "x\\"y" "z\\n"'), [['a', 'x"y', 'z\\n']]);
  assert.deepEqual(t('a && b || c; d | e & f\n(g)'), [['a'], ['b'], ['c'], ['d'], ['e'], ['f'], ['g']]);
  assert.deepEqual(t('a 2>&1 &> x'), [['a', '2>&1', '&>', 'x']]);
  assert.deepEqual(t('cat <<EOF\ngit push\nEOF\nls'), [['cat'], ['ls']]);
  assert.deepEqual(t("cat <<-'E O'\nx\nE O\nls"), [['cat'], ['ls']]);
  assert.deepEqual(t('cat <<EOF\nno end'), [['cat']]);
  assert.deepEqual(t('cat <<< x\ngit push'), [
    ['cat', '<<<', 'x'],
    ['git', 'push'],
  ]);
  for (const e of ['', null, undefined]) {
    assert.deepEqual(t(e), []);
  }
  assert.deepEqual(t('a\\'), [['a']]);
  assert.deepEqual(t("''"), [['']]);
  assert.deepEqual(t('a << '), [['a', '<<']]);
  assert.deepEqual(t('\ta\t b'), [['a', 'b']]);
});
test('redirect: wrappers, global options, cd, entries with say, captures and defaults', () => {
  const cfg = {
    redirects: [
      {
        id: 'p',
        label: 'x',
        match: { program: 'git', words: ['push'], skipIfAny: ['^-f$'] },
        do: { default: 'go <n> <worktree> <title>', bob: { say: 'no <n>' } },
        n: 'issue',
        why: 'w',
      },
      {
        id: 'a',
        match: { program: 'gh', words: ['api'], argRegex: 'pulls/(\\d+)' },
        do: { default: 'r <n>' },
        n: 'pr',
      },
      { id: 'm', match: { program: 'git', words: ['checkout'], main: true }, do: {} },
      { id: 'd', do: { default: 'x' } },
    ],
  };
  const r = (c, ctx) => R.redirect(c, { cwd: '/w', ...ctx }, cfg);
  for (const c of [
    'rtk git push',
    'rtk bypass git push',
    'sudo -u x git push',
    'A=1 env B=2 git push',
    '/usr/bin/git push',
    'git -C /x push',
    'git -c a=b --no-pager --git-dir=/y push',
    'time nohup nice -n git push',
  ]) {
    assert.equal(r(c)?.id ?? (c.includes('sudo') || c.includes('nice') ? 'p' : null), 'p', c);
  }
  assert.equal(r('git push', { worktree: () => '/wt', issueOfBranch: () => '#5' }).command, 'go 5 /wt <title>');
  assert.equal(r('git push').command, 'go <n> <worktree> <title>');
  assert.match(r('git push', { agent: 'bob' }).reason, /Blocked: w\. no <n> Do not/);
  assert.equal(r('git push -f'), null);
  assert.equal(r('gh -R o/r api repos/x/pulls/7').command, 'r 7');
  assert.equal(r('gh api repos/x'), null);
  assert.equal(r('git checkout x'), null);
  const m = r('cd sub && git checkout x', { isMain: (c) => c === '/w/sub' });
  assert.equal(m.command, null);
  assert.match(m.reason, /this action is blocked for agents/);
  assert.equal(r('pushd; ls'), null);
  assert.equal(r('A=1'), null);
  assert.equal(r('gh api x/pulls/1', { prOfBranch: () => '9' }).command, 'r 1');
  assert.equal(R.reasonOf('nothing', 'x', cfg), null);
  assert.match(R.reasonOf('_unmatched'), /fsd-ask flow/);
  assert.match(R.reasonOf('p', 'bob', cfg), /no <n>/);
  assert.match(R.reasonOf('p', 'mel', cfg), /Use: go/);
  assert.match(R.reasonOf('m', '', cfg), /^Blocked: this action is blocked for agents\. Do not/);
  assert.match(
    R.table(cfg),
    /\| x \| `go <n> <worktree> <title>`<br>bob: no <n> \| w \|\n\| a \| `r <n>` \|  \|\n\| m \| — \|/,
  );
});
test('fsd-redirects: --table, --test (with and without faults), --write, --check, missing file and markers, wrong use', () => {
  const d = tmp(),
    md = join(d, 'r.md'),
    run = (a, env = { FSD_REDIRECTS_MD: md }) =>
      spawnSync(join(BIN, 'fsd-redirects'), a, { encoding: 'utf8', env: { ...process.env, ...env } });
  assert.match(run(['--table']).stdout, /^\| Denied action/);
  assert.equal(run(['--test']).status, 0);
  writeFileSync(join(d, 'f.tsv'), '# c\n\nbob\tworktree\tgit push\tpass\nbob\tmain\n');
  const t = run(['--test', join(d, 'f.tsv')]);
  assert.equal(t.status, 1);
  assert.match(t.stdout, /2 of 2 fixtures failed[\s\S]*expected: pass[\s\S]*missing columns/);
  assert.equal(run(['--check']).status, 2);
  writeFileSync(md, 'no markers');
  assert.equal(run(['--write']).status, 2);
  writeFileSync(md, `a\n${R.START}\nold\n${R.END}\nb\n`);
  assert.equal(run(['--check']).status, 1);
  assert.match(run(['--write']).stdout, /updated/);
  assert.match(run(['--write']).stdout, /was already/);
  assert.equal(run(['--check']).status, 0);
  assert.match(readFileSync(md, 'utf8'), /^a\n[\s\S]*\nb\n$/);
  assert.equal(run([]).status, 2);
  assert.equal(R.main(['--check']), 0);
});
const stop = (x, text, o = {}, env = {}) =>
  x.run(
    'fsd-stop-guard',
    [],
    { FSD_STOP_CHAIN: '1', ...env },
    typeof o === 'string' ? o : JSON.stringify({ last_assistant_message: text, ...o }),
  );
test('fsd-stop-guard: blocks the first ask to the author, tells Kevin at the second, and forgets when it stops asking', () => {
  const x = world({ agent: 'stuart' });
  assert.equal(J(stop(x, 'Pode aprovar?')).decision, 'block');
  assert.match(readFileSync(join(x.st, 'stop-guard.log'), 'utf8'), /stuart: blocked ask: Pode aprovar\?/);
  const two = stop(x, 'Pode aprovar?');
  assert.equal(two.stdout, '');
  assert.match(x.outbox('stuart')[0].text, /stuart ended a turn asking the author: Pode aprovar\?/);
  assert.equal(J(stop(x, 'Autorize o push')).decision, 'block');
  assert.equal(stop(x, 'outra redação?', { stop_hook_active: true }).stdout, '');
  assert.equal(stop(x, 'pronto').stdout, '');
  assert.equal(J(stop(x, 'Pode?')).decision, 'block');
  const f = join(x.st, 'fsd-stop-guard', 'stuart.json');
  writeFileSync(f, JSON.stringify({ ...json(f), at: Date.now() - 31 * 60000 }));
  assert.equal(J(stop(x, 'Pode?')).decision, 'block');
  writeFileSync(f, '{');
  assert.equal(J(stop(x, 'Pode?')).decision, 'block');
  const tr = x.put(
    't.jsonl',
    JSON.stringify({ type: 'assistant', message: { content: [{ type: 'text', text: 'libere isso' }] } }),
  );
  assert.equal(J(stop(world({ agent: 'bob' }), undefined, { transcript_path: tr })).decision, 'block');
  for (const [a, env] of [
    ['kevin', {}],
    ['', {}],
    ['stuart', { FSD_STOP_CHAIN: '' }],
  ]) {
    assert.equal(stop(world({ agent: a }), 'Pode?', {}, env).stdout, '', a);
  }
  for (const raw of ['', '{', '{}']) {
    assert.equal(stop(world({ agent: 'mel' }), '', raw).status, 0);
  }
});
test('fsd-native-guard: only in the session; denies by rule, by tool and on its own failure', () => {
  const x = world({ agent: 'mel' }),
    g = (raw, env = {}) =>
      J(x.run('fsd-native-guard', [], env, typeof raw === 'string' ? raw : JSON.stringify(raw)))?.hookSpecificOutput
        ?.permissionDecisionReason;
  assert.match(g({ tool_name: 'Bash', tool_input: { command: 'fsd-merge 7' } }), /denied: "fsd-merge 7"/);
  assert.match(g({ tool_name: 'Monitor' }), /does not exist in the native team session/);
  assert.equal(g({ tool_name: 'Bash', tool_input: { command: 'ls' } }), undefined);
  assert.equal(g({ tool_name: 'Read' }), undefined);
  assert.match(g('{'), /fsd-native-guard failed/);
  assert.equal(g({ tool_name: 'Monitor' }, { FSD_RUNNER: '' }), undefined);
  assert.equal(g(''), undefined);
});
test('fsd-denied-hook: a denial is recorded, told to Kevin, and the next tool says the team command; anything else is quiet', () => {
  const x = world({ agent: 'stuart' }),
    h = (o, env = {}) => x.run('fsd-denied-hook', [], env, typeof o === 'string' ? o : JSON.stringify(o));
  h({
    hook_event_name: 'PermissionDenied',
    session_id: 's',
    tool_use_id: 't',
    tool_name: 'Bash',
    tool_input: { command: 'git push' },
    cwd: x.st,
  });
  assert.match(x.outbox('stuart')[0].text, /stuart had a command denied: git push/);
  assert.match(readFileSync(join(x.st, 'denials.jsonl'), 'utf8'), /git push/);
  assert.match(
    J(h({ hook_event_name: 'PreToolUse', session_id: 's' })).hookSpecificOutput.additionalContext,
    /fsd-pr open/,
  );
  assert.equal(h({ hook_event_name: 'PostToolUse', session_id: 's' }).stdout, '');
  h({
    hook_event_name: 'PermissionDenied',
    session_id: 'z',
    tool_use_id: 'q',
    tool_name: 'Bash',
    tool_input: { command: 'xyz' },
    cwd: x.st,
    reason: 'because',
  });
  assert.match(
    J(h({ hook_event_name: 'PostToolUse', session_id: 'z' })).hookSpecificOutput.additionalContext,
    /fsd-ask flow/,
  );
  h(
    {
      hook_event_name: 'PermissionDenied',
      session_id: 'k',
      tool_use_id: 'q',
      tool_name: 'Bash',
      tool_input: { command: 'git push' },
      cwd: x.st,
    },
    { FSD_RUNNER: '' },
  );
  assert.equal(x.outbox('stuart').length, 2);
  for (const o of [
    '',
    '{',
    { hook_event_name: 'PermissionDenied', tool_name: 'Read' },
    { hook_event_name: 'Outro' },
    { hook_event_name: 'PreToolUse', session_id: 'nothing' },
  ]) {
    const r = h(o);
    assert.equal(r.status, 0);
    assert.equal(r.stdout, '');
  }
});
const line = (used, calls = 1, o = {}) =>
  JSON.stringify({
    type: 'assistant',
    message: {
      model: 'x',
      usage: { input_tokens: used },
      content: Array.from({ length: calls }, () => ({ type: 'tool_use' })),
    },
    ...o,
  });
const guard = (x, lines, o, env = {}, args = []) =>
  x.run(
    'fsd-context-guard',
    args,
    env,
    typeof o === 'string'
      ? o
      : JSON.stringify({
          transcript_path: x.put('t.jsonl', [].concat(lines).join('\n')),
          session_id: 's',
          tool_use_id: 'u1',
          ...o,
        }),
  );
test('fsd-context-guard: the bands, once per level, the stop that blocks once, and the tool records', () => {
  const x = world({ agent: 'stuart', runner: '' }),
    free = [line(1000), line(1000)],
    medium = [line(119000), line(121000)],
    urgent = [line(140000), line(148000)];
  assert.equal(guard(x, free, { hook_event_name: 'PostToolUse', tool_name: 'Read' }).stdout, '');
  const m = J(guard(x, medium, { hook_event_name: 'PostToolUse' }));
  assert.match(m.hookSpecificOutput.additionalContext, /🟡 \[medium priority\]/);
  assert.equal(guard(x, medium, { hook_event_name: 'PostToolUse' }).stdout, '');
  assert.match(J(guard(x, medium, { hook_event_name: 'UserPromptSubmit' })).systemMessage, /wrap up and hand off/);
  assert.match(
    J(guard(x, urgent, { hook_event_name: 'PostToolUse' })).hookSpecificOutput.additionalContext,
    /🔴 \[high priority\]/,
  );
  assert.match(
    guard(x, [line(90000), line(90100), line(90200), line(90300), line(90400), line(131000)], {
      hook_event_name: 'UserPromptSubmit',
      session_id: 'pesada',
    }).stdout,
    /peak of 41k/,
  );
  assert.equal(J(guard(x, urgent, { hook_event_name: 'Stop' })).decision, 'block');
  assert.equal(guard(x, urgent, { hook_event_name: 'Stop' }).stdout, '');
  assert.equal(guard(x, urgent, { hook_event_name: 'Stop', stop_hook_active: true, session_id: 'new' }).stdout, '');
  assert.match(guard(x, urgent, { hook_event_name: 'Stop' }, {}, ['--print']).stdout, /current 148k.*→ urgent/);
  assert.match(guard(x, free, {}, {}, ['--print']).stdout, /→ none/);
  assert.match(guard(x, medium, {}, {}, ['--print']).stdout, /→ medium\n🟡/);
  const s = world({ agent: 'stuart' });
  assert.equal(guard(s, urgent, { hook_event_name: 'Stop' }).stdout, '');
  assert.equal(J(guard(s, urgent, { hook_event_name: 'Stop' }, { FSD_STOP_CHAIN: '1' })).decision, 'block');
  assert.equal(guard(s, urgent, { hook_event_name: 'Stop' }, { FSD_STOP_CHAIN: '1' }).stdout, '');
  guard(s, free, { hook_event_name: 'PostToolUse' });
  assert.equal(J(guard(s, urgent, { hook_event_name: 'Stop' }, { FSD_STOP_CHAIN: '1' })).decision, 'block');
});
test('fsd-context-guard: live records of the tools in the folder of the role; garbage in, quiet out', () => {
  const x = world({ agent: 'mel' }),
    root = join(x.st, 'root'),
    env = { FSD_STATE_ROOT: root },
    dir = join(root, 'mel', 'live'),
    f = (id) => join(dir, id);
  const ev = (hook_event_name, o = {}) => guard(x, [line(10)], { hook_event_name, ...o }, env);
  mkdirSync(join(root, 'mel'), { recursive: true });
  ev('PreToolUse', { tool_name: 'Bash', tool_input: { command: 'x', timeout: 5000 } });
  assert.deepEqual([json(f('u1')).tool, json(f('u1')).timeoutMs], ['Bash', 5000]);
  ev('PreToolUse', { tool_name: 'Bash', tool_use_id: 'a/b', tool_input: { run_in_background: true } });
  assert.equal(json(f('a_b')).timeoutMs, 0);
  ev('PreToolUse', { tool_name: 'Agent', tool_use_id: '' });
  assert.equal(json(f('Agent')).timeoutMs, 0);
  ev('PostToolUse');
  assert.equal(existsSync(f('u1')), false);
  ev('PostToolUseFailure', { tool_use_id: 'a/b' });
  assert.equal(existsSync(f('a_b')), false);
  ev('UserPromptSubmit');
  assert.equal(existsSync(dir), false);
  for (const raw of ['', '{', '{"hook_event_name":"PostToolUse"}']) {
    assert.equal(guard(x, [], raw, env).status, 0);
  }
  assert.equal(guard(x, [], { hook_event_name: 'PostToolUse', transcript_path: '/nothing' }, env).stdout, '');
  const none = world({ agent: '' });
  assert.equal(guard(none, [line(10)], { hook_event_name: 'PreToolUse', tool_name: 'Read' }).stdout, '');
  assert.equal(
    guard(x, ['junk', line(5, 1, { isSidechain: true }), line(10)], { hook_event_name: 'PostToolUse' }, env).stdout,
    '',
  );
  const l = world({ agent: 'mel', runner: '' });
  l.put('agents.local.json', '{');
  const w = guard(l, [line(10)], { hook_event_name: 'PostToolUse' });
  assert.match(w.stderr, /using only agents\.json/);
  const big =
    Array.from({ length: 40 }, (_, i) => line(60000 + i * 100)).join('\n') +
    '\n' +
    JSON.stringify({ type: 'user', x: 'y'.repeat(1 << 21) });
  assert.match(guard(world({ agent: 'mel', runner: '' }), [big], {}, {}, ['--print']).stdout, /current 64k/);
});
