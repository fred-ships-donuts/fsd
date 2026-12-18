import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { tempEnv, type TempEnv } from '../engine/testkit.js';
import { readRegistry } from './registry.js';
import { scopePaths } from './scope.js';

// installed.json written by an older fsd (#404): its `lang` is read and dropped.

let t: TempEnv;
beforeEach(() => (t = tempEnv()));
afterEach(() => t.cleanup());

describe('readRegistry', () => {
  it('A2 reads an entry with the old lang field and drops it', () => {
    const file = scopePaths('project', t.env).installed;
    mkdirSync(dirname(file), { recursive: true });
    const entry = { scope: 'project', version: '1.0.0', path: '/x', installedAt: 'a', updatedAt: 'b' };
    writeFileSync(file, JSON.stringify({ schema: 1, skills: { 'fsd-flavor': { ...entry, lang: 'pt-BR' } } }));
    assert.deepEqual(readRegistry('project', t.env), { schema: 1, skills: { 'fsd-flavor': entry } });
  });
});
