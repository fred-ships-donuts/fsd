import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

// The self-check of the tests in `fsd-step` (docs/spec/step-self-check/flavor.md). Each test name starts with the
// acceptance item it proves.

const repo = join(import.meta.dirname, '..', '..', '..');
const skill = (name: string): string => readFileSync(join(repo, 'src/skills', name, 'SKILL.md'), 'utf8');

describe('Step self-check', () => {
  it('A1 fsd-step checks the tests before it runs fsd check step and commits', () => {
    const text = skill('fsd-step');
    const check = text.indexOf('### Step 5: Check the tests');
    const commit = text.indexOf('### Step 6: Commit after fsd check step');
    assert.ok(check > 0 && check < commit);
    const body = text.slice(check, commit);
    for (const rule of [
      'at least as many tests as before',
      '`SPEC_DEVIATION: <what departs>`',
      'asserts something',
      'not shallow',
      'traces to a Flavor item',
      "name starts with that item's id",
      'a call count or a spy instead of the resulting state',
      'weakening an assertion to pass',
      'a speculative test with no Flavor item',
      'a test of a framework or library',
    ]) {
      assert.ok(body.includes(rule), rule);
    }
  });

  it('A2 fsd-coding points to the self-check of fsd-step', () => {
    assert.match(skill('fsd-coding'), /check the tests as `fsd-step` says in its step "Check the tests"/);
  });
});
