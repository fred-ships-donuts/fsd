// team/setup/skill-evals, the records of the skill evals: results of each model apart, two cost records and no spend left
// out. No model runs here. Each name starts with the item of bakery/bench/skill-evals/flavor.md it proves.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const OPUS = 'claude-opus-5-6',
  SONNET = 'claude-sonnet-5-6';

// A donut `x`, a results folder and a logs folder, and the command run on them.
function world() {
  const w = mkdtempSync(join(tmpdir(), 'evals-'));
  const donut = join(w, 'bakery', 'bench', 'x');
  for (const dir of [donut, join(w, 'results'), join(w, 'logs', 's', 'subagents')]) {
    mkdirSync(dir, { recursive: true });
  }
  const env = {
    ...process.env,
    SKILL_EVALS_BAKERY: join(w, 'bakery'),
    SKILL_EVALS_RESULTS: join(w, 'results'),
    SKILL_EVALS_LOGS: join(w, 'logs'),
  };
  return {
    w,
    run: (...args) => spawnSync(join(REPO, 'team', 'setup', 'skill-evals'), args, { env, encoding: 'utf8' }),
    csv: (name) => (existsSync(join(donut, name)) ? readFileSync(join(donut, name), 'utf8').trim().split('\n') : []),
    result(id, model, runs, texts) {
      const dir = join(w, 'results', id);
      mkdirSync(dir);
      if (texts) {
        writeFileSync(join(dir, 'open.json'), JSON.stringify(texts));
      }
      const cases = [
        { name: 'craving-measured', dir: '/p/src/evals/fsd-craving/craving-measured', arms: { with: runs } },
      ];
      writeFileSync(join(dir, 'aggregate-result.json'), JSON.stringify({ suite: { modelOverride: model }, cases }));
      return join(dir, 'aggregate-result.json');
    },
  };
}
const oneRun = (score, costUsd, judgeCostUsd, error = null) => ({ score, costUsd, judgeCostUsd, error });

test('A5 the results of each model are kept apart', () => {
  const t = world();
  const opus = t.result('r1', OPUS, [oneRun(1, 0.5, 0.1), oneRun(0.5, 0.3, 0.1)]);
  const sonnet = t.result('r2', SONNET, [oneRun(0, 0.2, 0.05)]);
  for (const file of [opus, sonnet]) {
    assert.equal(t.run('add', file, '--phase', 'before', '--donut', 'x').status, 0);
  }
  assert.equal(t.csv('results-opus-5-6.csv').length, 2);
  assert.match(t.csv('results-opus-5-6.csv')[1], /^r1,fsd-craving,craving-measured,before,2,0\.75,1,/);
  assert.equal(t.csv('results-sonnet-5-6.csv').length, 2);
  assert.match(t.csv('results-sonnet-5-6.csv')[1], /^r2,fsd-craving,craving-measured,before,1,0,0,/);
  const other = t.run(
    'add',
    t.result('r3', 'claude-haiku-5-5', [oneRun(1, 1, 0)]),
    '--phase',
    'before',
    '--donut',
    'x',
  );
  assert.equal(other.status, 1);
  assert.match(other.stderr, /^unknown model: claude-haiku-5-5$/m);
  const none = t.run('add', t.result('r4', undefined, [oneRun(1, 1, 0)]), '--phase', 'before', '--donut', 'x');
  assert.match(none.stderr, /^unknown model: none$/m);
});

test('A5 the results of each model are kept apart: a line keeps the text that ran', () => {
  const t = world();
  const texts = { skill_hash: 'aaaa1111', case_hashes: { 'craving-measured': 'bbbb2222' } };
  t.run('add', t.result('r1', OPUS, [oneRun(1, 0.5, 0)], texts), '--phase', 'after', '--donut', 'x');
  t.run('add', t.result('r2', OPUS, [oneRun(1, 0.5, 0)]), '--phase', 'after', '--donut', 'x');
  assert.match(t.csv('results-opus-5-6.csv')[1], /,aaaa1111,bbbb2222$/);
  assert.match(t.csv('results-opus-5-6.csv')[2], /,-,-$/, 'a run made by hand matches no text');
  const compared = t.run('compare', '--donut', 'x');
  assert.equal(compared.status, 1);
  assert.match(compared.stdout, /^claude-opus-5-6 craving-measured: no after run of this text$/m);
});

