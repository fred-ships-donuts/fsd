import assert from 'node:assert/strict';
import {
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, it } from 'node:test';
import type { Io } from '../commands/io.js';
import { installSkillsCommand, removeSkillsCommand } from '../commands/skills.js';
import { updateSkillsCommand } from '../commands/update.js';
import { listSkills } from '../core/catalog.js';
import { RULE_FILE } from '../core/rule.js';
import { realOps } from '../engine/ops.js';
import { opsFailing, tempEnv, type TempEnv } from '../engine/testkit.js';

// The rule that comes with the skills (bakery/bench/the-user-owns-versioning/flavor.md A5 and A10).

const TEXT = 'Never do versioning (git) on your own. The user decides.\n';
const KEPT = `rule kept: ${RULE_FILE} was changed`;
const [first, second] = listSkills().map((skill) => skill.name) as [string, string];

let t: TempEnv;
let out: string[];
let err: string[];
const io: Io = { out: (line) => out.push(line), err: (line) => err.push(line) };
const rule = (root = t.env.cwd): string => join(root, RULE_FILE);
const install = (...names: string[]) => installSkillsCommand(names, { io, env: t.env });
const remove = (...names: string[]) => removeSkillsCommand(names, { io, env: t.env });
const update = () => updateSkillsCommand(undefined, { io, env: t.env });

function write(path: string, text: string): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
}

// Every file and link under `dir`, relative to it.
const tree = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true })
    .flatMap((entry) =>
      entry.isDirectory() ? tree(join(dir, entry.name)).map((rel) => `${entry.name}/${rel}`) : [entry.name],
    )
    .sort();

beforeEach(() => {
  t = tempEnv();
  out = [];
  err = [];
});
afterEach(() => t.cleanup());

describe('the rule', () => {
  it('A5 the rule is installed as a rule', async () => {
    assert.equal(await install(first, second), 0);
    assert.equal(readFileSync(rule(), 'utf8'), TEXT);
    for (const { dir } of listSkills()) {
      for (const file of tree(dir)) {
        assert.ok(!readFileSync(join(dir, file), 'utf8').includes(TEXT.trim()), `${dir}/${file}`);
      }
    }

    // Everything up to date and the rule gone: the update puts it back.
    rmSync(rule());
    assert.equal(await update(), 0);
    assert.equal(readFileSync(rule(), 'utf8'), TEXT);

    assert.equal(await remove(first), 0);
    assert.ok(existsSync(rule()), 'one skill is still installed');
    assert.equal(await remove(second), 0);
    assert.ok(!existsSync(rule()));
    assert.ok(!out.includes(KEPT));
  });

  it('A5 a rule the user edited stays as it is', async () => {
    await install(first);
    write(rule(), 'mine\n');
    for (const run of [() => install(first), update, () => remove(first)]) {
      out = [];
      assert.equal(await run(), 0);
      assert.equal(readFileSync(rule(), 'utf8'), 'mine\n');
      assert.deepEqual(
        out.filter((line) => line === KEPT),
        [KEPT],
      );
    }
  });

  it('a file or a link that was there before is the user’s', async () => {
    write(rule(), 'mine\n');
    assert.equal(await install(first), 0);
    assert.equal(readFileSync(rule(), 'utf8'), 'mine\n');
    assert.ok(out.includes(KEPT));

    rmSync(rule());
    const target = join(t.base, 'elsewhere.md');
    writeFileSync(target, TEXT);
    symlinkSync(target, rule());
    assert.equal(await update(), 0);
    assert.equal(await remove(first), 0);
    assert.ok(lstatSync(rule()).isSymbolicLink());
    assert.equal(readFileSync(target, 'utf8'), TEXT);
  });

  it('the global scope has its own rule', async () => {
    assert.equal(await installSkillsCommand([first], { io, env: t.env, global: true }), 0);
    assert.equal(readFileSync(rule(t.env.home), 'utf8'), TEXT);
    assert.ok(!existsSync(rule()));
    assert.equal(await removeSkillsCommand([first], { io, env: t.env, global: true }), 0);
    assert.ok(!existsSync(rule(t.env.home)));
  });

  it('no skill installed, no rule', async () => {
    assert.equal(await update(), 0);
    write(join(t.env.cwd, '.claude/skills', first, 'SKILL.md'), 'mine');
    assert.equal(await install(first), 1);
    assert.ok(!existsSync(rule()));
  });

  it('a run that fails leaves the rule as it was', async () => {
    const failing = { io, env: t.env, run: { ops: opsFailing('writeJson') } };
    assert.equal(await installSkillsCommand([first], failing), 1);
    assert.ok(!existsSync(join(t.env.cwd, '.claude')));

    await install(first);
    // Fails after the rule was moved away, when the registry is written.
    let moved = false;
    const ops = {
      ...realOps,
      move: (from: string, to: string) => {
        moved ||= from === rule();
        realOps.move(from, to);
      },
      writeJson: (file: string, data: unknown) => {
        if (file.endsWith('installed.json')) {
          throw new Error('boom');
        }
        realOps.writeJson(file, data);
      },
    };
    assert.equal(await removeSkillsCommand([first], { io, env: t.env, run: { ops } }), 1);
    assert.ok(moved);
    assert.equal(readFileSync(rule(), 'utf8'), TEXT);
  });

  it('A10 the installation leaves other files alone', async () => {
    const mine: Record<string, string> = {
      '.gitignore': 'node_modules/\n.fsd/cache/\n',
      'CLAUDE.md': 'notes\n',
      '.claude/settings.json': '{}\n',
      '.claude/rules/other.md': 'other\n',
      'src/a.js': 'a\n',
    };
    for (const [rel, text] of Object.entries(mine)) {
      write(join(t.env.cwd, rel), text);
    }
    const ours = /^(\.fsd\/|bakery\/|\.claude\/skills\/|\.claude\/rules\/versioning\.md$)/;
    const check = (): void => {
      assert.deepEqual(
        tree(t.env.cwd).filter((rel) => !ours.test(rel)),
        Object.keys(mine).sort(),
      );
      for (const [rel, text] of Object.entries(mine)) {
        assert.equal(readFileSync(join(t.env.cwd, rel), 'utf8'), text);
      }
      assert.deepEqual(tree(t.env.home), []);
    };
    assert.equal(await install(), 0);
    check();
    assert.equal(await update(), 0);
    check();
    assert.equal(await remove(...listSkills().map((skill) => skill.name)), 0);
    check();
  });
});
