import assert from 'node:assert/strict';
import { mkdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { planUninstall } from '../plan/uninstall.js';
import { tempEnv, type TempEnv } from '../engine/testkit.js';
import { defaultSkillPath } from './claudeLink.js';
import { isInside } from './fs.js';
import { scopePaths } from './scope.js';

// A tampered installed.json must not make fsd touch a folder outside the skill's own folder.

let t: TempEnv;
beforeEach(() => (t = tempEnv()));
afterEach(() => t.cleanup());

const register = (path: string): void => {
  const file = scopePaths('project', t.env).installed;
  mkdirSync(dirname(file), { recursive: true });
  const entry = { scope: 'project', version: '1.0.0', path, installedAt: 'a', updatedAt: 'b' };
  writeFileSync(file, JSON.stringify({ schema: 1, skills: { 'fsd-flavor': entry } }));
};

describe('isInside', () => {
  it('refuses a path that climbs out with ..', () => {
    const root = scopePaths('project', t.env).skills;
    assert.equal(isInside(root, join(root, 'fsd-flavor')), true);
    assert.equal(isInside(root, join(root, '..', '..', 'outside')), false);
  });

  it('refuses a path that leaves through a symbolic link', () => {
    const root = scopePaths('project', t.env).skills;
    const outside = join(t.env.cwd, 'outside');
    mkdirSync(root, { recursive: true });
    mkdirSync(outside);
    symlinkSync(outside, join(root, 'jump'));
    assert.equal(isInside(root, join(root, 'jump', 'victim')), false);
  });
});

describe('planUninstall with a tampered registry', () => {
  it('removes nothing when the recorded path is not the skill folder', () => {
    register(join(scopePaths('project', t.env).skills, '..', '..', 'victim'));
    const plan = planUninstall('project', ['fsd-flavor'], t.env);
    assert.equal(plan.items.length, 0);
    assert.match(plan.errors[0] ?? '', /not at its own folder; nothing removed/);
  });

  it('removes the skill folder when the recorded path is the default one', () => {
    register(defaultSkillPath('project', 'fsd-flavor', t.env));
    const plan = planUninstall('project', ['fsd-flavor'], t.env);
    assert.deepEqual(plan.errors, []);
    assert.equal(plan.items.length, 1);
  });
});
