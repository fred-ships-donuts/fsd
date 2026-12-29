import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { closeFry, closeStages, tempEnv, type TempEnv, writeProjectFile } from '../engine/testkit.js';
import { checkTasteCommand, UNIX_ONLY } from './check.js';
import type { Io } from './io.js';
import { codeHashes, codeId } from '../core/codeFiles.js';

// `fsd check taste` in a temporary folder (docs/spec/check/flavor.md); `fsd check fry` is in acceptedState.test.ts. Each test name starts with the acceptance item it proves.

let t: TempEnv;
let out: string[];
let err: string[];
const io: Io = { out: (line) => out.push(line), err: (line) => err.push(line) };

const write = (rel: string, text: string): void => writeProjectFile(t.env.cwd, rel, text);
const read = (rel: string): string => readFileSync(join(t.env.cwd, rel), 'utf8');
const PLAN = '---\ntitle: Login\nstatus: in_progress\ncreatedAt: x\nupdatedAt: x\n---\n\n# Login\n';
const FLAVOR = '# Login\n\n## Acceptance\n\n### A1 says hello\n### A2 says bye\n';

function donut(proofs: string): void {
  write('bakery/bench/login/flavor.md', FLAVOR);
  write('bakery/bench/login/prep.md', `${PLAN}\n## Proofs\n\n${proofs}\n`);
  closeStages(t.env.cwd, 'login', 'prep');
  closeFry(t.env.cwd, 'login', 1);
}

const taste = (name = 'login', platform: NodeJS.Platform = 'linux') =>
  checkTasteCommand(name, { io, env: t.env, platform });

beforeEach(() => {
  t = tempEnv();
  out = [];
  err = [];
});
afterEach(() => t.cleanup());

describe('fsd check taste', () => {
  it('A1 passes every item and writes proofs.md with the code id, the result and one row per proof', () => {
    write('say.sh', 'echo "ok A1 says hello"; echo "ok A2 says bye"\n');
    donut('Run say: `sh say.sh`\nA1: run say | ok A1\nA2: run say | ok A2');
    assert.equal(taste(), 0);
    const code = codeId(codeHashes(t.env.cwd));
    assert.deepEqual(out, [`Code: ${code}`, 'Result: 2 pass, 0 fail']);
    const proofs = read('bakery/bench/login/proofs.md');
    assert.match(proofs, new RegExp(`\\*\\*Code\\*\\*: ${code}\\n\\*\\*Result\\*\\*: 2 pass, 0 fail`));
    assert.match(proofs, /\| A1 \| `run say \/ ok A1` \| pass \|\n\| A2 \| `run say \/ ok A2` \| pass \|/);
    assert.match(proofs, /`sh say.sh` - exit 0\n\n```\nok A1 says hello\nok A2 says bye\n```/);
  });
  it('A2 a red run fails its items and adds its own row; exit 1', () => {
    donut('Run say: `echo "ok A1"; exit 3`\nA1: run say | ok A1\nA2: run say | ok A2');
    assert.equal(taste(), 1);
    assert.deepEqual(out.slice(1), [
      'Result: 1 pass, 2 fail',
      '  A2: fail - run say | ok A2',
      '  Run say: fail - exit 3 - echo "ok A1"; exit 3',
    ]);
  });
  it('A3 an item with no proof and a proof of an unknown item make the exit 1', () => {
    donut('A1: `true`\nA4: `true`');
    assert.equal(taste(), 1);
    assert.deepEqual(out.slice(2), ['  A2: no proof - (none)', '  A4: unknown item - `true`']);
  });
  it('A4 a file of the code that a proof changes fails the check even with every proof green', () => {
    donut('A1: `echo two > src/a.ts`\nA2: `true`');
    write('src/a.ts', 'one\n');
    assert.equal(taste(), 1);
    assert.deepEqual(out, ['Code: none', 'Result: 2 pass, 1 fail']);
    assert.deepEqual(err, ['code changed while the proofs ran: src/a.ts']);
  });
  it('A4 a change inside bakery/ keeps the code id', () => {
    donut('A1: `true`\nA2: `true`');
    assert.equal(taste(), 0);
    const first = out;
    write('bakery/bench/login/notes.md', 'x');
    out = [];
    assert.equal(taste(), 0);
    assert.deepEqual(out, first);
  });
  it('A5 a Flavor with no items exits 1 with the command that fixes it; a delivered donut is told, exit 0', () => {
    donut('A1: `true`');
    write('bakery/bench/login/flavor.md', '# Login\n\n## Acceptance\n\nNone\n');
    closeStages(t.env.cwd, 'login', 'prep');
    assert.equal(taste(), 1);
    assert.deepEqual(err, ['no acceptance items in bakery/bench/login/flavor.md (call the skill fsd-flavor)']);
    err = [];
    write('bakery/rack/old/prep.md', PLAN.replace('in_progress', 'done'));
    assert.equal(taste('old'), 0);
    assert.deepEqual(err, []);
    assert.deepEqual(out, ['donut old already done: it is in bakery/rack, nothing to check']);
    write('bakery/fridge/older/prep.md', PLAN.replace('in_progress', 'archived'));
    out = [];
    assert.equal(taste('older'), 0);
    assert.deepEqual(out, ['donut older already archived: it is in bakery/fridge, nothing to check']);
    err = [];
    assert.equal(taste('ghost'), 1);
    assert.match(err[0] ?? '', /^donut ghost not found \(run: fsd donut list --all\)$/);
  });
  it('A5 refuses Windows for now', () => {
    assert.equal(taste('login', 'win32'), 1);
    assert.deepEqual(err, [UNIX_ONLY]);
  });
});
