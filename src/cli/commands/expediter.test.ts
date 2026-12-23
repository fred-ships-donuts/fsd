import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { NO_VERDICT } from '../core/cravingCheck.js';
import { FLAVOR_NOT_APPROVED } from '../core/prepCheck.js';

// The skills of the chain and the approval through the CLI (bakery/kitchen/expediter/flavor.md). Each test name starts
// with the acceptance item it proves.

const repo = join(import.meta.dirname, '..', '..', '..');
const read = (rel: string): string => readFileSync(join(repo, rel), 'utf8');

// An instruction to write the approval line by hand: "write `**Approved**…", "add under the header block: `**Verdict**…".
const BY_HAND = /(write|add)[^.`]*`?\*\*(Approved|Verdict)\*\*:? </i;

describe('the approval through the CLI', () => {
  it('A13 the stage skills approve through the CLI: skills, templates and gate hints', () => {
    const files = [
      ...['craving', 'flavor', 'prep', 'rise'].map((stage) => `src/skills/fsd-${stage}/SKILL.md`),
      ...['craving', 'flavor', 'prep'].flatMap((stage) => [
        `src/skills/fsd-${stage}/templates/${stage}.md`,
        `docs/templates/${stage}.md`,
      ]),
    ];
    for (const file of files) {
      assert.doesNotMatch(read(file), BY_HAND, file);
    }
    for (const stage of ['craving', 'flavor', 'prep']) {
      assert.match(read(`src/skills/fsd-${stage}/SKILL.md`), new RegExp(`run \`fsd approve ${stage} <donut>`), stage);
      assert.match(read(`src/skills/fsd-${stage}/templates/${stage}.md`), new RegExp(`run \`fsd approve ${stage} <donut>`));
    }
    for (const hint of [NO_VERDICT, FLAVOR_NOT_APPROVED]) {
      assert.match(hint, /then fsd approve (craving|flavor) <donut>/);
      assert.doesNotMatch(hint, BY_HAND);
    }
    assert.doesNotMatch(read('src/cli/core/takeoutCheck.ts'), /write \*\*Approved\*\*/);
  });
});
