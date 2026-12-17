import { test } from 'node:test';
import assert from 'node:assert/strict';
import { wrapUpAllowed, wrapUpReason, WRAP_BASH } from './fsd-context.mjs';
import { redirect } from './fsd-redirects.mjs';
import { deniedBy } from './fsd-audit.mjs';
import { repoRulesFor } from './fsd-native-guard.mjs';
import { EOD_PROMPT } from './fsd-eod.mjs';

const bash = (command) => wrapUpAllowed('Bash', { command });

test('wrap-up set: git add/commit/status/diff, fsd-handoff, read-only checks, fsd-pr open, fsd-restart pass', () => {
  for (const c of [
    'git add -A',
    'git commit -m "a; b"',
    'git status',
    'git status -sb',
    'git -C /x diff',
    'fsd-handoff',
    'fsd-handoff --push -C /w',
    'fsd-handoff --commit "fix: x (#3)" --push -C /w --ref 3',
    'git log --oneline -3',
    'git -C /w log @{u}..HEAD',
    'git show --stat HEAD',
    'git rev-parse --abbrev-ref HEAD',
    'git branch --show-current',
    'git -C /w branch -vv',
    'git remote -v',
    'fsd-pr --mine',
    'fsd-pr --todo',
    'fsd-pr 12',
    'fsd-review read 12',
    'fsd-queue',
    'fsd-restart',
    'cd /repo && fsd-restart',
    'fsd-pr open "t" -C /w --verified -',
    'fsd-notify kevin "x"',
    'fsd-qa finish',
    'fsd-qa clean',
    'fsd-review post 3 approve -',
    'fsd-deliver e.json --acceptance 2',
    'fsd-ticket record tray e.json',
    'fsd-arch publish 3 f',
    'fsd-issue triage 3 --delivery e.json',
    'fsd-say mel "x"',
    'fsd-await fim',
  ]) {
    assert.equal(bash(c), true, c);
  }
});

test('wrap-up set: heredoc body is not a command', () => {
  assert.equal(bash('fsd-pr open "t" -C /w --verified - <<\'X\'\nnpm test && rm -rf x\nX'), true);
});

test('wrap-up set: anything else is denied, including git push and chains with an outside command', () => {
  for (const c of [
    'npm test',
    'git commit -m x && npm test',
    'git status | grep x; cat f',
    'echo $(git status)',
    'git reset --hard',
    'sed -n 1,5p f',
    'fsd-entregax',
    'fsd-arch start 3',
    'fsd-qa run x "fsd init"',
    'fsd-issue new x',
    'git push',
    'git push origin HEAD',
    'git -C /w push',
    'git log && npm test',
    'fsd-pr reply 3 -',
    'fsd-pr',
    'fsd-review start 3',
    'git branch -D x',
    'git remote set-url origin x',
    'fsd-handoffx',
    'git log --output=/tmp/x',
    'git -C /w diff --output x',
    'git show HEAD --output=f',
    '',
  ]) {
    assert.equal(bash(c), false, c);
  }
  for (const t of ['Read', 'Edit', 'Write', 'Agent']) {
    assert.equal(wrapUpAllowed(t, {}), false, t);
  }
});

test('wrap-up set: the ai-memory handoff passes, other memory tools do not', () => {
  assert.equal(wrapUpAllowed('mcp__ai-memory__memory_handoff_begin', {}), true);
  assert.equal(wrapUpAllowed('mcp__ai-memory__memory_query', {}), false);
});

test('wrapUpReason names the context and the limit, and fsd-handoff as the one thing to run', () => {
  assert.match(wrapUpReason(101000, 100000), /Contexto 101k > 100k\. Feche o dia agora: rode fsd-handoff/);
  assert.doesNotMatch(wrapUpReason(101000, 100000), /git push/);
});

test('the end-of-day prompt names fsd-handoff', () => {
  assert.match(EOD_PROMPT, /fsd-handoff/);
});

// ── Consistência (#342): cada entrada do conjunto de fechamento tem uma amostra, e a amostra não é negada por outra camada
// (o deny das settings do papel, os redirects). Entrada nova sem amostra aqui faz o teste falhar.
const SAMPLES = [
  'git commit -m "fix: x (#1)"',
  'fsd-handoff --push -C /w',
  'git -C /w log @{u}..HEAD',
  'git branch --show-current',
  'git remote -v',
  'fsd-pr --mine',
  'fsd-review read 12',
  'fsd-queue',
  'fsd-pr open "t" -C /w --verified -',
  'fsd-review post 3 approve -',
  'fsd-qa finish',
  'fsd-restart',
  'fsd-notify kevin "x"',
  'fsd-deliver e.json --acceptance 2',
  'fsd-ticket record tray e.json',
  'fsd-arch publish 3 f',
  'fsd-issue triage 3 --delivery e.json',
  'fsd-say mel "x"',
  'fsd-await fim',
];
const ROLES = ['kevin', 'mel', 'stuart', 'bob'];
// O que um papel não tem por desenho (deny das settings dele); o resto do conjunto passa para todos.
const NOT_FOR = {
  'fsd-pr open "t" -C /w --verified -': ['bob'],
  'fsd-review post 3 approve -': ['stuart'],
  'fsd-qa finish': ['kevin', 'mel', 'stuart'],
  'fsd-arch publish 3 f': ['kevin', 'stuart', 'bob'],
};
// O caminho de salvar e as conferências valem para todo papel: nunca entram em NOT_FOR.
const EVERY_ROLE = [
  'fsd-handoff --push -C /w',
  'git -C /w log @{u}..HEAD',
  'git branch --show-current',
  'git remote -v',
  'fsd-pr --mine',
  'fsd-review read 12',
  'fsd-queue',
  'fsd-restart',
  'fsd-deliver e.json --acceptance 2',
  'fsd-ticket record tray e.json',
  'fsd-say mel "x"',
  'fsd-await fim',
];

