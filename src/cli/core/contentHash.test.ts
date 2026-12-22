import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { copyFilter } from './catalog.js';
import { contentHash } from './contentHash.js';

// The fingerprint of a skill folder (P3): the catalog folder and its installed copy must agree, or every upgrade would
// take an untouched copy for one the user changed.

let base: string;
beforeEach(() => {
  base = mkdtempSync(join(tmpdir(), 'fsd-hash-'));
});
afterEach(() => rmSync(base, { recursive: true, force: true }));

const skill = (dir: string): void => {
  mkdirSync(join(dir, 'templates'), { recursive: true });
  writeFileSync(join(dir, 'SKILL.md'), '---\nname: x\n---\nbody\n');
  writeFileSync(join(dir, 'templates', 'a.md'), 'a\n');
};

describe('contentHash', () => {
  it('a catalog folder with evals/ and README.md matches its installed copy under the copy filter', () => {
    const source = join(base, 'catalog', 'x');
    skill(source);
    mkdirSync(join(source, 'evals'));
    writeFileSync(join(source, 'evals', 'evals.json'), '{}\n');
    writeFileSync(join(source, 'README.md'), 'authoring notes\n');
    const copy = join(base, 'installed', 'x');
    cpSync(source, copy, { recursive: true, filter: copyFilter });
    assert.equal(contentHash(source, copyFilter), contentHash(copy, copyFilter));
    assert.notEqual(contentHash(source), contentHash(copy));
  });

  it('an edit to the installed copy changes the fingerprint', () => {
    const dir = join(base, 'x');
    skill(dir);
    const before = contentHash(dir, copyFilter);
    writeFileSync(join(dir, 'templates', 'a.md'), 'edited\n');
    assert.notEqual(contentHash(dir, copyFilter), before);
  });
});
