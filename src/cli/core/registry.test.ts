import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { tempEnv, type TempEnv } from '../engine/testkit.js';
import { readRegistry, registryProblem } from './registry.js';
import { verifyPlan } from '../engine/verify.js';
import { Stop } from '../engine/recovery.js';
import { emptyPlan } from '../plan/types.js';
import { scopePaths } from './scope.js';

// installed.json written by an older fsd (#404): its `lang` is read and dropped. A registry that cannot be read, or
// that a newer fsd wrote, stops a run before it is written over (the other entries would be lost).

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

describe('registryProblem', () => {
  const write = (text: string): string => {
    const file = scopePaths('project', t.env).installed;
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, text);
    return file;
  };

  it('accepts a missing file and a schema 1 registry', () => {
    assert.equal(registryProblem('project', t.env), undefined);
    write(JSON.stringify({ schema: 1, skills: {} }));
    assert.equal(registryProblem('project', t.env), undefined);
  });

  it('reports a file that is not JSON, one from a newer fsd and one without skills', () => {
    const file = write('{ not json');
    assert.equal(registryProblem('project', t.env), `${file} is not valid JSON; fix it or remove it by hand`);
    write(JSON.stringify({ schema: 2, skills: {} }));
    assert.equal(
      registryProblem('project', t.env),
      `${file} was written by a newer fsd; update fsd or remove it by hand`,
    );
    write(JSON.stringify({ schema: 1 }));
    assert.match(registryProblem('project', t.env) ?? '', /is not an fsd registry/);
  });

  it('stops the Verify phase of a run, so the registry is never written over', () => {
    write(JSON.stringify({ schema: 2, skills: { other: {} } }));
    mkdirSync(scopePaths('project', t.env).cache, { recursive: true });
    assert.throws(
      () => verifyPlan(emptyPlan('project', t.env), scopePaths('project', t.env)),
      (error: unknown) => error instanceof Stop && error.kind === 'failed' && /newer fsd/.test(error.message),
    );
  });
});
