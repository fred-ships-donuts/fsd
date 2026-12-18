// The team on a path with a space and an accent: every module that builds a path from its own file uses fileURLToPath (pathname turns into %20).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, cpSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const BIN = dirname(fileURLToPath(import.meta.url)),
  TEAM = join(BIN, '..');
test('no file of the team builds a path with URL.pathname', () => {
  for (const f of readdirSync(BIN)) {
    if (statSync(join(BIN, f)).isFile() && f !== 'spaces.test.mjs') {
      assert.doesNotMatch(readFileSync(join(BIN, f), 'utf8'), /import\.meta\.url\)\.pathname/, f);
    }
  }
});
test('the commands run from a path with spaces', () => {
  const d = join(mkdtempSync(join(tmpdir(), 'sp-')), 'a café team'),
    st = join(d, 'st ate');
  mkdirSync(st, { recursive: true });
  for (const p of ['bin', 'contracts', 'agents.json', 'redirects.json', 'claude-settings.json', 'common', 'setup']) {
    cpSync(join(TEAM, p), join(d, 'team', p), { recursive: true });
  }
  const run = (c, ...a) =>
    spawnSync(join(d, 'team', 'bin', c), a, {
      encoding: 'utf8',
      env: {
        ...process.env,
        HOME: d,
        FSD_STATE: st,
        FSD_CLAUDE: join(d, 'team', 'setup', 'stub-claude'),
        STUB_CLAUDE_DIR: join(d, 'stub'),
        FSD_AGENT: '',
      },
    });
  for (const [c, ...a] of [
    ['fsd-watch'],
    ['fsd-stats'],
    ['fsd-session', 'status'],
    ['fsd-dispatch', 'status'],
    ['fsd-redirects', '--check'],
    ['fsd-stop', '--relaunch', 'mel'],
  ]) {
    const r = run(c, ...a);
    assert.equal(r.status, 0, c + r.stdout + r.stderr);
  }
});
