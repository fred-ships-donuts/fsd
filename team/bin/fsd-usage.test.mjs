import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, existsSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const BIN = dirname(fileURLToPath(import.meta.url));
const mk = () => {
  const d = mkdtempSync(join(tmpdir(), 'usage-'));
  return { d, env: { ...process.env, FSD_STATE: d, FSD_DRY: '1' } };
};
// The cache the statusline writes.
const cache = (t, five, resets = '2026-11-16T10:00:00Z', at = 1e12) =>
  writeFileSync(
    join(t.d, 'usage.json'),
    JSON.stringify({
      fetchedAt: at,
      five_hour: { utilization: five, resets_at: resets },
      seven_day: { utilization: 5, resets_at: '2026-11-20T00:00:00Z' },
    }),
  );
const refresh = (t, now) =>
  spawnSync(process.execPath, [join(BIN, 'fsd-usage.mjs'), 'refresh'], {
    env: { ...t.env, FSD_USAGE_NOW: String(now) },
    encoding: 'utf8',
  });
const guard = (t, event, tool, input = {}) =>
  JSON.parse(
    spawnSync(join(BIN, 'fsd-context-guard'), {
      env: { ...t.env, FSD_AGENT: '', FSD_USAGE_NOW: '1000000000000', FSD_NOW: '1000000000000' },
      input: JSON.stringify({ hook_event_name: event, tool_name: tool, tool_input: input }),
      encoding: 'utf8',
    }).stdout || '{}',
  );
const on = (t) => existsSync(join(t.d, 'PAUSE')),
  marked = (t) => existsSync(join(t.d, 'PAUSE.usage'));

test('97% on 5h: PAUSE, PAUSE.usage and one comment on the alert issue; the guard orders wrap-up and denies new work', () => {
  const t = mk();
  cache(t, 97);
  const r = refresh(t, 1e12);
  assert.ok(on(t) && marked(t));
  assert.equal((r.stdout.match(/issue comment 147/g) || []).length, 1);
  assert.match(r.stdout, /"utilization":97/);
  assert.equal((refresh(t, 1e12 + 1).stdout.match(/comment/g) || []).length, 0);
  assert.match(guard(t, 'PostToolUse', 'Read').hookSpecificOutput.additionalContext, /TEAM ACCOUNT USAGE/);
  assert.equal(guard(t, 'Stop', 'x').decision, 'block');
  for (const command of ['fsd-dev start 5', 'cd /x && fsd-review start 3', 'fsd-qa prep 2']) {
    assert.equal(guard(t, 'PreToolUse', 'Bash', { command }).hookSpecificOutput.permissionDecision, 'deny', command);
  }
  assert.deepEqual(guard(t, 'PreToolUse', 'Bash', { command: 'git push' }), {});
  assert.deepEqual(guard(t, 'PreToolUse', 'Read'), {});
  const w = mk();
  writeFileSync(
    join(w.d, 'usage.json'),
    JSON.stringify({
      fetchedAt: 1e12,
      five_hour: { utilization: 50, resets_at: 2e9 },
      seven_day: { utilization: 96, resets_at: 2e9 },
    }),
  );
  assert.match(refresh(w, 1e12).stdout, /weekly window/);
});
test('a window that is over, or a cache of another time, does not order anybody to stop', () => {
  const t = mk();
  cache(t, 99, 1e9 - 5);
  assert.deepEqual(guard(t, 'PostToolUse', 'Read'), {});
  refresh(t, 1e12);
  assert.equal(on(t), false);
  for (const bad of ['{', 'null', '[]', '{"fetchedAt":1}', '{"fetchedAt":"x","five_hour":{"utilization":99}}']) {
    const b = mk();
    writeFileSync(join(b.d, 'usage.json'), bad);
    assert.equal(refresh(b, 1e12).status, 0, bad);
    assert.equal(on(b), false, bad);
  }
});
test('the usage PAUSE never leaves by itself: not when the window resets, not with a later window under the limit; a manual one stays', () => {
  const back = '2001-09-09T02:00:00Z',
    at = Date.parse(back);
  const t = mk();
  cache(t, 97, back);
  refresh(t, 1e12);
  cache(t, 10, back);
  refresh(t, at + 1);
  assert.ok(on(t) && marked(t));
  cache(t, 10, '2001-09-09T07:00:00Z', 1e12 + 5);
  refresh(t, at + 10 * 3600000);
  assert.ok(on(t) && marked(t));
  const h = mk();
  writeFileSync(join(h.d, 'PAUSE'), 'by hand');
  cache(h, 97, back);
  const r = refresh(h, 1e12);
  assert.equal(JSON.parse(readFileSync(join(h.d, 'PAUSE.usage'), 'utf8')).own, false);
  assert.match(r.stdout, /already on/);
  assert.match(r.stdout, /until the author resumes it/);
  refresh(h, at + 1);
  assert.ok(marked(h));
  assert.equal(readFileSync(join(h.d, 'PAUSE'), 'utf8'), 'by hand');
});
const resume = (t, now, ...a) =>
  spawnSync(process.execPath, [join(BIN, 'fsd-usage.mjs'), 'resume', ...a], {
    env: { ...t.env, FSD_USAGE_NOW: String(now) },
    encoding: 'utf8',
  });
