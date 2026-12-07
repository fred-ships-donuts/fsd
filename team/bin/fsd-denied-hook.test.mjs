import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HOOK = join(dirname(fileURLToPath(import.meta.url)), 'fsd-denied-hook');
const run = (state, payload) =>
  spawnSync(process.execPath, [HOOK], {
    input: JSON.stringify(payload),
    encoding: 'utf8',
    env: { ...process.env, FSD_STATE: state, FSD_AGENT: 'stuart' },
  });
const base = { session_id: 's1', tool_name: 'Bash', cwd: '/x' };
const next = (state) => {
  const r = run(state, { ...base, hook_event_name: 'PreToolUse', tool_use_id: 'n' });
  assert.equal(r.status, 0);
  return r.stdout && JSON.parse(r.stdout).hookSpecificOutput.additionalContext;
};
const withState = (fn) => () => {
  const d = mkdtempSync(join(tmpdir(), 'fsd-denied-'));
  try {
    fn(d);
  } finally {
    rmSync(d, { recursive: true, force: true });
  }
};

test(
  'negação com linha na tabela: o próximo passo entrega o comando do time, uma vez',
  withState((d) => {
    assert.equal(
      run(d, {
        ...base,
        hook_event_name: 'PermissionDenied',
        tool_use_id: 't1',
        tool_input: { command: 'git push origin x' },
      }).status,
      0,
    );
    assert.match(next(d), /fsd-pr open/);
    assert.equal(next(d), '');
  }),
);
test(
  'negação sem linha na tabela: manda avisar o Kevin com fsd-duvida fluxo',
  withState((d) => {
    run(d, {
      ...base,
      hook_event_name: 'PermissionDenied',
      tool_use_id: 't2',
      tool_input: { command: 'frobnicate --all' },
    });
    assert.match(next(d), /fsd-duvida fluxo/);
  }),
);
test(
  'falha comum (PostToolUseFailure) não grava e não entrega nada',
  withState((d) => {
    const r = run(d, {
      ...base,
      hook_event_name: 'PostToolUseFailure',
      tool_use_id: 't3',
      tool_input: { command: 'git push origin x' },
      error: 'network',
    });
    assert.equal(r.status, 0);
    assert.equal(r.stdout, '');
    assert.equal(next(d), '');
  }),
);
test(
  'git checkout negado na pasta principal casa com a tabela; num worktree não',
  withState((d) => {
    const repo = join(d, 'main');
    const wt = join(d, 'wt');
    const g = (...a) => assert.equal(spawnSync('git', a, { encoding: 'utf8' }).status, 0);
    g('init', '-q', repo);
    g('-C', repo, '-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-q', '--allow-empty', '-m', 'i');
    g('-C', repo, 'worktree', 'add', '-q', '-b', 'b', wt);
    const deny = (cwd, id) => {
      run(d, {
        ...base,
        cwd,
        hook_event_name: 'PermissionDenied',
        tool_use_id: id,
        tool_input: { command: 'git checkout develop' },
      });
      return next(d);
    };
    assert.match(deny(repo, 'm1'), /fsd-dev start/);
    assert.match(deny(wt, 'w1'), /fsd-duvida fluxo/);
  }),
);