test('wrap-up set: every WRAP_BASH entry has a sample in SAMPLES, matched by that entry', () => {
  const covered = new Set();
  for (const c of SAMPLES) {
    const i = WRAP_BASH.findIndex((r) => r.test(c));
    assert.ok(i >= 0, `amostra sem entrada: ${c}`);
    covered.add(i);
  }
  const missing = WRAP_BASH.map((r, i) => i).filter((i) => !covered.has(i));
  assert.deepEqual(
    missing.map((i) => String(WRAP_BASH[i])),
    [],
    'entrada do WRAP_BASH sem amostra em SAMPLES',
  );
  for (const c of [...EVERY_ROLE, ...Object.keys(NOT_FOR)]) {
    assert.ok(SAMPLES.includes(c), c);
  }
  for (const c of EVERY_ROLE) {
    assert.equal(NOT_FOR[c], undefined, c);
  }
});

test('wrap-up set: each sample passes the guard, hits no redirect and no deny rule of any role (but what the role does not have)', () => {
  for (const c of SAMPLES) {
    assert.equal(bash(c), true, c);
    for (const role of ROLES) {
      assert.equal(redirect(c, { agent: role, cwd: '/tmp' }), null, `${role}: ${c}`);
      // Na pasta principal também (a entrada de checkout só vale lá).
      assert.equal(
        redirect(c, { agent: role, cwd: '/w', isMain: () => true, worktree: () => '/w' }),
        null,
        `${role} (main): ${c}`,
      );
      const rule = deniedBy(c, repoRulesFor(role));
      if (NOT_FOR[c]?.includes(role)) {
        assert.notEqual(rule, null, `${role} não tem: ${c}`);
      } else {
        assert.equal(rule, null, `${role}: ${c} negado por Bash(${rule})`);
      }
    }
  }
});

test('git push by hand stays denied for every role, and its redirect names fsd-handoff --push', () => {
  for (const role of ROLES) {
    assert.notEqual(deniedBy('git push', repoRulesFor(role)), null, role);
    assert.match(
      redirect('git push', { agent: role, cwd: '/w', worktree: () => '/w' }).command,
      /fsd-handoff --push -C \/w/,
    );
  }
});

// ── O guard de ponta a ponta: transcript de fixture, FSD_STATE temporário ──
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { context } from './fsd-context.mjs';

const GUARD = join(dirname(fileURLToPath(import.meta.url)), 'fsd-context-guard');
function guard(used, tool, tool_input = {}, state = mkdtempSync(join(tmpdir(), 'fsd-g-'))) {
  const tr = join(state, 'tr.jsonl');
  writeFileSync(
    tr,
    JSON.stringify({
      type: 'assistant',
      message: { model: 'x', usage: { input_tokens: used, output_tokens: 1 }, content: [] },
    }) + '\n',
  );
  const r = spawnSync('node', [GUARD], {
    encoding: 'utf8',
    env: { ...process.env, FSD_AGENT: 'stuart', FSD_STATE: state, FSD_STATE_ROOT: '' },
    input: JSON.stringify({
      hook_event_name: 'PreToolUse',
      tool_name: tool,
      tool_input,
      transcript_path: tr,
      session_id: 't',
    }),
  });
  return r.stdout ? JSON.parse(r.stdout).hookSpecificOutput : {};
}
process.env.FSD_STATE = mkdtempSync(join(tmpdir(), 'fsd-g-')); // sem o agents.local.json desta instalação
process.env.FSD_STATE_ROOT = ''; // no container o local viria de /etc/fsd
const ABOVE = context('stuart').restartAbove;

test('guard above restartAbove: Read, Edit, npm test and git push denied with the reason naming fsd-handoff; fsd-handoff, checks, commit, fsd-pr open, fsd-restart allowed', () => {
  for (const [t, i] of [
    ['Read', {}],
    ['Edit', {}],
    ['Bash', { command: 'npm test' }],
    ['Bash', { command: 'git push' }],
  ]) {
    const o = guard(ABOVE + 1, t, i);
    assert.equal(o.permissionDecision, 'deny', t);
    assert.match(o.permissionDecisionReason, /Feche o dia agora: rode fsd-handoff/);
  }
  for (const c of [
    'git commit -m x',
    'fsd-handoff',
    'fsd-handoff --push -C /w',
    'git log',
    'fsd-pr --mine',
    'fsd-review read 3',
    'fsd-pr open "t" -C /w',
    'fsd-restart',
  ]) {
    assert.equal(guard(ABOVE + 1, 'Bash', { command: c }).permissionDecision, undefined, c);
  }
  assert.equal(guard(ABOVE + 1, 'Read').permissionDecision, 'deny');
});

test('guard at or below restartAbove: every tool is allowed', () => {
  for (const [t, i] of [
    ['Read', {}],
    ['Edit', {}],
    ['Bash', { command: 'npm test' }],
  ]) {
    assert.equal(guard(ABOVE - 1, t, i).permissionDecision, undefined, t);
  }
});

test('guard honors agents.local.json overriding restartAbove', () => {
  const state = mkdtempSync(join(tmpdir(), 'fsd-g-'));
  writeFileSync(
    join(state, 'agents.local.json'),
    JSON.stringify({ claude_common: { context: { restartAbove: 1000 } } }),
  );
  assert.equal(guard(1500, 'Read', {}, state).permissionDecision, 'deny');
  assert.equal(guard(900, 'Read', {}, state).permissionDecision, undefined);
});
