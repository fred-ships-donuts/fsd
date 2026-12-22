import assert from 'node:assert/strict';
import { existsSync, lstatSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { listSkills } from '../core/catalog.js';
import { tempEnv, type TempEnv } from '../engine/testkit.js';
import type { Io } from './io.js';
import { installSkillsCommand, listSkillsCommand, removeSkillsCommand } from './skills.js';

// `fsd install skill`, `fsd list skill` and `fsd remove skill`: the wizard's install and remove without a TTY.

let t: TempEnv;
let out: string[];
let err: string[];
const io: Io = { out: (line) => out.push(line), err: (line) => err.push(line) };
const name = listSkills()[0]!.name;
const skillDir = () => join(t.env.cwd, '.fsd', 'skills', name);
const listed = () => {
  out = [];
  listSkillsCommand({ io, env: t.env, json: true });
  return (JSON.parse(out[0] ?? '{}') as { skills: Array<{ name: string; project: string; global: string }> }).skills;
};

beforeEach(() => {
  t = tempEnv();
  out = [];
  err = [];
});
afterEach(() => t.cleanup());

describe('fsd install, list and remove skill', () => {
  it('install skill <name> installs it in the project with the base structure and the link', async () => {
    assert.equal(await installSkillsCommand([name], { io, env: t.env }), 0);
    assert.ok(existsSync(join(skillDir(), 'SKILL.md')));
    assert.ok(lstatSync(join(t.env.cwd, '.claude', 'skills', name)).isSymbolicLink());
    assert.ok(existsSync(join(t.env.cwd, 'bakery', 'kitchen')));
    const registry = JSON.parse(readFileSync(join(t.env.cwd, '.fsd', 'installed.json'), 'utf8')) as {
      skills: Record<string, unknown>;
    };
    assert.ok(registry.skills[name]);
    assert.equal(listed().find((row) => row.name === name)?.project, 'up to date');
  });

  it('install skill with no name installs every skill of the catalog', async () => {
    assert.equal(await installSkillsCommand([], { io, env: t.env }), 0);
    assert.ok(listed().every((row) => row.project === 'up to date'));
  });

  it('install skill refuses a name that is not in the catalog, and writes nothing', async () => {
    assert.equal(await installSkillsCommand(['no-such-skill'], { io, env: t.env }), 1);
    assert.deepEqual(err, ['skill no-such-skill not found in catalog (run: fsd list skill)']);
    assert.ok(!existsSync(join(t.env.cwd, '.fsd')));
  });

  it('remove skill removes the folder, the link and the entry', async () => {
    await installSkillsCommand([name], { io, env: t.env });
    assert.equal(await removeSkillsCommand([name], { io, env: t.env }), 0);
    assert.ok(!existsSync(skillDir()));
    assert.ok(!existsSync(join(t.env.cwd, '.claude', 'skills', name)));
    assert.equal(listed().find((row) => row.name === name)?.project, 'not installed');
  });

  it('remove skill of a skill that is not installed exits 1 with the reason', async () => {
    assert.equal(await removeSkillsCommand([name], { io, env: t.env }), 1);
    assert.deepEqual(err, [`skill ${name} is not installed`]);
  });

  it('install skill --global writes in the home, not in the project', async () => {
    assert.equal(await installSkillsCommand([name], { io, env: t.env, global: true }), 0);
    assert.ok(existsSync(join(t.env.home, '.fsd', 'skills', name, 'SKILL.md')));
    assert.ok(!existsSync(skillDir()));
    assert.equal(listed().find((row) => row.name === name)?.global, 'up to date');
  });
});
