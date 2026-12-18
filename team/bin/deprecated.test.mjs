// docs/process/native-migration/deprecated-commands.md: name, context and reason in up to 3 lines each, and nothing listed there remains in the code.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const BIN = dirname(fileURLToPath(import.meta.url)),
  TEAM = join(BIN, '..'),
  DOC = readFileSync(join(TEAM, '..', 'docs', 'process', 'native-migration', 'deprecated-commands.md'), 'utf8');
const all = DOC.split(/^## /m).slice(1);
test('every entry has a name, a context and a reason of up to 3 lines each', () => {
  assert.ok(all.length >= 10);
  const names = all.map((e) => e.split('\n')[0]);
  assert.equal(new Set(names).size, names.length);
  for (const e of all) {
    const [name, ...rest] = e.trim().split('\n'),
      body = rest.join('\n').trim();
    assert.match(name, /`[^`]+`/, name);
    const m = /^\*\*Context:\*\* ([\s\S]+?)\n\*\*Reason:\*\* ([\s\S]+)$/.exec(body);
    assert.ok(m, name);
    for (const part of m.slice(1)) {
      assert.ok(part.trim().split('\n').length <= 3, name);
      assert.ok(part.trim().length > 15, name);
    }
  }
});
test('what is deprecated is gone from the code', () => {
  for (const f of [
    'fsd-revive.mjs',
    'fsd-loops.mjs',
    'fsd-reload.mjs',
    'fsd-pane.mjs',
    'fsd-dialogs.mjs',
    'fsd-fresh.mjs',
    'fsd-qa-guard.mjs',
  ]) {
    assert.equal(existsSync(join(BIN, f)), false, f);
    for (const x of readdirSync(BIN).filter((y) => y !== 'deprecated.test.mjs')) {
      assert.ok(!readFileSync(join(BIN, x), 'utf8').includes(f), `${x} mentions ${f}`);
    }
  }
  for (const f of ['fsd-watch.timer', 'fsd-watch.service', 'fsd-cleanup.timer', 'fsd-cleanup.service']) {
    assert.equal(existsSync(join(TEAM, 'setup', 'systemd', f)), false, f);
  }
  for (const f of ['fsd-issue', 'fsd-wait', 'fsd-watch', 'fsd-usage.mjs', 'fsd-timing.mjs', 'fsd-agent']) {
    assert.doesNotMatch(
      readFileSync(join(BIN, f), 'utf8'),
      /cmd === 'ask'|FSD_WAIT_SECONDS|capture-pane|has-session|api\.anthropic\.com|=== 'fred'/,
      f,
    );
  }
});
test('no command of the team drives tmux: only the test terminal of fsd-qa does', () => {
  for (const f of readdirSync(BIN).filter((x) => !/\.test\.mjs$/.test(x) && x !== 'fsd-qa')) {
    assert.doesNotMatch(
      readFileSync(join(BIN, f), 'utf8'),
      /['"`]tmux['"`]|\btmux (?:-L|has-session|send-keys|capture-pane|new-session|kill|respawn|load-buffer|paste-buffer)|TMUX_PANE|FSD_TMUX_SOCKET/,
      f,
    );
  }
});
test('every command of the team is in the inventory of the SPEC', () => {
  const spec = readFileSync(join(TEAM, '..', 'docs', 'process', 'native-migration', 'SPEC.md'), 'utf8'),
    inv = spec.slice(spec.indexOf('## 2. Inventory'));
  for (const f of readdirSync(BIN).filter((x) => !x.includes('.'))) {
    assert.ok(new RegExp(`\\b${f}\\b`).test(inv), f);
  }
});