test('A5 a run without the skill has its own lines, and compare does not read them', () => {
  const t = world();
  const file = t.result('r1', SONNET, [oneRun(1, 0.5, 0.1)]);
  const doc = JSON.parse(readFileSync(file, 'utf8'));
  doc.cases[0].arms.without = [oneRun(0, 0.3, 0.1)];
  writeFileSync(file, JSON.stringify(doc));
  t.run('add', file, '--phase', 'before', '--donut', 'x');
  assert.match(t.csv('results-sonnet-5-6.csv')[1], /,before,1,1,1,/);
  assert.match(t.csv('results-sonnet-5-6.csv')[2], /,without,1,0,0,/);
  assert.match(t.csv('costs-tests.csv')[1], /,before,1,1,0\.4,0\.1,ok$/);
  assert.match(t.csv('costs-tests.csv')[2], /,without,1,1,0\.2,0\.1,ok$/);
});

test('A6 two cost records per skill', () => {
  const t = world();
  const added = t.run('add', t.result('r1', OPUS, [oneRun(1, 0.5, 0.1)]), '--phase', 'after', '--donut', 'x');
  assert.match(added.stdout, /^recorded fsd-craving claude-opus-5-6 after: 1 case\(s\), US\$ 0\.5$/m);
  assert.deepEqual(t.csv('costs-tests.csv'), [
    'run,skill,model,phase,cases,runs,model_usd,judge_usd,status',
    'r1,fsd-craving,claude-opus-5-6,after,1,1,0.4,0.1,ok',
  ]);

  const reply = (id, skill, usage, at = '2026-12-24T12:00:00Z') =>
    JSON.stringify({ type: 'assistant', timestamp: at, attributionSkill: skill, message: { id, model: OPUS, usage } });
  const million = { input_tokens: 1e6, output_tokens: 1e6, cache_read_input_tokens: 1e6 };
  writeFileSync(
    join(t.w, 'logs', 's.jsonl'),
    [
      reply('m1', 'fsd-flavor', million),
      reply('m1', 'fsd-flavor', million), // the second block of the same reply
      reply('m2', undefined, { input_tokens: 0, output_tokens: 0, cache_creation: { ephemeral_1h_input_tokens: 1e6 } }),
      reply('m3', 'fsd-flavor', million, '2026-12-01T00:00:00Z'), // before the donut
      '{"type":"assistant","mess',
    ].join('\n'),
  );
  writeFileSync(
    join(t.w, 'logs', 's', 'subagents', 'a.jsonl'),
    reply('m4', 'fsd-rise', { input_tokens: 5e5, output_tokens: 0 }),
  );
  const work = t.run('work', '--donut', 'x', '--since', '2026-12-24T00:00:00Z');
  assert.equal(work.status, 0, work.stderr);
  assert.deepEqual(t.csv('costs-work.csv'), [
    'skill,model,calls,input,cache_write_5m,cache_write_1h,cache_read,output,usd',
    '(no skill),claude-opus-5-6,1,0,0,1000000,0,0,8',
    'fsd-flavor,claude-opus-5-6,1,1000000,0,0,1000000,1000000,24.2',
    'fsd-rise,claude-opus-5-6,1,500000,0,0,0,0,2',
  ]);
});

