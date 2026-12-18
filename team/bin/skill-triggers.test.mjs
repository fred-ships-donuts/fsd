// skill-triggers: which of the role's skills the model opens for each case. The claude here is fake: no test spends tokens.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, existsSync, readFileSync, chmodSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const F = join(dirname(fileURLToPath(import.meta.url)), '..', 'setup', 'skill-triggers');
const T = await import(F);

// The fake claude: opens the skill whose word appears in the prompt (FAKE_MAP) and stays idle, like the session that goes on after the skill;
// without a word, answers text and ends. In --propose (json output), returns a description. FAKE_FAIL exits with an error and FAKE_LIMIT
// ends in an error result, like an exhausted quota.
function fake() {
  const d = mkdtempSync(join(tmpdir(), 'st-fake-'));
  const f = join(d, 'claude');
  writeFileSync(
    f,
    `#!/usr/bin/env node
const fs = require('node:fs');
fs.appendFileSync(${JSON.stringify(join(d, 'calls'))}, JSON.stringify(process.argv.slice(2)) + '\\n');
if (process.env.FAKE_FAIL) { process.stderr.write('login expired'); process.exit(1); }
if (process.env.FAKE_LIMIT) {
  console.log(JSON.stringify({ type: 'result', subtype: 'success', is_error: true, result: "You've hit your limit" }));
  process.exit(1);
}
const p = fs.readFileSync(0, 'utf8');
const out = (o) => process.stdout.write(JSON.stringify(o) + '\\n');
if (process.argv.includes('json')) {
  out({ type: 'result', result: 'Here: {"skill": "coding-cli", "description": "New. Use when x."}' });
  process.exit(0);
}
out({ type: 'system', subtype: 'init' });
const map = JSON.parse(process.env.FAKE_MAP || '{}');
const hit = Object.keys(map).find((k) => p.includes(k));
if (hit) {
  out({ type: 'assistant', message: { content: [{ type: 'text', text: 'opening it' }, { type: 'tool_use', name: 'Skill', input: { skill: 'fsd-stuart:' + map[hit] } }] } });
  setInterval(() => {}, 1000);
} else {
  out({ type: 'assistant', message: { content: [{ type: 'text', text: 'nothing to do' }] } });
  out({ type: 'result', subtype: 'success' });
}
`,
  );
  chmodSync(f, 0o755);
  return { bin: f, calls: join(d, 'calls'), dir: d };
}
const run = (args, env = {}) =>
  spawnSync(process.execPath, [F, ...args], { encoding: 'utf8', env: { ...process.env, ...env }, timeout: 30000 });
const ISSUE = { number: 7, title: 'x', body: '## Acceptance\n- one\n' };

test('the cases name real skills of the role, with unique ids and a card or a prompt', () => {
  const sk = T.roleSkills('stuart');
  assert.ok(sk.includes('coding-cli') && sk.includes('running-dev-workflow'));
  assert.deepEqual(T.checkCases({ cases: [] }, sk), ['no cases']);
  const errs = T.checkCases(
    {
      cases: [
        { id: 'a', prompt: 'p', expect: ['coding-cli'] },
        { id: 'a', prompt: 'p', expect: 'coding-cli' },
        { id: 'b', expect: ['no-such'], loaded: ['other'] },
      ],
    },
    sk,
  );
  assert.deepEqual(errs, [
    'a: id missing or repeated',
    'a: expect must be a list',
    'b: needs a prompt or a task and an issue',
    'b: unknown skill no-such',
    'b: unknown skill other',
  ]);
  assert.throws(() => T.roleSkills('nobody'), /role without skills: nobody/);
});

test('the cases of every role in the repository are valid and cover every skill of the role', () => {
  for (const role of ['kevin', 'mel', 'stuart', 'bob']) {
    const doc = JSON.parse(readFileSync(join(T.TEAM, 'evals', `skill-triggers.${role}.json`), 'utf8'));
    const sk = T.roleSkills(role);
    assert.equal(doc.role, role);
    assert.deepEqual(T.checkCases(doc, sk), [], role);
    assert.deepEqual(
      sk.filter((s) => !doc.cases.some((c) => c.expect.includes(s))),
      [],
      role,
    );
    assert.ok(
      doc.cases.some((c) => c.expect.length === 0),
      `${role}: a case where no skill should open`,
    );
  }
});