test('fsd-resume: the author resumes; with usage still over the limit it refuses without --force', () => {
  const t = mk();
  cache(t, 97, 2e9);
  refresh(t, 1e12);
  const no = resume(t, 1e12 + 1);
  assert.equal(no.status, 1);
  assert.match(no.stderr, /97%.*--force/);
  assert.ok(on(t) && marked(t));
  const yes = resume(t, 1e12 + 2, '--force');
  assert.equal(yes.status, 0);
  assert.ok(!on(t) && !marked(t));
  assert.match(yes.stdout, /resumed by the author/);
  // the released window does not pause again or deny work until it resets
  refresh(t, 1e12 + 3);
  assert.ok(!on(t));
  assert.deepEqual(guard(t, 'PostToolUse', 'Read'), {});
  // after the released window resets, a new window over the limit pauses again
  cache(t, 95, 3e9, 2e12 + 5);
  refresh(t, 2e12 + 10);
  assert.ok(on(t) && marked(t));
  const u = mk();
  cache(u, 97, 2e9);
  refresh(u, 1e12);
  cache(u, 40, 2e9, 1e12 + 5);
  assert.equal(resume(u, 1e12 + 10).status, 0);
  assert.ok(!on(u) && !marked(u));
  const h = mk();
  writeFileSync(join(h.d, 'PAUSE'), 'by hand');
  assert.equal(resume(h, 1e12).status, 0);
  assert.ok(!on(h));
});
test('resetMs: seconds, milliseconds and ISO; nothing readable is null', async () => {
  const { resetMs } = await import('./fsd-usage.mjs');
  assert.equal(resetMs(2e9), 2e12);
  assert.equal(resetMs('2000000000'), 2e12);
  assert.equal(resetMs(2e12), 2e12);
  assert.equal(resetMs('2026-11-16T10:00:00Z'), Date.parse('2026-11-16T10:00:00Z'));
  for (const x of [null, undefined, '', 0, -1, 'x']) {
    assert.equal(resetMs(x), null);
  }
});
test('status shows the cache of the team; wrong use; a config without the limit', () => {
  const t = mk();
  cache(t, 40, 2e9);
  const run = (...a) =>
    spawnSync(process.execPath, [join(BIN, 'fsd-usage.mjs'), ...a], {
      env: { ...t.env, FSD_USAGE_NOW: '1000000000000' },
      encoding: 'utf8',
    });
  assert.equal(JSON.parse(run('status').stdout).five_hour.utilization, 40);
  assert.equal(run('x').status, 2);
  assert.equal(run().status, 2);
});

const stopFailure = (t, now) =>
  spawnSync(process.execPath, [join(BIN, 'fsd-usage.mjs'), 'stop-failure'], {
    env: { ...t.env, FSD_USAGE_NOW: String(now) },
    input: JSON.stringify({ hook_event_name: 'StopFailure', error: 'rate_limit' }),
    encoding: 'utf8',
  });

test('StopFailure rate_limit: PAUSE + PAUSE.usage (reactive), one comment; it stays until the author resumes', () => {
  const t = mk();
  const r = stopFailure(t, 1e12);
  assert.equal(r.status, 0);
  assert.ok(existsSync(join(t.d, 'PAUSE')));
  const m = JSON.parse(readFileSync(join(t.d, 'PAUSE.usage'), 'utf8'));
  assert.equal(m.window, 'reactive');
  assert.equal(m.own, true);
  assert.equal((r.stdout.match(/issue comment 147/g) || []).length, 1);
  assert.equal((stopFailure(t, 1e12 + 1).stdout.match(/comment/g) || []).length, 0); // already paused
  refresh(t, 1e12 + 24 * 3600000);
  assert.ok(existsSync(join(t.d, 'PAUSE')) && existsSync(join(t.d, 'PAUSE.usage')));
  assert.equal(resume(t, 1e12 + 24 * 3600000 + 1).status, 0);
  assert.ok(!existsSync(join(t.d, 'PAUSE')) && !existsSync(join(t.d, 'PAUSE.usage')));
});