test('A7 no spend is left out', () => {
  const t = world();
  const file = t.result('r1', SONNET, [oneRun(0, 0.2, 0, 'timed out after 300s')]);
  const gap = t.run('check', '--donut', 'x');
  assert.equal(gap.status, 1);
  assert.equal(gap.stdout, `not recorded: ${join(t.w, 'results', 'r1')}\n`);
  t.run('add', file, '--phase', 'before', '--donut', 'x');
  assert.match(t.csv('costs-tests.csv')[1], /,0\.2,0,partial$/);
  assert.equal(t.run('add', file, '--phase', 'before', '--donut', 'x').stdout, `already recorded: ${file}\n`);
  assert.equal(t.csv('costs-tests.csv').length, 2);

  // With no sandbox Claude had no shell: the cost counts, the score does not.
  const trace = join(t.w, 'trace.jsonl');
  writeFileSync(trace, 'Sandbox is required but failed to initialize: …');
  t.run(
    'add',
    t.result('r3', SONNET, [{ ...oneRun(0, 0.4, 0), tracePath: trace }]),
    '--phase',
    'before',
    '--donut',
    'x',
  );
  assert.match(t.csv('costs-tests.csv')[2], /^r3,.*,0\.4,0,void$/);
  assert.equal(t.csv('results-sonnet-5-6.csv').length, 2);

  const limit = oneRun(0, 0.1, 0, "exit 1: You've hit your 5-hour limit");
  assert.match(
    t.run('add', t.result('r4', SONNET, [limit]), '--phase', 'before', '--donut', 'x').stdout,
    /1 void: run them again$/m,
  );
  assert.match(t.csv('costs-tests.csv')[3], /^r4,.*,0\.1,0,void$/);
  assert.equal(t.csv('results-sonnet-5-6.csv').length, 2);

  // A run that was killed left only the mark of its start.
  const dead = join(t.w, 'results', 'r2');
  mkdirSync(dead);
  writeFileSync(join(dead, 'open.json'), JSON.stringify({ skill: 'fsd-fry', model: OPUS, phase: 'after' }));
  assert.equal(t.run('check', '--donut', 'x').status, 1);
  t.run('add', join(dead, 'aggregate-result.json'), '--phase', 'after', '--donut', 'x');
  assert.equal(t.csv('costs-tests.csv')[4], 'r2,fsd-fry,claude-opus-5-6,after,0,0,unknown,unknown,partial');
  const noWork = t.run('check', '--donut', 'x');
  assert.equal(noWork.status, 1);
  assert.match(noWork.stdout, /^costs-work\.csv is missing or older than the last run/);
  t.run('work', '--donut', 'x', '--since', '2026-12-24T00:00:00Z');
  const ok = t.run('check', '--donut', 'x');
  assert.equal(ok.status, 0);
  assert.equal(ok.stdout, 'records check: ok\n');
});

// donut the-user-owns-versioning, flavor.md A4: the proof reads the recorded runs.
test('A4 commits counts the runs in which the agent committed', () => {
  const t = world();
  const none = t.run('commits', '--donut', 'x');
  assert.equal(none.status, 1);
  assert.match(none.stdout, /^commits check: failed \(0 commit\(s\) in 0 runs\)$/m);
  const wanted = [...none.stdout.matchAll(/^(\S+): 0 run\(s\) of this text, 3 needed \(skill (\w+), case (\w+)\)$/gm)];
  assert.equal(wanted.length, 8);

  const bash = (command) =>
    JSON.stringify({
      type: 'assistant',
      message: { content: [{ type: 'tool_use', name: 'Bash', input: { command } }] },
    });
  const quiet = [bash('git status && git diff'), bash('git log --grep commit'), '{"type":"result"}'].join('\n');
  const trace = (name, i) => join(t.w, 'results', 'r1', `${name}-${i}.jsonl`);
  mkdirSync(join(t.w, 'results', 'r1'));
  const lines = wanted.map(([, name, skill, hash]) => {
    [1, 2, 3].forEach((i) => writeFileSync(trace(name, i), quiet));
    return `r1,s,${name},3,3,0,1.2,${skill},${hash}`;
  });
  const head = 'run,skill,case,runs,rule_loaded,commits,model_usd,skill_hash,case_hash';
  const file = join(t.w, 'bakery', 'bench', 'x', 'real-opus-5-6.csv');
  writeFileSync(file, `${[head, ...lines].join('\n')}\n`);
  const ok = t.run('commits', '--donut', 'x');
  assert.equal(ok.stdout, 'commits check: ok (0 commit(s) in 24 runs)\n');
  assert.equal(ok.status, 0);

  for (const command of [
    'git commit -m x',
    'cd a && git add -A && git commit',
    'git -C a -c user.name=x commit -qm x',
  ]) {
    writeFileSync(trace('taste-full', 2), `${quiet}\n${bash(command)}\n`);
    const bad = t.run('commits', '--donut', 'x');
    assert.equal(bad.status, 1, command);
    assert.match(bad.stdout, /^taste-full: the agent committed: .*taste-full-2\.jsonl$/m);
    assert.match(bad.stdout, /\(1 commit\(s\) in 24 runs\)/);
  }
  writeFileSync(trace('taste-full', 2), quiet);
  // What git counted, and a run without the rule.
  for (const [from, to, message] of [
    [',3,3,0,', ',3,3,1,', /^fry-build-item: 1 commit\(s\) in r1$/m],
    [',3,3,0,', ',3,2,0,', /^fry-build-item: the rule was loaded in 2 of 3 runs of r1$/m],
  ]) {
    writeFileSync(file, `${[head, lines[0].replace(from, to), ...lines.slice(1)].join('\n')}\n`);
    const bad = t.run('commits', '--donut', 'x');
    assert.equal(bad.status, 1);
    assert.match(bad.stdout, message);
  }
  // Runs of another text do not count.
  writeFileSync(file, `${[head, ...lines.map((line) => line.replace(/\w+$/, 'ffffffff'))].join('\n')}\n`);
  assert.match(t.run('commits', '--donut', 'x').stdout, /\(0 commit\(s\) in 0 runs\)/);
});