test('the prompt is the real task card, then the text of the skills already open, then the situation', () => {
  const p = T.promptOf(
    {
      task: { kind: 'fix', n: 7 },
      issue: ISSUE,
      notes: ['mel: point 1'],
      loaded: ['running-dev-workflow'],
      situation: 'the test broke',
    },
    (s) => `body of ${s}\n`,
  );
  assert.match(p, /^\[fsd-cartão\] fix · #7 x/);
  assert.match(p, /Requests to address:\n- mel: point 1/);
  assert.match(
    p,
    /\n\n\[fsd-context\] Skills already open in this conversation: running-dev-workflow\. Their text follows; no need to open them again\. The earlier steps of the task \(the card start and the reads\) were already done in this conversation: continue from the situation below\.\n<skill name="running-dev-workflow">\nbody of running-dev-workflow\n<\/skill>\n\n\[fsd-situation\] the test broke$/,
  );
  assert.equal(T.promptOf({ prompt: 'just this' }), 'just this');
});

test('the first action is the answer: the skill without the plugin prefix, or the tool used without a skill', () => {
  const tool = (skill) =>
    JSON.stringify({
      type: 'assistant',
      message: { content: [{ type: 'tool_use', name: 'Skill', input: { skill } }] },
    });
  assert.equal(T.skillOf(['junk', tool('fsd-stuart:coding-cli'), tool('fsd-stuart:designing-clis')]), 'coding-cli');
  assert.equal(T.skillOf([tool('writing-unit-tests')]), 'writing-unit-tests');
  assert.equal(T.skillOf([JSON.stringify({ type: 'result' })]), null);
  assert.deepEqual(T.skillOf([JSON.stringify({ type: 'result', is_error: true, result: "You've hit your limit" })]), {
    error: "the call ended in an error: You've hit your limit",
  });
  assert.equal(T.skillOf([JSON.stringify({ type: 'system' })]), undefined);
  const bash = JSON.stringify({
    type: 'assistant',
    message: { content: [{ type: 'tool_use', name: 'Bash', input: {} }] },
  });
  assert.equal(T.skillOf([bash, tool('fsd-stuart:coding-cli')]), 'tool:Bash');
  // the command of the first Bash action comes along, to know what the role did without a skill
  const run = (command) =>
    JSON.stringify({
      type: 'assistant',
      message: { content: [{ type: 'tool_use', name: 'Bash', input: { command } }] },
    });
  assert.equal(T.commandOf(['junk', run('fsd-qa clean'), run('fsd-qa run x "fsd"')]), 'fsd-qa clean');
  assert.equal(T.commandOf([tool('fsd-bob:reporting-bugs')]), undefined);
  assert.equal(T.commandOf([JSON.stringify({ type: 'result' })]), undefined);
  // no action: the role's text, to know why it stopped
  const say = (text) => JSON.stringify({ type: 'assistant', message: { content: [{ type: 'text', text }] } });
  assert.equal(
    T.saidOf([say('Report published.'), 'junk', say(' Nothing to do. ')]),
    'Report published.\nNothing to do.',
  );
  assert.equal(T.saidOf([run('fsd-qa clean')]), '');
});

test('a read-only first action is a read, not an action: Read, Grep and Bash made only of read commands (E40)', () => {
  for (const c of [
    'fsd-issue show 195 2>&1 | head -60',
    'fsd-review diff 72 src/cli/core',
    'fsd-pr 60',
    'fsd-pr --todo',
    'gh issue view 59 --comments',
    'fsd-issue show 6; fsd-deliver template architecture | head -40',
    'git log --oneline -5 && git diff develop -- src',
  ]) {
    assert.equal(T.isRead('Bash', { command: c }), true, c);
  }
  for (const c of [
    'fsd-deliver template architecture > /tmp/a.json',
    'fsd-say kevin "ok"',
    'fsd-review start 72',
    'fsd-pr open "x" -C wt',
    'fsd-issue show 6 && fsd-arch start 6',
    'cat $(echo x)',
    '',
  ]) {
    assert.equal(T.isRead('Bash', { command: c }), false, c);
  }
  assert.equal(T.isRead('Read', { file_path: 'x' }), true);
  assert.equal(T.isRead('Edit', {}), false);
  const use = (name, input) =>
    JSON.stringify({ type: 'assistant', message: { content: [{ type: 'tool_use', name, input }] } });
  assert.equal(T.skillOf([use('Bash', { command: 'fsd-issue show 59' })]), 'read:Bash');
  assert.equal(T.skillOf([use('Bash', { command: 'fsd-review start 59' })]), 'tool:Bash');
  const s = T.score([
    { expect: ['recording-decisions'], got: 'read:Bash' },
    { expect: ['recording-decisions'], got: 'recording-decisions' },
    { expect: ['recording-decisions'], got: 'tool:Bash' },
  ]);
  assert.deepEqual([s.total, s.ok, s.reads], [2, 1, 1]);
  assert.deepEqual(s.perSkill, { 'recording-decisions': { expected: 2, hit: 1 } });
  assert.deepEqual(s.misses, { 'recording-decisions → tool:Bash': 1 });
});

test('the score counts any accepted skill as right, none as right only when none was expected, and groups the misses', () => {
  const s = T.score([
    { expect: ['coding-cli', 'designing-clis'], got: 'designing-clis' },
    { expect: ['coding-cli'], got: 'coding-team-tools' },
    { expect: ['coding-cli'], got: 'coding-team-tools' },
    { expect: [], got: null },
    { expect: [], got: 'coding-cli' },
    { expect: [], got: 'tool:Bash' },
    { expect: ['coding-cli'], got: 'tool:Read' },
    { expect: ['writing-unit-tests'], got: null, error: 'timed out' },
  ]);
  assert.equal(s.total, 8);
  assert.equal(s.ok, 3);
  assert.deepEqual(s.perSkill, {
    'coding-cli': { expected: 4, hit: 0 },
    'designing-clis': { expected: 1, hit: 1 },
    'writing-unit-tests': { expected: 1, hit: 0 },
  });
  assert.deepEqual(s.misses, {
    'coding-cli → coding-team-tools': 2,
    '(none) → coding-cli': 1,
    'coding-cli → tool:Read': 1,
    'writing-unit-tests → error': 1,
  });
});

test('the session is staged like the container: role plugin, CLAUDE.md plus team.md, empty cwd, the default tools', () => {
  const st = T.stage('stuart');
  const pl = JSON.parse(readFileSync(join(st.plugin, '.claude-plugin', 'plugin.json'), 'utf8'));
  assert.equal(pl.name, 'fsd-stuart');
  assert.ok(existsSync(join(st.plugin, 'skills', 'writing-unit-tests', 'SKILL.md')), 'the skill links are followed');
  const sys = readFileSync(st.system, 'utf8');
  assert.match(sys, /^# You are Stuart/);
  assert.match(sys, /## Rules/);
  const a = T.claudeArgs(st, { model: 'm1', effort: 'low' });
  for (const x of [
    '--setting-sources',
    'local',
    '--strict-mcp-config',
    '--no-session-persistence',
    st.plugin,
    st.system,
  ]) {
    assert.ok(a.includes(x), x);
  }
  assert.equal(a[a.indexOf('--tools') + 1], 'default');
  assert.deepEqual(a.slice(-4), ['--model', 'm1', '--effort', 'low']);
  assert.equal(T.claudeArgs(st).includes('--model'), false);
  assert.equal(
    T.descriptionOf(join(st.plugin, 'skills', 'coding-cli', 'SKILL.md')).startsWith('Explains how the fsd CLI'),
    true,
  );
});

test('the model and effort are the role ones from agents.json unless --model or --effort say otherwise', () => {
  const ag = JSON.parse(readFileSync(join(T.TEAM, 'agents.json'), 'utf8')).agents.stuart.claude;
  assert.deepEqual(T.roleModel('stuart'), { model: ag.model, effort: ag.effort });
  assert.deepEqual(T.roleModel('nobody'), { model: '', effort: '' });
  const d = run(['stuart', '--dry', '--only', 'nada-aviso']);
  assert.ok(d.stdout.includes(`--model ${ag.model} --effort ${ag.effort}`), d.stdout);
  const o = run(['stuart', '--dry', '--only', 'nada-aviso', '--model', 'x', '--effort', 'high']);
  assert.ok(o.stdout.includes('--model x --effort high'), o.stdout);
});

test('--dry shows the prompts and never calls the model', () => {
  const f = fake();
  const r = run(['stuart', '--dry', '--only', 'nada-aviso,rdw-card-cli', '--repeat', '2'], {
    FSD_TRIGGERS_CLAUDE: f.bin,
  });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /== rdw-card-cli · expects: running-dev-workflow\n\[fsd-cartão\] code-delivery · #61/);
  assert.match(r.stdout, /== nada-aviso · expects: none/);
  const m = run(['stuart', '--dry', '--only', 'ut-parse']);
  assert.match(m.stdout, /<skill name="running-dev-workflow">\n---\nname: running-dev-workflow\n/);
  assert.match(r.stdout, /4 call\(s\) when run without --dry\./);
  assert.equal(existsSync(f.calls), false);
});

test('a run reports hits and misses, stops at the first skill, and --propose asks only for the skills that missed', () => {
  const f = fake();
  const cases = join(f.dir, 'c.json');
  writeFileSync(
    cases,
    JSON.stringify({
      cases: [
        { id: 'hit', prompt: 'WORD-CLI', expect: ['coding-cli'] },
        { id: 'swap', prompt: 'WORD-TEAM', expect: ['coding-cli'] },
        { id: 'none', prompt: 'hi', expect: [] },
      ],
    }),
  );
  const env = {
    FSD_TRIGGERS_CLAUDE: f.bin,
    FAKE_MAP: JSON.stringify({ 'WORD-CLI': 'coding-cli', 'WORD-TEAM': 'coding-team-tools' }),
  };
  const r = run(['stuart', '--cases', cases, '--json', '--propose', '--jobs', '2'], env);
  assert.equal(r.status, 0, r.stderr);
  const o = JSON.parse(r.stdout);
  assert.equal(o.ok, 2);
  assert.deepEqual(
    o.results.map((x) => [x.id, x.got, x.ok]),
    [
      ['hit', 'coding-cli', true],
      ['swap', 'coding-team-tools', false],
      ['none', null, true],
    ],
  );
  assert.deepEqual(o.misses, { 'coding-cli → coding-team-tools': 1 });
  assert.deepEqual(o.proposals, [
    { skill: 'coding-cli', description: 'New. Use when x.' },
    { skill: 'coding-cli', description: 'New. Use when x.' },
  ]);
  const calls = readFileSync(f.calls, 'utf8').trim().split('\n').map(JSON.parse);
  assert.equal(calls.length, 5, '3 cases and 2 proposals (coding-cli and coding-team-tools missed)');
  assert.ok(
    calls.every((c) => c.includes('--model') && c.includes('--effort')),
    'cases and proposals with the role model',
  );
  const text = run(['stuart', '--cases', cases], env);
  assert.match(text.stdout, /MISS swap: expected coding-cli, opened coding-team-tools/);
  assert.match(
    text.stdout,
    /stuart \(claude-[a-z0-9-]+, effort [a-z]+\): 2\/3 right\.\n {2}coding-cli: 1\/2\nMisses \(expected → opened\):\n {2}coding-cli → coding-team-tools: 1/,
  );
});

test('a failed call exits 1 with the reason; bad cases and a missing role exit 2', () => {
  const f = fake();
  const r = run(['stuart', '--only', 'nada-aviso'], { FSD_TRIGGERS_CLAUDE: f.bin, FAKE_FAIL: '1' });
  assert.equal(r.status, 1);
  assert.match(r.stdout, /MISS nada-aviso: expected none, opened \(error: claude exited with 1: login expired\)/);
  // E38: with the quota exhausted the call ends in an error result, with no action; counting that as "none" zeroed a whole round.
  const l = run(['stuart', '--only', 'nada-aviso'], { FSD_TRIGGERS_CLAUDE: f.bin, FAKE_LIMIT: '1' });
  assert.equal(l.status, 1);
  assert.match(
    l.stdout,
    /MISS nada-aviso: expected none, opened \(error: the call ended in an error: You've hit your limit\)/,
  );
  const bad = join(f.dir, 'bad.json');
  writeFileSync(bad, JSON.stringify({ cases: [{ id: 'x', prompt: 'p', expect: ['no-such'] }] }));
  const b = run(['stuart', '--cases', bad]);
  assert.equal(b.status, 2);
  assert.match(b.stdout, /invalid:\n- x: unknown skill no-such/);
  assert.equal(run([]).status, 2);
  assert.match(run(['--dry']).stdout, /^usage: skill-triggers <role>/);
  const n = run(['nobody']);
  assert.equal(n.status, 2);
  assert.match(n.stderr, /skill-triggers: role without skills: nobody/);
});
