import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const TEAM = join(dirname(fileURLToPath(import.meta.url)), '..');
const json = (p) => JSON.parse(readFileSync(join(TEAM, p), 'utf8'));
const settingsFiles = [
  'claude-settings.json',
  ...readdirSync(join(TEAM, 'agents'))
    .flatMap((a) => ['settings.json', 'settings.session.json'].map((f) => `agents/${a}/claude/${f}`))
    .filter((p) => existsSync(join(TEAM, p))),
];
const READ_ONLY = /^Bash\((grep|egrep|rg|cat|ls|find|head|tail|sed|fsd-map)([ :*)]|$)/;

test('no deny rule blocks the whole read command (the refusal applies only to the path)', () => {
  for (const f of settingsFiles) {
    for (const rule of json(f).permissions?.deny ?? []) {
      assert.doesNotMatch(rule, READ_ONLY, `${f}: ${rule}`);
    }
  }
});

test('the deny Read(...) rules cover other agents folders and secrets, not the repository or the worktree', () => {
  for (const f of settingsFiles) {
    for (const rule of json(f).permissions?.deny ?? []) {
      const m = /^Read\((.*)\)$/.exec(rule);
      if (!m) {
        continue;
      }
      assert.doesNotMatch(m[1], /(^|\/)(wt|repo)(\/|\*|$)|^\*\*?$|^\.\//, `${f}: ${rule}`);
    }
  }
});

test('the way out of a Bash refusal is in team.md and in redirects.json', () => {
  for (const f of ['common/team.md']) {
    const t = readFileSync(join(TEAM, f), 'utf8');
    assert.match(t, /Bash read-only search refused/, f);
    assert.match(t, /full literal path/, f);
    assert.doesNotMatch(t, /use the Grep tools?/, f);
  }
  assert.match(readFileSync(join(TEAM, 'redirects.json'), 'utf8'), /"id": "bash-read-refused"/);
  assert.match(readFileSync(join(TEAM, 'common', 'redirects.md'), 'utf8'), /Bash read-only search refused/);
});
