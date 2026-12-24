import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { approvalSha } from '../core/approval.js';
import { riseProblems } from '../core/riseCheck.js';
import { prepProblems } from '../core/prepCheck.js';
import { takeoutProblems } from '../core/takeoutCheck.js';
import { tempEnv, type TempEnv, writeProjectFile } from '../engine/testkit.js';
import { approveCommand, BAD_WHY, BAD_WORDS, NO_VERDICT_FLAGS, BAD_VERDICT } from './approve.js';
import { checkCravingCommand, checkFlavorCommand, checkPrepCommand } from './check.js';
import type { Io } from './io.js';

// `fsd approve` and `fsd check <stage> --approved` (bakery/kitchen/expediter/flavor.md). Each test name starts with the
// acceptance item it proves.

const repo = join(import.meta.dirname, '..', '..', '..');
// A Flavor that passes its check, with its approval line taken out.
const FLAVOR = readFileSync(join(repo, 'docs/templates/examples/flavor.md'), 'utf8').replace(
  /\n\*\*Approved\*\*.*\n/,
  '',
);
const CRAVING = readFileSync(join(repo, 'docs/templates/examples/craving.md'), 'utf8').replace(
  /\n\*\*Verdict\*\*.*\n/,
  '',
);
// A Prep as `fsd donut new` writes it (frontmatter and title, no header lines), then the example's sections.
const PREP =
  '---\ntitle: x\nstatus: in_progress\ncreatedAt: 2026-12-22T00:00:00.000Z\nupdatedAt: 2026-12-22T00:00:00.000Z\n---\n\n# Prep (PLAN): x\n\n' +
  readFileSync(join(repo, 'docs/templates/examples/prep.md'), 'utf8').replace(
    /^[\s\S]*?\n## Delivery order/,
    '## Delivery order',
  );
const NOW = new Date(2026, 11, 22, 10);
const FLAVOR_REL = 'bakery/bench/x/flavor.md';

let t: TempEnv;
let out: string[];
let err: string[];
const io: Io = { out: (line) => out.push(line), err: (line) => err.push(line) };
const write = (rel: string, text: string): void => writeProjectFile(t.env.cwd, rel, text);
const read = (rel: string): string => readFileSync(join(t.env.cwd, rel), 'utf8');
const approve = (user: string | undefined, stage: 'craving' | 'flavor' | 'prep' = 'flavor', more = {}) =>
  approveCommand(stage, 'x', { ...(user === undefined ? {} : { user }), ...more }, { io, env: t.env, now: NOW });
const checkFlavor = (approved: boolean) => checkFlavorCommand('x', { io, env: t.env, approved });

beforeEach(() => {
  t = tempEnv();
  out = [];
  err = [];
  write(FLAVOR_REL, FLAVOR);
});
afterEach(() => t.cleanup());

describe('fsd approve flavor', () => {
  it('A1 approve writes the line with its sha under the header block', async () => {
    assert.equal(await approve('looks right'), 0);
    const text = read(FLAVOR_REL);
    const sha = approvalSha(text);
    assert.deepEqual(out, [`flavor approved: sha ${sha}`]);
    const lines = text.split('\n');
    const at = lines.findIndex((line) => line.startsWith('**Approved**'));
    assert.equal(lines[at], `**Approved**: 2026-12-22 - user: "looks right" - sha: ${sha}`);
    assert.match(lines[at - 2] ?? '', /^- Source: /);
    assert.equal(lines[at - 1], '');
    assert.equal(lines[at + 1], '');
  });
  it('A1 approve writes the line with its sha once, replacing the one already there', async () => {
    await approve('first words');
    write(FLAVOR_REL, read(FLAVOR_REL).replace('## Behavior', '## Behavior\n\nOne more line.'));
    assert.equal(await approve('second words'), 0);
    const text = read(FLAVOR_REL);
    assert.equal(text.match(/^\*\*Approved\*\*/gm)?.length, 1);
    assert.match(text, /user: "second words" - sha: [0-9a-f]{12}$/m);
    assert.equal(
      text.replace(/\n\*\*Approved\*\*.*\n/, ''),
      FLAVOR.replace('## Behavior', '## Behavior\n\nOne more line.'),
    );
  });
  for (const words of [undefined, 'ok', 'say "yes"', 'say “yes”', 'two\nlines']) {
    it(`A3 approve needs the user's words: ${JSON.stringify(words)}`, async () => {
      assert.equal(await approve(words), 1);
      assert.deepEqual(err, [BAD_WORDS]);
      assert.equal(read(FLAVOR_REL), FLAVOR);
    });
  }
});

