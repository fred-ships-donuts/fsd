// The scenarios of the product skills (src/evals/<skill>/<case>/, the format `claude plugin eval` reads): their shape and the
// project each one builds. No model runs here. Each name starts with the item of bakery/bench/skill-evals/flavor.md it proves.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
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
const tagsOf = (one) =>
  /^tags: \[(.*)\]$/m.exec(readFileSync(join(one.dir, 'prompt.md'), 'utf8'))?.[1].split(', ') ?? [];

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

test('A2 each skill has at least 5 scenarios', () => {
  const skills = folders(join(REPO, 'src', 'skills'));
  assert.equal(skills.length, 9);
  for (const skill of skills) {
    const own = cases.filter((one) => one.skill === skill);
    assert.ok(own.length >= 5, `${skill}: ${own.length} scenarios`);
    const outcomes = own.map((one) => readFileSync(join(one.dir, 'case.yaml'), 'utf8'));
    assert.ok(
      outcomes.some((text) => /\bNOT\b/.test(text)),
      `${skill}: no scenario says what must NOT happen`,
    );
    assert.ok(!existsSync(join(REPO, 'src', 'skills', skill, 'evals')), `${skill}: evals/ is back`);
  }
});

test('A4 the scenarios go past the answer', () => {
  for (const skill of ['craving', 'flavor', 'rise', 'prep', 'expediter', 'bakery-donuts'].map(
    (name) => `fsd-${name}`,
  )) {
    assert.ok(
      cases.some((one) => one.skill === skill && tagsOf(one).includes('after-answer')),
      `${skill}: no after-answer scenario`,
    );
  }
});

test('A3 every world builds its own project', async () => {
  const bin = mkdtempSync(join(tmpdir(), 'bin-'));
  const tsx = import.meta.resolve('tsx');
  const cli = join(REPO, 'src', 'cli', 'fsd.ts');
  writeFileSync(join(bin, 'fsd'), `#!/bin/sh\nexec "${process.execPath}" --import "${tsx}" "${cli}" "$@"\n`, {
    mode: 0o755,
  });
  const env = { PATH: [bin, dirname(process.execPath), process.env.PATH].join(delimiter), HOME: bin, TMPDIR: tmpdir() };
  const state = () => spawnSync('git', ['status', '--porcelain'], { cwd: REPO, encoding: 'utf8' }).stdout;
  const before = state();
  // Several at a time: each one starts the CLI many times.
  const left = [...cases];
  const build = async () => {
    for (let one = left.shift(); one; one = left.shift()) {
      const cwd = mkdtempSync(join(tmpdir(), 'world-'));
      const child = spawn(join(one.dir, 'world.sh'), [], { cwd, env, stdio: ['ignore', 'ignore', 'pipe'] });
      let printed = '';
      child.stderr.on('data', (chunk) => (printed += chunk));
      const [status] = await once(child, 'close');
      assert.equal(status, 0, `${one.skill}/${one.name}: ${printed}`);
      assert.ok(existsSync(join(cwd, 'src', 'report', 'index.js')), one.name);
      assert.ok(existsSync(join(cwd, 'bakery')), one.name);
    }
  };
  await Promise.all(Array.from({ length: 6 }, build));
  assert.equal(state(), before, 'a world wrote in the project');

  const full = mkdtempSync(join(tmpdir(), 'full-'));
  mkdirSync(join(full, 'mine'));
  const refused = spawnSync(join(EVALS, 'world.sh'), ['app'], { cwd: full, env, encoding: 'utf8' });
  assert.equal(refused.status, 1);
  assert.match(refused.stderr, /the folder is not empty/);
  assert.deepEqual(readdirSync(full), ['mine']);
});

test('A12 the Craving has no fixed number of lines', () => {
  const skill = read('src', 'skills', 'fsd-craving', 'SKILL.md');
  for (const [name, copy] of [
    ['craving.md', 'craving.md'],
    ['craving.example.md', join('examples', 'craving.md')],
  ]) {
    const template = read('src', 'skills', 'fsd-craving', 'templates', name);
    assert.doesNotMatch(template, /size limit|\b\d+ lines\b/i, name);
    assert.equal(read('docs', 'templates', copy), template, `docs/templates/${copy} differs`);
  }
  assert.doesNotMatch(skill, /size limit|\b\d+ lines\b|line count/i);
  assert.match(skill, /you may mention once, in a sentence, that they could be two donuts; it is only a suggestion/);
  assert.match(skill, /keeping them together is a fine answer/);
});
