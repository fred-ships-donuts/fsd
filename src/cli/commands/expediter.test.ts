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
      assert.match(
        read(`src/skills/fsd-${stage}/templates/${stage}.md`),
        new RegExp(`run \`fsd approve ${stage} <donut>`),
      );
    }
    for (const hint of [NO_VERDICT, FLAVOR_NOT_APPROVED]) {
      assert.match(hint, /then fsd approve (craving|flavor) <donut>/);
      assert.doesNotMatch(hint, BY_HAND);
    }
    assert.doesNotMatch(read('src/cli/core/takeoutCheck.ts'), /write \*\*Approved\*\*/);
  });
});

describe('fsd-expediter', () => {
  const skill = read('src/skills/fsd-expediter/SKILL.md');
  // The rows of the stage table: `| <n> | <stage> | <closed when> | <runs> |`.
  const rows = skill
    .split('\n')
    .map((line) => /^\| (\d) \| (\w+) \| (.+) \| (.+) \|$/.exec(line))
    .filter((match) => match !== null)
    .map(([, n = '', stage = '', closed = '', runs = '']) => ({ n, stage, closed, runs }));

  it('A12 the expediter runs the first broken stage: the stages in order, each with its gate and its skill', () => {
    assert.deepEqual(
      rows.map((row) => row.stage),
      ['Craving', 'Flavor', 'Rise', 'Prep', 'Fry', 'Taste', 'Takeout'],
    );
    assert.deepEqual(
      rows.map((row) => row.n),
      ['1', '2', '3', '4', '5', '6', '7'],
    );
    for (const stage of ['craving', 'flavor', 'prep']) {
      const row = rows.find((candidate) => candidate.stage.toLowerCase() === stage);
      assert.match(row?.closed ?? '', new RegExp(`\`fsd check ${stage} <donut> --approved\``), stage);
    }
    assert.match(rows[2]!.closed, /`fsd check rise <donut>`/);
    assert.match(rows[4]!.closed, /one task per `### <n>` item/);
    assert.match(rows[5]!.closed, /`fsd check takeout <donut>`/);
    for (const [index, name] of ['craving', 'flavor', 'rise', 'prep', 'fry', 'taste'].entries()) {
      assert.match(rows[index]!.runs, new RegExp(`\`fsd-${name}\``));
    }
    assert.match(skill, /the current stage is the \*\*first row whose condition fails\*\*/);
    assert.match(skill, /a later row is never run while an earlier one is broken/);
    assert.match(skill, /Never probe with `fsd check taste`/);
    // A delivered donut has no bench folder, so the rack is read before row 1, or row 4 would send it back to the Prep.
    const rack = skill.indexOf('when the donut is in `bakery/rack/` or `bakery/fridge/`, the delivery is handed over');
    assert.ok(rack !== -1 && rack < skill.indexOf('| 1 | Craving |'));
    assert.match(skill, /never runs `fsd donut archive`/);
  });
  it('A12 the expediter runs the first broken stage: a declined Craving stops the drive', () => {
    assert.match(
      skill,
      /On `not now` or `do not build`, stop: tell the user the delivery was declined and run no stage\./,
    );
  });
});