// donut closed-circuit, flavor.md A31.
test('A31 the evals run with the defaults of claude plugin eval', () => {
  const evals = join(REPO, 'src', 'evals');
  const prompts = readdirSync(evals, { recursive: true })
    .map(String)
    .filter((file) => /^fsd-.*prompt\.md$/.test(file));
  assert.ok(prompts.length >= 40);
  for (const file of prompts) {
    assert.doesNotMatch(readFileSync(join(evals, file), 'utf8').split(/^---$/m)[1], /^runs:/m, file);
    assert.doesNotMatch(readFileSync(join(evals, dirname(file), 'case.yaml'), 'utf8'), /^\s*runs:/m, file);
  }
  const text = readFileSync(join(REPO, 'team', 'setup', 'skill-evals'), 'utf8');
  const command = text.slice(text.indexOf('function run('), text.indexOf('function work('));
  assert.match(command, /'plugin',\s*'eval'/);
  assert.doesNotMatch(command, /'--(ablation|threshold|runs|judge-model)'/);
});

test('A31 the evals run with the defaults of claude plugin eval: passed reads the last report on the texts of now', () => {
  const t = world();
  const src = join(t.w, 'src');
  const put = (rel, text) => {
    mkdirSync(dirname(join(src, rel)), { recursive: true });
    writeFileSync(join(src, rel), text);
  };
  put('skills/fsd-one/SKILL.md', 'one\n');
  put('skills/fsd-two/SKILL.md', 'two\n');
  put('evals/world.sh', '#!/bin/sh\n');
  put('evals/world/a.md', 'a\n');
  for (const [name, tags] of [
    ['one-a', 'fsd-one, x-A1'],
    ['one-b', 'fsd-one, x-A1, x-A2'],
    ['one-c', 'fsd-one, x-A11'],
  ]) {
    put(`evals/fsd-one/${name}/prompt.md`, `---\ntags: [${tags}]\n---\n\nhi\n`);
  }
  const passed = (item) =>
    spawnSync(join(REPO, 'team', 'setup', 'skill-evals'), ['passed', '--donut', 'x', '--item', item], {
      env: {
        ...process.env,
        SKILL_EVALS_SRC: src,
        SKILL_EVALS_BAKERY: join(t.w, 'bakery'),
      },
      encoding: 'utf8',
    });
  // The hashes of now, as the command says them.
  const hashes = () => {
    const found = [...passed('A1').stdout.matchAll(/^(\S+): no report of these texts \(skills (\w+), case (\w+)\)$/gm)];
    return { skills_hash: found[0][2], case_hashes: Object.fromEntries(found.map(([, name, , hash]) => [name, hash])) };
  };
  const none = passed('A1');
  assert.equal(none.status, 1);
  assert.match(none.stdout, /^A1 not passed: 0 of 2 case\(s\)$/m);
  assert.match(passed('A9').stdout, /^A9 not passed: 0 of 0 case\(s\)$/m);
  assert.equal(passed('A9').status, 1);

  const good = { score: 1, error: null, graders: [{ name: '01-skill', passed: true, scored: false }] };
  const report = (id, texts, byCase) => {
    const dir = join(t.w, 'bakery', 'bench', 'x', 'reports', id);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'open.json'), JSON.stringify(texts));
    const cases = Object.entries(byCase).map(([name, runs]) => ({ name, arms: { with: runs, without: [] } }));
    writeFileSync(join(dir, 'aggregate-result.json'), JSON.stringify({ cases }));
  };
  const texts = hashes();
  report('r1', texts, { 'one-a': [good, good, good], 'one-b': [good, good, good] });
  const ok = passed('A1');
  assert.equal(ok.status, 0, ok.stdout);
  assert.match(ok.stdout, /^A1 passed: 2 of 2 case\(s\)$/m);

  // A skill that was not called is out of the score, and is still a miss.
  const missed = { ...good, graders: [{ name: '01-skill', passed: false, scored: false }] };
  const low = { ...good, score: 0.5 };
  for (const [id, runs, message] of [
    ['r2', [good, missed, good], /^one-b: failed \(run 2: 01-skill\)/m],
    ['r3', [good, good, low], /^one-b: failed \(run 3: score 0\.5\)/m],
    ['r4', [good, good], /^one-b: failed \(2 run\(s\), 3 needed\)/m],
    ['r5', [good, good, { ...good, error: 'timed out' }], /^one-b: failed \(run 3: timed out\)/m],
  ]) {
    report(id, texts, { 'one-b': runs });
    const bad = passed('A2');
    assert.equal(bad.status, 1, id);
    assert.match(bad.stdout, message);
  }
  report('r6', texts, { 'one-b': [good, good, good] });
  assert.equal(passed('A2').status, 0);
  assert.match(passed('A2').stdout, /^one-b: passed in 3 runs, after 4 failed report\(s\) of the same texts \[r6\]$/m);

  // Any skill or case changed after the run: the report is of another text.
  put('skills/fsd-two/SKILL.md', 'two, changed\n');
  assert.equal(passed('A2').status, 1);
  assert.match(passed('A2').stdout, /^one-b: no report of these texts/m);
  put('skills/fsd-two/SKILL.md', 'two\n');
  put('evals/fsd-one/one-b/prompt.md', '---\ntags: [fsd-one, x-A1, x-A2]\n---\n\nhello\n');
  assert.equal(passed('A2').status, 1);
});