describe('fsd check flavor --approved', () => {
  it('A5 check with approved passes on the approved text', async () => {
    await approve('looks right');
    out = [];
    assert.equal(checkFlavor(true), 0);
    assert.deepEqual(out, ['flavor check: ok']);
  });
  it('A6 check with approved refuses a changed document', async () => {
    await approve('looks right');
    const old = approvalSha(read(FLAVOR_REL));
    write(FLAVOR_REL, read(FLAVOR_REL).replace('one row per report line', 'one row per line'));
    const now = approvalSha(read(FLAVOR_REL));
    assert.notEqual(old, now);
    assert.equal(checkFlavor(true), 1);
    assert.deepEqual(err, [
      `flavor.md: changed after approval, sha ${old} now ${now} (run: present it again, then fsd approve flavor x)`,
      'flavor check: 1 problem(s)',
    ]);
  });
  it('A6 check with approved refuses a document with no approval, or an approval with no sha', async () => {
    assert.equal(checkFlavor(true), 1);
    assert.equal(err[0], 'flavor.md: not approved (run: present it, then fsd approve flavor x --user "<their words>")');
    err = [];
    write(FLAVOR_REL, FLAVOR.replace('\n## Behavior', '\n**Approved**: 2026-12-20 - user: "go ahead"\n\n## Behavior'));
    assert.equal(checkFlavor(true), 1);
    assert.equal(err[0], 'flavor.md: the approval has no sha (run: fsd approve flavor x --user "<their words>")');
  });
  it('A7 check without approved is unchanged', async () => {
    assert.equal(checkFlavor(false), 0);
    assert.deepEqual(out, ['flavor check: ok']);
  });
});

describe('fsd approve craving and prep', () => {
  it('A2 approve refuses a document that fails its check', async () => {
    const broken = FLAVOR.replace('## Inputs', '## Entradas');
    write(FLAVOR_REL, broken);
    assert.equal(await approve('looks right'), 1);
    assert.deepEqual(err, ['flavor.md: missing section: ## Inputs', 'flavor not approved: fix the problems first']);
    assert.equal(read(FLAVOR_REL), broken);
  });
  it('A4 approve craving writes the verdict', async () => {
    write('bakery/bench/x/craving.md', CRAVING);
    assert.equal(await approve('go', 'craving', { verdict: 'bake', why: 'worth it' }), 1);
    assert.deepEqual(err, [BAD_WORDS]);
    err = [];
    assert.equal(await approve('go on', 'craving', { verdict: 'bake', why: 'worth it' }), 0);
    const text = read('bakery/bench/x/craving.md');
    assert.match(
      text,
      new RegExp(`^\\*\\*Verdict\\*\\*: bake - worth it - user: "go on" - sha: ${approvalSha(text)}$`, 'm'),
    );
    assert.equal(checkCravingCommand('x', { io, env: t.env, approved: true }), 0);
  });
  it('A4 approve craving writes the verdict: a declined one, with Success None - declined', async () => {
    const declined = CRAVING.replace(
      /## Success\n[\s\S]*?\n## Out of scope/,
      '## Success\n\nNone - declined\n\n## Out of scope',
    );
    write('bakery/bench/x/craving.md', declined);
    assert.equal(await approve('not this month', 'craving', { verdict: 'not now', why: 'other work first' }), 0);
    assert.match(
      read('bakery/fridge/x/craving.md'),
      /^\*\*Verdict\*\*: not now - other work first - user: "not this month" - sha: /m,
    );
    assert.equal(checkCravingCommand('x', { io, env: t.env, approved: true }), 0);
  });
  it('A4 approve craving without --verdict or --why is refused', async () => {
    write('bakery/bench/x/craving.md', CRAVING);
    for (const more of [{ why: 'worth it' }, { verdict: 'bake' }]) {
      err = [];
      assert.equal(await approve('go on', 'craving', more), 1);
      assert.deepEqual(err, [NO_VERDICT_FLAGS]);
    }
    err = [];
    assert.equal(await approve('go on', 'craving', { verdict: 'maybe', why: 'worth it' }), 1);
    assert.deepEqual(err, [BAD_VERDICT]);
    err = [];
    assert.equal(await approve('go on', 'craving', { verdict: 'bake', why: 'a\nb' }), 1);
    assert.deepEqual(err, [BAD_WHY]);
    assert.equal(read('bakery/bench/x/craving.md'), CRAVING);
  });
  it('A1 approve writes the line with its sha under the title of a Prep, the donut.yaml kept', async () => {
    await approve('looks right');
    write('bakery/bench/x/prep.md', PREP);
    const meta = read('bakery/bench/x/donut.yaml');
    assert.equal(await approve('build it', 'prep'), 0);
    const text = read('bakery/bench/x/prep.md');
    assert.equal(read('bakery/bench/x/donut.yaml'), meta);
    assert.match(
      text,
      new RegExp(
        `# Prep \\(PLAN\\): x\n\n\\*\\*Approved\\*\\*: 2026-12-22 - user: "build it" - sha: ${approvalSha(text)}\n\n## Delivery order`,
      ),
    );
    out = [];
    assert.equal(checkPrepCommand('x', { io, env: t.env, approved: true }), 0);
    assert.deepEqual(out, ['prep check: ok']);
  });
  it('A1 approve writes the line with its sha again on a Prep changed after approval', async () => {
    await approve('looks right');
    write('bakery/bench/x/prep.md', PREP);
    await approve('build it', 'prep');
    write('bakery/bench/x/prep.md', read('bakery/bench/x/prep.md').replace('Other formats.', 'Other formats and XML.'));
    assert.equal(checkPrepCommand('x', { io, env: t.env, approved: true }), 1);
    assert.match(err[0] ?? '', /^prep\.md: changed after approval/);
    assert.equal(await approve('build it now', 'prep'), 0);
    assert.equal(checkPrepCommand('x', { io, env: t.env, approved: true }), 0);
  });
});

