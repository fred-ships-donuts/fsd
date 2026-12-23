import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { approvalSha } from '../core/approval.js';
import { tempEnv, type TempEnv } from '../engine/testkit.js';
import { approveCommand, BAD_WORDS } from './approve.js';
import { checkFlavorCommand } from './check.js';
import type { Io } from './io.js';

// `fsd approve` and `fsd check <stage> --approved` (bakery/kitchen/expediter/flavor.md). Each test name starts with the
// acceptance item it proves.

const repo = join(import.meta.dirname, '..', '..', '..');
// A Flavor that passes its check, with its approval line taken out.
const FLAVOR = readFileSync(join(repo, 'docs/templates/examples/flavor.md'), 'utf8').replace(/\n\*\*Approved\*\*.*\n/, '');
const NOW = new Date(2026, 11, 22, 10);
const FLAVOR_REL = 'bakery/kitchen/x/flavor.md';

let t: TempEnv;
let out: string[];
let err: string[];
const io: Io = { out: (line) => out.push(line), err: (line) => err.push(line) };
const write = (rel: string, text: string): void => {
  mkdirSync(dirname(join(t.env.cwd, rel)), { recursive: true });
  writeFileSync(join(t.env.cwd, rel), text);
};
const read = (rel: string): string => readFileSync(join(t.env.cwd, rel), 'utf8');
const approve = (user: string | undefined, stage: 'flavor' = 'flavor') =>
  approveCommand(stage, 'x', user === undefined ? {} : { user }, { io, env: t.env, now: NOW });
const checkFlavor = (approved: boolean) => checkFlavorCommand('x', { io, env: t.env, approved });

beforeEach(() => {
  t = tempEnv();
  out = [];
  err = [];
  write(FLAVOR_REL, FLAVOR);
});
afterEach(() => t.cleanup());

describe('fsd approve flavor', () => {
  it('A1 approve writes the line with its sha under the header block', () => {
    assert.equal(approve('looks right'), 0);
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
  it('A1 approve writes the line with its sha once, replacing the one already there', () => {
    approve('first words');
    write(FLAVOR_REL, read(FLAVOR_REL).replace('## Behavior', '## Behavior\n\nOne more line.'));
    assert.equal(approve('second words'), 0);
    const text = read(FLAVOR_REL);
    assert.equal(text.match(/^\*\*Approved\*\*/gm)?.length, 1);
    assert.match(text, /user: "second words" - sha: [0-9a-f]{12}$/m);
    assert.equal(text.replace(/\n\*\*Approved\*\*.*\n/, ''), FLAVOR.replace('## Behavior', '## Behavior\n\nOne more line.'));
  });
  for (const words of [undefined, 'ok', 'say "yes"', 'say “yes”', 'two\nlines']) {
    it(`A3 approve needs the user's words: ${JSON.stringify(words)}`, () => {
      assert.equal(approve(words), 1);
      assert.deepEqual(err, [BAD_WORDS]);
      assert.equal(read(FLAVOR_REL), FLAVOR);
    });
  }
});

describe('fsd check flavor --approved', () => {
  it('A5 check with approved passes on the approved text', () => {
    approve('looks right');
    out = [];
    assert.equal(checkFlavor(true), 0);
    assert.deepEqual(out, ['flavor check: ok']);
  });
  it('A6 check with approved refuses a changed document', () => {
    approve('looks right');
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
  it('A6 check with approved refuses a document with no approval, or an approval with no sha', () => {
    assert.equal(checkFlavor(true), 1);
    assert.equal(err[0], 'flavor.md: not approved (run: present it, then fsd approve flavor x --user "<their words>")');
    err = [];
    write(FLAVOR_REL, FLAVOR.replace('\n## Behavior', '\n**Approved**: 2026-12-20 - user: "go ahead"\n\n## Behavior'));
    assert.equal(checkFlavor(true), 1);
    assert.equal(err[0], 'flavor.md: the approval has no sha (run: fsd approve flavor x --user "<their words>")');
  });
  it('A7 check without approved is unchanged', () => {
    assert.equal(checkFlavor(false), 0);
    assert.deepEqual(out, ['flavor check: ok']);
  });
});

describe('approvalSha', () => {
  it('A1 the sha leaves out the frontmatter, the approval lines and CRLF, and is pinned', () => {
    const body = '# T\n\n- Stage: x\n\n## A\n\ntext\n';
    assert.equal(approvalSha(body), approvalSha(`---\nstatus: done\n---\n${body}`));
    assert.equal(approvalSha(body), approvalSha(body.replace('\n## A', '\n**Approved**: 2026-12-22 - user: "abc"\n## A')));
    assert.equal(approvalSha(body), approvalSha(body.replace(/\n/g, '\r\n')));
    assert.notEqual(approvalSha(body), approvalSha(body.replace('text', 'texts')));
    assert.equal(approvalSha(body), '5c0a70664d03');
  });
});
