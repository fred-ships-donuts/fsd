// The scenarios of the product skills (src/evals/<skill>/<case>/, the format `claude plugin eval` reads): their shape and the
// project each one builds. No model runs here. Each name starts with the item of bakery/bench/skill-evals/flavor.md it proves.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const EVALS = join(REPO, 'src', 'evals');
const read = (...path) => readFileSync(join(REPO, ...path), 'utf8');
const folders = (dir) =>
  existsSync(dir)
    ? readdirSync(dir, { withFileTypes: true })
        .filter((d) => d.isDirectory())
        .map((d) => d.name)
    : [];
const cases = folders(EVALS)
  .filter((skill) => skill.startsWith('fsd-'))
  .flatMap((skill) => folders(join(EVALS, skill)).map((name) => ({ skill, name, dir: join(EVALS, skill, name) })));
const tagsOf = (one) => /^tags: \[(.*)\]$/m.exec(readFileSync(join(one.dir, 'prompt.md'), 'utf8'))?.[1].split(', ') ?? [];

test('A1 the skills load as one plugin outside the package', () => {
  const plugin = JSON.parse(read('src', '.claude-plugin', 'plugin.json'));
  const pack = JSON.parse(read('package.json'));
  assert.equal(plugin.name, 'fsd');
  assert.equal(plugin.version, pack.version);
  const shipped = pack.files.filter((f) => !f.startsWith('!'));
  assert.ok(!shipped.some((f) => /^(\.|src\/?$|src\/evals|src\/\.claude-plugin)/.test(f)), shipped.join(', '));
});

test('every scenario has a prompt, an expected outcome and graders that can fail', () => {
  assert.ok(cases.length > 0);
  for (const one of cases) {
    const where = `${one.skill}/${one.name}`;
    const prompt = readFileSync(join(one.dir, 'prompt.md'), 'utf8');
    const yaml = readFileSync(join(one.dir, 'case.yaml'), 'utf8');
    assert.ok(prompt.split(/^---$/m)[2]?.trim(), `${where}: no prompt`);
    assert.ok(tagsOf(one).includes(one.skill), `${where}: the tag ${one.skill} is missing`);
    assert.match(yaml, new RegExp(`^name: ${one.name}$`, 'm'));
    assert.match(yaml, /^expected_outcome: \|\n {2}\S/m, where);
    const graders = readdirSync(join(one.dir, 'graders')).map((f) => readFileSync(join(one.dir, 'graders', f), 'utf8'));
    assert.ok(graders.length >= 2, `${where}: fewer than 2 graders`);
    for (const grader of graders) {
      assert.doesNotMatch(grader, /^\w+: *$/m, `${where}: a grader has an empty field`);
      // The text of the loaded skill is in the trace, so a regex over it passes by itself.
      assert.doesNotMatch(grader, /^type: regex$[\s\S]*^target: trace$/m, `${where}: regex over the trace`);
    }
  }
});

test('A3 every world builds its own project', () => {
  const bin = mkdtempSync(join(tmpdir(), 'bin-'));
  const tsx = import.meta.resolve('tsx');
  const cli = join(REPO, 'src', 'cli', 'fsd.ts');
  writeFileSync(join(bin, 'fsd'), `#!/bin/sh\nexec "${process.execPath}" --import "${tsx}" "${cli}" "$@"\n`, { mode: 0o755 });
  const env = { PATH: [bin, dirname(process.execPath), process.env.PATH].join(delimiter), HOME: bin, TMPDIR: tmpdir() };
  const state = () => spawnSync('git', ['status', '--porcelain'], { cwd: REPO, encoding: 'utf8' }).stdout;
  const before = state();
  for (const one of cases) {
    const cwd = mkdtempSync(join(tmpdir(), 'world-'));
    const r = spawnSync(join(one.dir, 'world.sh'), [], { cwd, env, encoding: 'utf8' });
    assert.equal(r.status, 0, `${one.skill}/${one.name}: ${r.stderr}`);
    assert.ok(existsSync(join(cwd, 'src', 'report', 'index.js')), one.name);
    assert.ok(existsSync(join(cwd, 'bakery', 'bench')), one.name);
  }
  assert.equal(state(), before, 'a world wrote in the project');

  const full = mkdtempSync(join(tmpdir(), 'full-'));
  mkdirSync(join(full, 'mine'));
  const refused = spawnSync(join(EVALS, 'world.sh'), ['app'], { cwd: full, env, encoding: 'utf8' });
  assert.equal(refused.status, 1);
  assert.match(refused.stderr, /the folder is not empty/);
  assert.deepEqual(readdirSync(full), ['mine']);
});