describe('the downstream gates and the sha', () => {
  const RISE = readFileSync(join(repo, 'docs/templates/examples/rise.md'), 'utf8');
  const UNHASHED = FLAVOR.replace('\n## Behavior', '\n**Approved**: 2026-12-20 - user: "go ahead"\n\n## Behavior');
  const changed = async (): Promise<{ text: string; old: string; now: string }> => {
    await approve('looks right');
    const old = approvalSha(read(FLAVOR_REL));
    const text = read(FLAVOR_REL).replace('one row per report line', 'one row per line');
    return { text, old, now: approvalSha(text) };
  };

  it('A8 approvals of before still count downstream', async () => {
    assert.deepEqual(riseProblems(RISE, UNHASHED, 'x'), []);
    assert.deepEqual(prepProblems(PREP, UNHASHED, 'x'), []);
  });
  it('A9 downstream gates refuse a changed approved document: rise and prep', async () => {
    const { text, old, now } = await changed();
    const message = `changed after approval, sha ${old} now ${now} (run: present it again, then fsd approve flavor x)`;
    for (const problems of [riseProblems(RISE, text, 'x'), prepProblems(PREP, text, 'x')]) {
      assert.deepEqual(problems, [{ file: 'flavor.md', message, warning: false }]);
    }
    write(FLAVOR_REL, text);
    write('bakery/bench/x/prep.md', PREP);
    assert.equal(checkPrepCommand('x', { io, env: t.env }), 1);
    assert.equal(err[0], `flavor.md: ${message}`);
  });
  it('A9 downstream gates refuse a changed approved document: takeout, and an approval with no sha', async () => {
    const { text, old, now } = await changed();
    const files = { flavor: text, plan: PREP, proofs: '', taste: '' };
    const git = { lastCode: null, dirty: [], resolve: () => null };
    const found = takeoutProblems('x', files, git).filter((problem) => /approv/.test(problem.message));
    assert.deepEqual(found, [
      {
        file: 'flavor.md',
        message: `changed after approval, sha ${old} now ${now} (run: present it again, then fsd approve flavor x)`,
      },
      {
        file: 'prep.md',
        message: 'not approved (run: present it, then fsd approve prep x --user "<their words>")',
      },
    ]);
    const unhashed = takeoutProblems('x', { ...files, flavor: UNHASHED }, git).find((p) => p.file === 'flavor.md');
    assert.equal(unhashed?.message, 'the approval has no sha (run: fsd approve flavor x --user "<their words>")');
  });
});