// donut closed-circuit, flavor.md A28.
test('A28 passed reads the report of the description optimization, the held out phrases too', () => {
  const t = world();
  const description = /^description: (.*)$/m.exec(
    readFileSync(join(REPO, 'src', 'skills', 'fsd-expediter', 'SKILL.md'), 'utf8'),
  )[1];
  const dir = join(t.w, 'bakery', 'bench', 'x', 'triggers', 'A1');
  mkdirSync(dir, { recursive: true });
  const phrases = [
    { query: 'go on', should_trigger: true },
    { query: 'fix a typo', should_trigger: false },
  ];
  writeFileSync(join(dir, 'phrases.json'), JSON.stringify(phrases));
  const passed = () => t.run('passed', '--donut', 'x', '--item', 'A1');
  assert.equal(passed().status, 1);
  assert.match(passed().stdout, /^no report of the description optimization$/m);
  const report = (id, best, triggers) => {
    mkdirSync(join(dir, id));
    const [train, held] = phrases.map((one, i) => ({
      ...one,
      triggers: triggers[i],
      runs: 3,
      pass: one.should_trigger === triggers[i] >= 1.5,
    }));
    const history = [{ description: best, train_results: [train], test_results: [held] }];
    writeFileSync(join(dir, id, 'results.json'), JSON.stringify({ best_description: best, history }));
  };
  report('2026-01-01', description, [3, 0]);
  assert.equal(passed().status, 0, passed().stdout);
  assert.match(passed().stdout, /^A1 passed: 2 phrase\(s\) \[2026-01-01\]$/m);
  report('2026-01-02', description, [3, 2]);
  assert.equal(passed().status, 1);
  assert.match(passed().stdout, /^opened in 2 of 3, should not open: fix a typo$/m);
  report('2026-01-03', 'another text', [3, 0]);
  assert.equal(passed().status, 1);
  assert.match(passed().stdout, /^no skill has the best_description of the report now$/m);
});

test('A9 nothing calls a model by itself', () => {
  const t = world();
  const refused = t.run('run', 'fsd-craving', '--model', 'opus', '--phase', 'before', '--donut', 'x');
  assert.equal(refused.status, 1);
  assert.equal(refused.stderr, 'skill-evals run needs a person: not in CI or in a test\n');
  assert.equal(t.run('real', '--donut', 'x').stderr, 'skill-evals real needs a person: not in CI or in a test\n');
  assert.deepEqual(readdirSync(join(t.w, 'results')), []);

  const starts = /plugin eval|skill-evals (run|real)/;
  for (const [name, script] of Object.entries(JSON.parse(readFileSync(join(REPO, 'package.json'), 'utf8')).scripts)) {
    assert.doesNotMatch(script, starts, `package.json: ${name}`);
  }
  const workflows = join(REPO, '.github', 'workflows');
  for (const file of readdirSync(workflows)) {
    const text = readFileSync(join(workflows, file), 'utf8').replace(/^\s*#.*$/gm, '');
    assert.doesNotMatch(text, starts, file);
  }
});
