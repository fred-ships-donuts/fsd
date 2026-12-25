// team/setup/check-skill-versions: a changed skill gets one version step, and a major only with the author's line.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), '..', 'setup', 'check-skill-versions');

// A repository whose branch `base` has the skill `one` at a version.
function repo(version) {
  const cwd = mkdtempSync(join(tmpdir(), 'ver-'));
  const git = (...args) => {
    const r = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', ...args], {
      cwd,
    });
    assert.equal(r.status, 0, String(r.stderr));
  };
  const write = (skill, file, text) => {
    mkdirSync(dirname(join(cwd, 'src', 'skills', skill, file)), { recursive: true });
    writeFileSync(join(cwd, 'src', 'skills', skill, file), text);
  };
  const skill = (name, v, body) =>
    write(name, 'SKILL.md', `---\nname: ${name}\nmetadata:\n  version: ${v}\n---\n\n${body}\n`);
  git('init', '-q', '-b', 'base');
  skill('one', version, 'old');
  git('add', '-A');
  git('commit', '-qm', 'base');
  git('checkout', '-qb', 'work');
  const check = (base = 'base') => {
    const r = spawnSync(SCRIPT, [base], { cwd, encoding: 'utf8' });
    return [r.status, (r.stdout || r.stderr).trim()];
  };
  return { git, write, skill, check };
}

test('A8 versions grow soberly', () => {
  const alpha = repo('1.0.0-alpha.4');
  assert.deepEqual(alpha.check(), [0, 'skill versions: ok']);
  alpha.write('one', 'evals/case/prompt.md', 'x');
  alpha.write('one', 'README.md', 'x');
  assert.deepEqual(alpha.check(), [0, 'skill versions: ok'], 'files that do not ship ask for no version');
  alpha.write('one', 'templates/one.md', 'new');
  assert.deepEqual(alpha.check(), [1, 'one: changed, still 1.0.0-alpha.4']);
  alpha.skill('one', '1.0.0-alpha.6', 'new');
  assert.deepEqual(alpha.check(), [1, 'one: 1.0.0-alpha.4 -> 1.0.0-alpha.6 skips a version']);
  alpha.skill('one', '1.0.0-alpha.5', 'new');
  alpha.skill('two', '3.1.4', 'a new skill');
  assert.deepEqual(alpha.check(), [0, 'skill versions: ok']);
  alpha.git('add', '-A');
  alpha.git('commit', '-qm', 'feat: one');
  assert.deepEqual(alpha.check(), [0, 'skill versions: ok'], 'committed or not');

  const stable = repo('1.2.0');
  for (const [to, result] of [
    ['1.2.1', [0, 'skill versions: ok']],
    ['1.3.0', [0, 'skill versions: ok']],
    ['1.4.0', [1, 'one: 1.2.0 -> 1.4.0 skips a version']],
    ['1.1.9', [1, 'one: 1.2.0 -> 1.1.9 skips a version']],
    ['2.0.0', [1, 'one: major needs the author']],
  ]) {
    stable.skill('one', to, 'new');
    assert.deepEqual(stable.check(), result, to);
  }
  stable.git('add', '-A');
  stable.git('commit', '-qm', 'feat!: one\n\nMajor-approved: one');
  assert.deepEqual(stable.check(), [0, 'skill versions: ok']);
  assert.equal(stable.check('nowhere')[0], 2);
});
