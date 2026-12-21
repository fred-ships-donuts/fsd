import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { parseProofs } from '../core/proofs.js';

// The skills and templates that drive `fsd check` (docs/spec/check/flavor.md, A8). Each test name starts with the
// acceptance item it proves.

const repo = join(import.meta.dirname, '..', '..', '..');
const skill = (name: string, file = 'SKILL.md'): string =>
  readFileSync(join(repo, 'src/skills', name, file === 'SKILL.md' ? file : `templates/${file}`), 'utf8');

describe('fsd check in the chain skills', () => {
  it('A8 the Prep template and example carry a ## Proofs section that fsd check taste reads', () => {
    assert.match(skill('fsd-prep', 'prep.md'), /^## Proofs$/m);
    const example = parseProofs(skill('fsd-prep', 'prep.example.md'));
    assert.deepEqual([...example.runs.keys()], ['unit']);
    assert.deepEqual(
      example.proofs.map((proof) => proof.item),
      ['A1', 'A2'],
    );
    assert.match(skill('fsd-prep'), /## Proofs/);
  });
  it('A8 the Fry skill runs fsd check fry before each commit', () => {
    assert.match(skill('fsd-fry'), /One commit per task\. Before `git commit`, run `fsd check fry/);
  });
  it('A8 the Taste skill runs fsd check taste and then a Verifier, and its template has a Verifier section', () => {
    const text = skill('fsd-taste');
    assert.match(text, /run `fsd check taste <donut>`/);
    assert.match(text, /dispatch a \*\*Verifier\*\*: a fresh sub-agent that did not write the code/);
    assert.ok(text.indexOf('fsd check taste') < text.indexOf('Verifier'));
    assert.match(skill('fsd-taste', 'taste.md'), /^## Verifier$/m);
  });
  it('A8 docs/templates holds the same Prep and Taste templates the skills ship', () => {
    for (const [name, file, doc] of [
      ['fsd-prep', 'prep.md', 'prep.md'],
      ['fsd-prep', 'prep.example.md', 'examples/prep.md'],
      ['fsd-taste', 'taste.md', 'taste.md'],
      ['fsd-taste', 'taste.example.md', 'examples/taste.md'],
    ] as const) {
      assert.equal(readFileSync(join(repo, 'docs/templates', doc), 'utf8'), skill(name, file), doc);
    }
  });
});