describe('the Prep starts the execution', () => {
  it('A3 approving the Prep starts the execution', async () => {
    write('bakery/bench/x/donut.yaml', 'title: x\nstatus: planning\n# kept\n');
    await approve('looks right');
    write('bakery/bench/x/prep.md', PREP.replace(/^---[\s\S]*?---\n\n/, ''));
    assert.equal(await approve('build it', 'prep'), 0);
    const meta = read('bakery/bench/x/donut.yaml');
    assert.match(meta, /^title: x\nstatus: in_progress\nupdatedAt: 2026-12-22T\d\d:00:00\.000Z\n/);
    assert.match(meta, /\n# kept\n/);
    assert.match(read('bakery/bench/x/prep.md'), /\*\*Approved\*\*: 2026-12-22 - user: "build it" - sha: /);
  });
  it('A3 approving the Prep starts the execution: a donut already in_progress is left as it is', async () => {
    write('bakery/bench/x/donut.yaml', 'title: x\nstatus: in_progress\n');
    await approve('looks right');
    write('bakery/bench/x/prep.md', PREP.replace(/^---[\s\S]*?---\n\n/, ''));
    assert.equal(await approve('build it', 'prep'), 0);
    assert.equal(read('bakery/bench/x/donut.yaml'), 'title: x\nstatus: in_progress\n');
  });
  it('A3 approving the Prep starts the execution: a refused Prep leaves the donut planning', async () => {
    write('bakery/bench/x/donut.yaml', 'title: x\nstatus: planning\n');
    write('bakery/bench/x/prep.md', PREP.replace(/^---[\s\S]*?---\n\n/, ''));
    assert.equal(await approve('build it', 'prep'), 1);
    assert.equal(read('bakery/bench/x/donut.yaml'), 'title: x\nstatus: planning\n');
  });
});

describe('the optional donut', () => {
  const flavorOf = (typed: string | undefined) => checkFlavorCommand(typed, { io, env: t.env });

  it('A10 the donut is optional with one in progress', async () => {
    write('bakery/kitchen/rules.md', 'loose file, not a donut\n');
    assert.equal(flavorOf(undefined), 0);
    assert.deepEqual(out, ['flavor check: ok']);
    assert.equal(await approveCommand('flavor', undefined, { user: 'looks right' }, { io, env: t.env, now: NOW }), 0);
    assert.match(read(FLAVOR_REL), /user: "looks right" - sha: /);
  });
  it('A10 the donut is optional with one in progress: a declined Craving and a donut in the rack do not count', async () => {
    write('bakery/fridge/y/donut.yaml', 'title: y\nstatus: declined\n');
    write(
      'bakery/fridge/y/craving.md',
      CRAVING.replace('\n## Problem', '\n**Verdict**: not now - later - user: "not now"\n\n## Problem'),
    );
    write('bakery/rack/z/craving.md', CRAVING);
    write('bakery/rack/z/prep.md', PREP);
    assert.equal(flavorOf(undefined), 0);
  });
  it('A11 the donut is required otherwise', async () => {
    write('bakery/bench/w/prep.md', PREP);
    assert.equal(flavorOf(undefined), 1);
    assert.deepEqual(err, ['more than one donut in progress (w, x): name one']);
    err = [];
    write('bakery/rack/w/prep.md', PREP);
    write('bakery/fridge/x/prep.md', PREP);
    assert.equal(flavorOf(undefined), 1);
    assert.deepEqual(err, ['no donut in progress: name one']);
    err = [];
    assert.equal(await approveCommand('flavor', undefined, { user: 'looks right' }, { io, env: t.env, now: NOW }), 1);
    assert.deepEqual(err, ['no donut in progress: name one']);
  });
});

describe('the findings of the Verifier', () => {
  it('A9 downstream gates refuse a changed approved document: fsd approve prep names the donut in the hint', async () => {
    await approve('looks right');
    write(FLAVOR_REL, read(FLAVOR_REL).replace('one row per report line', 'one row per line'));
    write('bakery/bench/x/prep.md', PREP);
    assert.equal(await approve('build it', 'prep'), 1);
    assert.match(err[0] ?? '', /^flavor\.md: changed after approval, .* then fsd approve flavor x\)$/);
  });
  it('A1 approve writes the line with its sha, leaving a sample line inside a ~~~ fence alone', async () => {
    const sample = '~~~\n**Approved**: 2020-01-01 - user: "example" - sha: aaaaaaaaaaaa\n~~~';
    write(FLAVOR_REL, FLAVOR.replace('## Inputs', `${sample}\n\n## Inputs`));
    assert.equal(await approve('tilde ok'), 0);
    const text = read(FLAVOR_REL);
    assert.ok(text.includes(sample));
    assert.equal(text.match(/^\*\*Approved\*\*/gm)?.length, 2);
    assert.equal(checkFlavor(true), 0);
  });
});

describe('approvalSha', () => {
  it('A1 the sha leaves out the frontmatter, the approval lines and CRLF, and is pinned', async () => {
    const body = '# T\n\n- Stage: x\n\n## A\n\ntext\n';
    assert.equal(approvalSha(body), approvalSha(`---\nstatus: done\n---\n${body}`));
    assert.equal(
      approvalSha(body),
      approvalSha(body.replace('\n## A', '\n**Approved**: 2026-12-22 - user: "abc"\n## A')),
    );
    assert.equal(approvalSha(body), approvalSha(body.replace(/\n/g, '\r\n')));
    assert.notEqual(approvalSha(body), approvalSha(body.replace('text', 'texts')));
    assert.equal(approvalSha(body), '5c0a70664d03');
  });
});