test('claude-settings.json wires StopFailure rate_limit to fsd-usage stop-failure', () => {
  const s = JSON.parse(readFileSync(join(BIN, '..', 'claude-settings.json'), 'utf8'));
  const h = s.hooks.StopFailure.find((x) => x.matcher === 'rate_limit');
  assert.match(h.hooks[0].command, /fsd-usage\.mjs stop-failure/);
});

test('fsd-restart reads $FSD_STATE/PAUSE, not team/PAUSE', () => {
  const t = mk();
  const run = () =>
    spawnSync(join(BIN, 'fsd-restart'), ['--dry-run'], {
      encoding: 'utf8',
      env: { ...t.env, HOME: t.d, CLAUDE_CONFIG_DIR: t.d, FSD_AGENT: 'stuart' },
    }).stdout;
  assert.match(run(), /would ask a new conversation for stuart \(context unknown\)/);
  writeFileSync(join(t.d, 'PAUSE'), '');
  assert.match(run(), /team in PAUSE/);
});

// Native budgetOk: the role's statusline writes usage to its folder; the supervisor reads the freshest among the roles.
test('native budget: the role statusline writes rate_limits to its state, and teamCache takes the freshest live one', () => {
  const root = mkdtempSync(join(tmpdir(), 'usage-root-'));
  for (const r of ['kevin', 'mel', 'stuart', 'bob']) {
    spawnSync('mkdir', ['-p', join(root, r)]);
  }
  const sl = (role, json, now) =>
    spawnSync(process.execPath, [join(BIN, 'fsd-usage.mjs'), 'statusline'], {
      env: {
        ...process.env,
        FSD_STATE: join(root, role),
        FSD_STATE_ROOT: root,
        FSD_AGENT: role,
        FSD_RUNNER: 'session',
        FSD_USAGE_NOW: String(now),
      },
      input: json,
      encoding: 'utf8',
    });
  const resets = 2e9; // seconds, as the statusline sends them
  const a = sl(
    'mel',
    JSON.stringify({
      rate_limits: {
        five_hour: { used_percentage: 40, resets_at: resets },
        seven_day: { used_percentage: 20, resets_at: resets },
      },
    }),
    1e12,
  );
  assert.equal(a.status, 0);
  assert.match(a.stdout, /fsd mel · 5h 40% · week 20%/);
  sl('bob', JSON.stringify({ rate_limits: { five_hour: { used_percentage: 93, resets_at: resets } } }), 1e12 + 1000);
  // JSON without rate_limits (or broken): prints the line and does not delete the role's cache
  assert.equal(sl('bob', 'not json', 1e12 + 2000).status, 0);
  assert.equal(JSON.parse(readFileSync(join(root, 'bob', 'usage.json'), 'utf8')).five_hour.utilization, 93);
  const code = `import { teamCache, over } from '${join(BIN, 'fsd-usage.mjs')}'; const c = teamCache(undefined, Number(process.env.T)); console.log(JSON.stringify({ c, o: over(c, 90) }));`;
  const run = (t) =>
    JSON.parse(
      spawnSync(process.execPath, ['--input-type=module', '-e', code], {
        env: { ...process.env, FSD_STATE: join(root, 'sup'), FSD_STATE_ROOT: root, T: String(t) },
        encoding: 'utf8',
      }).stdout,
    );
  const r1 = run(1e12 + 5000);
  assert.equal(r1.c.five_hour.utilization, 93);
  assert.deepEqual(r1.o, { pct: 93, window: 'five_hour' });
  // after the window resets, old usage does not hold the team
  const r2 = run(resets * 1000 + 1);
  assert.equal(r2.c, null);
  assert.equal(r2.o, null);
});

test('statusline: the accumulated cost of the session goes to cost.json; without cost or session nothing is written', () => {
  const d = mkdtempSync(join(tmpdir(), 'uc-'));
  const sl = (j) =>
    spawnSync(process.execPath, [join(BIN, 'fsd-usage.mjs'), 'statusline'], {
      input: typeof j === 'string' ? j : JSON.stringify(j),
      encoding: 'utf8',
      env: { ...process.env, FSD_STATE: d, FSD_STATE_ROOT: '', FSD_AGENT: 'mel', FSD_RUNNER: 'session' },
    });
  for (const j of ['junk', {}, { session_id: 's' }, { cost: { total_cost_usd: 1 } }]) {
    assert.equal(sl(j).status, 0);
  }
  assert.equal(existsSync(join(d, 'cost.json')), false);
  sl({
    session_id: 's',
    model: { id: 'claude-sonnet-5-5' },
    cost: { total_cost_usd: 0.25, total_api_duration_ms: 900 },
  });
  const c = JSON.parse(readFileSync(join(d, 'cost.json'), 'utf8'));
  assert.deepEqual([c.session, c.model, c.usd, c.ms], ['s', 'claude-sonnet-5-5', 0.25, 900]);
});
