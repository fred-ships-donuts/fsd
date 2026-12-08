import { test } from 'node:test';
import assert from 'node:assert/strict';
import { wrapUpAllowed, wrapUpReason } from './fsd-context.mjs';

const bash = (command) => wrapUpAllowed('Bash', { command });

test('wrap-up set: git add/commit/push/status/diff, fsd-pr open, fsd-restart pass', () => {
  for (const c of [
    'git add -A',
    'git commit -m "a; b"',
    'git push',
    'git status',
    'git -C /x diff',
    'fsd-restart',
    'cd /repo && fsd-restart',
    'fsd-pr open "t" -C /w --verified -',
    'fsd-notify kevin "x"',
    'fsd-qa finish',
    'fsd-qa clean',
    'fsd-review post 3 approve -',
    'fsd-entrega e.json --aceite 2',
    'fsd-arq publish 3 f',
    'fsd-issue triage 3 --entrega e.json',
    'fsd-diga mel "x"',
    'fsd-espera fim',
  ]) {
    assert.equal(bash(c), true, c);
  }
});

test('wrap-up set: heredoc body is not a command', () => {
  assert.equal(bash('fsd-pr open "t" -C /w --verified - <<\'X\'\nnpm test && rm -rf x\nX'), true);
});

test('wrap-up set: anything else is denied, including chains with an outside command', () => {
  for (const c of [
    'npm test',
    'git commit -m x && npm test',
    'git status | grep x; cat f',
    'echo $(git status)',
    'git reset --hard',
    'sed -n 1,5p f',
    'fsd-entregax',
    'fsd-arq start 3',
    'fsd-qa run x "fsd init"',
    'fsd-issue new x',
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

test('wrapUpReason names the context and the limit', () => {
  assert.match(wrapUpReason(101000, 100000), /Contexto 101k > 100k\. Feche o dia agora/);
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
    env: { ...process.env, FSD_AGENT: 'stuart', FSD_STATE: state },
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
const ABOVE = context('stuart').restartAbove;

test('guard above restartAbove: Read, Edit and npm test denied with the reason; commit, push, fsd-pr open, fsd-restart allowed', () => {
  for (const [t, i] of [
    ['Read', {}],
    ['Edit', {}],
    ['Bash', { command: 'npm test' }],
  ]) {
    const o = guard(ABOVE + 1, t, i);
    assert.equal(o.permissionDecision, 'deny', t);
    assert.match(o.permissionDecisionReason, /Feche o dia agora/);
  }
  for (const c of ['git commit -m x', 'git push', 'fsd-pr open "t" -C /w', 'fsd-restart']) {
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

// ── #216: perto do limite, a sessão nativa recebe passos que consegue seguir ──
import { urgentAbove } from './fsd-context.mjs';
function warn(used, { runner = '', ev = 'PostToolUse', print = false } = {}) {
  const state = mkdtempSync(join(tmpdir(), 'fsd-g-'));
  const tr = join(state, 'tr.jsonl');
  writeFileSync(
    tr,
    JSON.stringify({
      type: 'assistant',
      message: { model: 'x', usage: { input_tokens: used, output_tokens: 0 }, content: [] },
    }) + '\n',
  );
  const r = spawnSync('node', [GUARD, ...(print ? ['--print'] : [])], {
    encoding: 'utf8',
    env: {
      ...process.env,
      FSD_AGENT: 'stuart',
      FSD_STATE: state,
      FSD_RUNNER: runner,
      FSD_STOP_CHAIN: '1',
      TMPDIR: state, // o "uma vez" do guard fica nesta pasta
    },
    input: JSON.stringify({ hook_event_name: ev, transcript_path: tr, session_id: `s-${used}-${runner}` }),
  });
  if (print) {
    return r.stdout;
  }
  const o = r.stdout ? JSON.parse(r.stdout) : {};
  return o.reason || o.hookSpecificOutput?.additionalContext || '';
}
const URGENT = urgentAbove(context('stuart'));
const LEVELS = { urgent: URGENT, medium: URGENT - 5000 };

test('guard (#216) native session: the medium and urgent messages end the turn after the handoff and the push, never fsd-restart', () => {
  for (const [level, used] of Object.entries(LEVELS)) {
    for (const ev of ['PostToolUse', 'UserPromptSubmit', 'Stop']) {
      const m = warn(used, { runner: 'session', ev });
      assert.match(m, level === 'urgent' ? /🔴/ : /🟡/, `${level} ${ev}`);
      assert.doesNotMatch(m, /fsd-restart/, `${level} ${ev}`);
      assert.match(m, /memory_handoff_begin[\s\S]*commit e push[\s\S]*termine o turno/, `${level} ${ev}`);
    }
  }
});

test('guard (#216) old runner: the message is the one it always was, with fsd-restart', () => {
  const OLD =
    'WIP no GitHub, commit e push, memory_handoff_begin (feito, falta, branch/worktree, próximo passo), fsd-restart (pede a conversa nova) e termine o turno';
  for (const used of Object.values(LEVELS)) {
    assert.ok(warn(used).includes(`faça handoff: ${OLD}. Vale no meio da tarefa.`), String(used));
  }
});

test('guard (#216): the urgent band by the free floor starts exactly at urgentAbove of fsd-context.mjs', () => {
  assert.match(warn(URGENT, { print: true }), /→ urgent/);
  assert.match(warn(URGENT - 1, { print: true }), /→ medium/);
});
