import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { approvalSha } from '../core/approval.js';
import { STAGE_SKILLS } from '../core/stages.js';
import { citeCode, closeStages, tempEnv, type TempEnv } from '../engine/testkit.js';
import { approveCommand } from './approve.js';
import {
  checkCravingCommand,
  checkFlavorCommand,
  checkFryCommand,
  checkPrepCommand,
  checkRiseCommand,
  checkTakeoutCommand,
  checkTasteCommand,
} from './check.js';
import { donutMoveCommand, donutNewCommand, fryAddCommand, fryStatusCommand } from './donut.js';
import type { Io } from './io.js';

// The stages of a delivery (donut closed-circuit, flavor.md). Each test name starts with the acceptance item it proves.

const repo = join(import.meta.dirname, '..', '..', '..');
const example = (stage: string): string =>
  readFileSync(join(repo, 'docs/templates/examples', `${stage}.md`), 'utf8').replace(
    /\n\*\*(Approved|Verdict)\*\*.*\n/,
    '',
  );
const BENCH = 'bakery/bench/x';
const NOW = new Date('2026-12-22T10:00:00.000Z');

let t: TempEnv;
let out: string[];
let err: string[];
const io: Io = { out: (line) => out.push(line), err: (line) => err.push(line) };
const write = (rel: string, text: string): void => {
  mkdirSync(dirname(join(t.env.cwd, rel)), { recursive: true });
  writeFileSync(join(t.env.cwd, rel), text);
};
const read = (rel: string): string => readFileSync(join(t.env.cwd, rel), 'utf8');
const options = () => ({ io, env: t.env });

// Every file of the donut with its text.
function snapshot(rel = BENCH): Record<string, string> {
  return Object.fromEntries(
    readdirSync(join(t.env.cwd, rel), { recursive: true })
      .map(String)
      .filter((file) => statSync(join(t.env.cwd, rel, file)).isFile())
      .sort()
      .map((file) => [file, read(`${rel}/${file}`)]),
  );
}

const PREP = example('prep')
  .replace(/Run unit: .*/, 'Run unit: `cat test/*.test.txt`')
  .replace(/Build: .*/, 'Build: none - no build step');
// How each stage closes, and what has to be there before.
const approve = (stage: 'craving' | 'flavor' | 'rise' | 'prep') => () =>
  approveCommand(stage, 'x', stage === 'craving' ? { verdict: 'bake', why: 'worth it' } : {}, {
    ...options(),
    now: NOW,
  });
const CLOSE = {
  craving: approve('craving'),
  flavor: approve('flavor'),
  rise: approve('rise'),
  prep: approve('prep'),
  fry: () => fryStatusCommand('x', '1', 'done', options()),
  taste: () => checkTakeoutCommand('x', options()),
};
type Stage = keyof typeof CLOSE;
const ORDER = Object.keys(CLOSE) as Stage[];
const BEFORE = { flavor: 'craving', rise: 'flavor', prep: 'rise', fry: 'prep', taste: 'prep' } as const;

// The donut ready to close `stage`: everything before it closed, its document written.
function readyTo(stage: Stage): void {
  write(
    `${BENCH}/donut.yaml`,
    `title: X\nstatus: ${stage === 'fry' || stage === 'taste' ? 'in_progress' : 'planning'}\n`,
  );
  write(`${BENCH}/prep.md`, PREP);
  if (stage !== 'craving') {
    closeStages(t.env.cwd, 'x', BEFORE[stage]);
  }
  if (stage !== 'fry' && stage !== 'taste') {
    write(`${BENCH}/${stage}.md`, stage === 'prep' ? PREP : example(stage));
  } else {
    fryAddCommand('x', 'Export', {}, options());
    fryAddCommand('x', 'Refuse', {}, options());
  }
  if (stage === 'taste') {
    write('test/a.test.txt', '✔ A1 export writes a CSV file\n✔ A2 empty report is refused\n');
    fryStatusCommand('x', '1', 'done', options());
    fryStatusCommand('x', '2', 'skipped', options());
    write(
      `${BENCH}/taste.md`,
      example('taste').replace(/## Findings\n[\s\S]*?(?=\n## |$)/, '## Findings\n\nNone - ran it\n'),
    );
    assert.equal(checkTasteCommand('x', options()), 0, err.join('\n'));
    citeCode(t.env.cwd, 'x');
  }
  out = [];
  err = [];
}

beforeEach(() => {
  t = tempEnv();
  out = [];
  err = [];
});
afterEach(() => t.cleanup());

describe('closing a stage', () => {
  for (const stage of ORDER) {
    it(`A3 a stage with no problem closes: ${stage}`, async () => {
      readyTo(stage);
      assert.equal(await CLOSE[stage](), 0, err.join('\n'));
      if (stage === 'fry') {
        assert.match(read(`${BENCH}/fry/01-export.yaml`), /^status: done$/m);
      }
    });
  }
  it('A3 a check run again after the Taste passes', () => {
    readyTo('taste');
    assert.equal(checkTakeoutCommand('x', options()), 0);
    assert.equal(checkPrepCommand('x', { ...options(), approved: true }), 0);
    assert.equal(checkRiseCommand('x', { ...options(), approved: true }), 0);
  });
  it('A3 the takeout right after the Taste moves the donut', async () => {
    readyTo('taste');
    assert.equal(await donutMoveCommand('takeout', 'x', { ...options(), yes: true }), 0, err.join('\n'));
    assert.match(read('bakery/rack/x/donut.yaml'), /^status: done$/m);
  });
});

describe('A4 a refusal names the skill to call', () => {
  for (const stage of ORDER.slice(1)) {
    it(`A4 a refusal names the skill to call: ${stage}`, async () => {
      readyTo(stage);
      // The stage before is open: its skill is the one to call.
      write(`${BENCH}/craving.md`, example('craving'));
      const begin = stage === 'fry' ? () => fryAddCommand('x', 'More', {}, options()) : CLOSE[stage];
      assert.equal(await begin(), 1);
      assert.match(err.join('\n'), /^Craving not closed \(call the skill fsd-craving, /);
    });
  }
  it('A4 approving a stage before its time names the skill that comes first, and a missing document its own', async () => {
    write(`${BENCH}/donut.yaml`, 'title: X\nstatus: planning\n');
    for (const stage of ['flavor', 'rise', 'prep'] as const) {
      err = [];
      assert.equal(await CLOSE[stage](), 1);
      assert.deepEqual(err, ['Craving not closed (call the skill fsd-craving, then fsd approve craving x)']);
    }
    closeStages(t.env.cwd, 'x', 'craving');
    err = [];
    assert.equal(await CLOSE.flavor(), 1);
    assert.equal(checkFlavorCommand('x', options()), 1);
    const missing = 'no Flavor at bakery/bench/x/flavor.md (call the skill fsd-flavor)';
    assert.deepEqual(err, [missing, missing]);
  });
  it('A4 a red proof names the skill of the Fry, in the check of the Taste and in the takeout', () => {
    readyTo('taste');
    write('test/a.test.txt', '✔ A1 export writes a CSV file\n');
    assert.equal(checkTasteCommand('x', options()), 1);
    assert.equal(err.at(-1), 'red proofs go back to the Fry (call the skill fsd-fry)');
    err = [];
    assert.equal(checkTakeoutCommand('x', options()), 1);
    assert.equal(err[0], 'proofs.md: A2: no test ran (call the skill fsd-fry)');
  });
  it('A4 a refusal names the skill to call: open tasks and proofs, in the takeout', async () => {
    readyTo('taste');
    const proofs = read(`${BENCH}/proofs.md`);
    const call = '(call the skill fsd-taste, then fsd check taste x)';
    write(`${BENCH}/proofs.md`, proofs.replace(/^\| A2 .*\n/m, ''));
    assert.equal(checkTakeoutCommand('x', options()), 1);
    assert.equal(err[0], `proofs.md: A2: no row ${call}`);
    err = [];
    write(`${BENCH}/proofs.md`, proofs);
    write('src/new.js', 'new\n');
    assert.equal(checkTakeoutCommand('x', options()), 1);
    assert.equal(err[0], `proofs.md: the code changed after the proofs ${call}`);
    err = [];
    rmSync(join(t.env.cwd, BENCH, 'proofs.md'));
    assert.equal(checkTakeoutCommand('x', options()), 1);
    assert.deepEqual(err, [`no proofs.md ${call}`]);
    err = [];
    fryAddCommand('x', 'More', {}, options());
    assert.equal(await donutMoveCommand('takeout', 'x', { ...options(), yes: true }), 1);
    assert.deepEqual(err, ['Fry not closed: open tasks 03 (call the skill fsd-fry)']);
  });
  it('A4 a refusal of a changed document names its skill', () => {
    readyTo('rise');
    write(`${BENCH}/flavor.md`, `${read(`${BENCH}/flavor.md`)}\nMore.\n`);
    assert.equal(checkRiseCommand('x', options()), 1);
    assert.match(
      err[0] ?? '',
      /^Flavor changed after approval, sha \w+ now \w+ \(call the skill fsd-flavor, then fsd approve flavor x\)$/,
    );
  });
});

describe('A6 a missing skill is told before the work', () => {
  const warning = (skill: string) => `warning: the agent cannot call ${skill} (run: fsd install skill ${skill})`;
  it('A6 a missing skill is told before the work', () => {
    mkdirSync(join(t.env.cwd, 'bakery'));
    donutNewCommand('X', {}, options());
    assert.deepEqual(err, STAGE_SKILLS.map(warning));
  });
  it('A6 a skill linked by hand or in the home is there; a broken link is not', () => {
    mkdirSync(join(t.env.cwd, 'bakery'));
    const skill = (root: string, name: string): string => {
      mkdirSync(join(root, name), { recursive: true });
      writeFileSync(join(root, name, 'SKILL.md'), 'x');
      return join(root, name);
    };
    const project = join(t.env.cwd, '.claude/skills');
    mkdirSync(project, { recursive: true });
    symlinkSync(skill(join(t.base, 'source'), 'fsd-craving'), join(project, 'fsd-craving'));
    symlinkSync(join(t.base, 'nowhere'), join(project, 'fsd-flavor'));
    skill(join(t.env.home, '.claude/skills'), 'fsd-rise');
    donutNewCommand('X', {}, options());
    assert.deepEqual(err, ['fsd-flavor', 'fsd-prep', 'fsd-fry', 'fsd-taste'].map(warning));
  });
});

describe('A8 no approval asks for the words of the user', () => {
  it('A8 no approval asks for the words of the user', async () => {
    const lines = { craving: 'Verdict**: bake - worth it', flavor: 'Approved**: 2026-12-22' };
    for (const stage of ['craving', 'flavor', 'rise', 'prep'] as const) {
      readyTo(stage);
      assert.equal(await CLOSE[stage](), 0);
      const text = read(`${BENCH}/${stage}.md`);
      const line = stage === 'craving' ? lines.craving : lines.flavor;
      assert.ok(text.split('\n').includes(`**${line} - sha: ${approvalSha(text)}`), stage);
      rmSync(join(t.env.cwd, 'bakery'), { recursive: true });
    }
  });
  it('A8 a finding the user accepts closes with the reason alone', () => {
    readyTo('taste');
    const finding = (closed: string): void =>
      write(
        `${BENCH}/taste.md`,
        read(`${BENCH}/taste.md`).replace(
          /## Findings\n[\s\S]*?(?=\n## |$)/,
          `## Findings\n\n| Finding | Probe | Fix | Closed |\n| --- | --- | --- | --- |\n| slow | ran it | none | ${closed} |\n`,
        ),
      );
    finding('accepted -');
    assert.equal(checkTakeoutCommand('x', options()), 1);
    finding('accepted - one report a month');
    assert.equal(checkTakeoutCommand('x', options()), 0, err.join('\n'));
  });
});

describe('A9 a stage waits for the one before', () => {
  const CHECKS = {
    flavor: () => checkFlavorCommand('x', options()),
    rise: () => checkRiseCommand('x', options()),
    prep: () => checkPrepCommand('x', options()),
    fry: () => checkFryCommand('x', {}, options()),
  };
  for (const [stage, name] of [
    ['flavor', 'Craving'],
    ['rise', 'Flavor'],
    ['prep', 'Rise'],
    ['fry', 'Prep'],
  ] as const) {
    it(`A9 a stage waits for the one before: ${stage}`, async () => {
      readyTo(stage);
      const before = BEFORE[stage];
      // The document of the stage before has no approval any more.
      write(`${BENCH}/${before}.md`, before === 'prep' ? PREP : example(before));
      const kept = snapshot();
      const attempts =
        stage === 'fry'
          ? [
              CHECKS.fry,
              () => fryAddCommand('x', 'More', {}, options()),
              () => fryStatusCommand('x', '1', 'in_progress', options()),
            ]
          : [CHECKS[stage], CLOSE[stage]];
      for (const attempt of attempts) {
        err = [];
        assert.equal(await attempt(), 1);
        assert.match(err[0] ?? '', new RegExp(`^${name} not closed \\(`));
      }
      assert.deepEqual(snapshot(), kept);
    });
  }
  it('A9 a Prep with no Rise is refused, and a changed Flavor stops all that comes after', () => {
    readyTo('fry');
    const flavor = read(`${BENCH}/flavor.md`);
    write(`${BENCH}/flavor.md`, `${flavor}\nMore.\n`);
    for (const check of [CHECKS.rise, CHECKS.prep, CHECKS.fry]) {
      err = [];
      assert.equal(check(), 1);
      assert.match(err[0] ?? '', /^Flavor changed after approval/);
    }
    write(`${BENCH}/flavor.md`, flavor);
    rmSync(join(t.env.cwd, BENCH, 'rise.md'));
    err = [];
    assert.equal(CHECKS.prep(), 1);
    assert.match(err[0] ?? '', /^Rise not closed \(call the skill fsd-rise/);
  });
  it('A9 the Taste waits for every task, one for each item of the Prep at least', () => {
    readyTo('fry');
    assert.equal(checkTasteCommand('x', options()), 1);
    rmSync(join(t.env.cwd, BENCH, 'fry/02-refuse.yaml'));
    fryStatusCommand('x', '1', 'done', options());
    assert.equal(checkTasteCommand('x', options()), 1);
    assert.equal(checkTakeoutCommand('x', options()), 1);
    assert.deepEqual(err, [
      'Fry not closed: open tasks 01, 02 (call the skill fsd-fry)',
      'Fry not closed: 1 of 2 items of the Prep have a task (call the skill fsd-fry)',
      'Fry not closed: 1 of 2 items of the Prep have a task (call the skill fsd-fry)',
    ]);
  });
  it('A9 the takeout names the first stage that is open, and leaves the donut on the bench', async () => {
    const changed =
      /^Flavor changed after approval, sha \w+ now \w+ \(call the skill fsd-flavor, then fsd approve flavor x\)$/;
    const change = (): void => write(`${BENCH}/flavor.md`, `${read(`${BENCH}/flavor.md`)}\nMore.\n`);
    const cases: Array<[string, () => void, RegExp]> = [
      [
        'no Craving',
        () => write(`${BENCH}/donut.yaml`, 'title: X\nstatus: planning\n'),
        /^Craving not closed \(call the skill fsd-craving, then fsd approve craving x\)$/,
      ],
      [
        'the Flavor changed while planning',
        () => {
          write(`${BENCH}/donut.yaml`, 'title: X\nstatus: planning\n');
          closeStages(t.env.cwd, 'x', 'flavor');
          change();
        },
        changed,
      ],
      [
        'the Flavor changed with tasks open',
        () => {
          readyTo('fry');
          change();
        },
        changed,
      ],
      ['tasks open', () => readyTo('fry'), /^Fry not closed: open tasks 01, 02 \(call the skill fsd-fry\)$/],
    ];
    for (const [name, prepare, message] of cases) {
      rmSync(join(t.env.cwd, 'bakery'), { recursive: true, force: true });
      prepare();
      const kept = snapshot();
      for (const yes of [false, true]) {
        err = [];
        assert.equal(await donutMoveCommand('takeout', 'x', { ...options(), yes }), 1, name);
        assert.equal(err.length, 1, name);
        assert.match(err[0] ?? '', message, name);
      }
      assert.deepEqual(snapshot(), kept, name);
      assert.ok(!readdirSync(join(t.env.cwd, 'bakery')).includes('rack'), name);
    }
  });
  it('A9 a donut already handed over is not asked, and smaller does not close the Craving', async () => {
    write('bakery/rack/y/donut.yaml', 'title: Y\nstatus: done\n');
    write('bakery/rack/y/flavor.md', example('flavor'));
    assert.equal(checkFlavorCommand('y', options()), 0);
    readyTo('craving');
    assert.equal(await approveCommand('craving', 'x', { verdict: 'smaller', why: 'CSV only' }, options()), 0);
    assert.equal(out.at(-1), 'next: call the skill fsd-craving');
    assert.equal(checkCravingCommand('x', { ...options(), approved: true }), 1);
    write(`${BENCH}/flavor.md`, example('flavor'));
    err = [];
    assert.equal(checkFlavorCommand('x', options()), 1);
    assert.match(err[0] ?? '', /^Craving not closed/);
  });
});

describe('A10 a closed stage hands over', () => {
  for (const [stage, next] of [
    ['craving', 'flavor'],
    ['flavor', 'rise'],
    ['rise', 'prep'],
    ['prep', 'fry'],
    ['fry', 'fry'],
  ] as const) {
    it(`A10 a closed stage hands over: ${stage}`, async () => {
      readyTo(stage);
      assert.equal(await CLOSE[stage](), 0);
      assert.equal(out.at(-1), `next: call the skill fsd-${next}`);
    });
  }
  it('A10 the last task hands over to the Taste, unless an item has no task; a declined Craving to nobody', async () => {
    readyTo('fry');
    fryStatusCommand('x', '1', 'done', options());
    fryStatusCommand('x', '2', 'skipped', options());
    assert.equal(out.at(-1), 'next: call the skill fsd-taste');
    rmSync(join(t.env.cwd, 'bakery'), { recursive: true });
    readyTo('fry');
    rmSync(join(t.env.cwd, BENCH, 'fry/02-refuse.yaml'));
    fryStatusCommand('x', '1', 'done', options());
    assert.equal(out.at(-1), 'next: call the skill fsd-fry');
    rmSync(join(t.env.cwd, 'bakery'), { recursive: true });
    readyTo('craving');
    write(
      `${BENCH}/craving.md`,
      example('craving').replace(
        /## Success\n[\s\S]*?\n## Out of scope/,
        '## Success\n\nNone - declined\n\n## Out of scope',
      ),
    );
    assert.equal(await approveCommand('craving', 'x', { verdict: 'not now', why: 'later' }, options()), 0);
    assert.doesNotMatch(out.join('\n'), /next:/);
  });
});

describe('A24 nothing certifies the call of a skill', () => {
  it('A24 nothing certifies the call of a skill: the commands are unknown', () => {
    for (const [args, name] of [
      [['called', 'fsd-fry'], 'called'],
      [['donut', 'redo', 'x'], 'redo'],
    ] as const) {
      const run = spawnSync(
        process.execPath,
        ['--import', import.meta.resolve('tsx'), join(repo, 'src/cli/fsd.ts'), ...args],
        { cwd: t.env.cwd, encoding: 'utf8' },
      );
      assert.equal(run.status, 1, run.stderr);
      assert.match(run.stderr, new RegExp(`unknown command '${name}'`));
    }
  });
  it('A24 nothing certifies the call of a skill: a donut with the old keys is read, checked and taken out', async () => {
    readyTo('taste');
    const record = '  skill: fsd-fry\n  version: 1.0.0-alpha.7\n  session: s\n  at: 2026-12-26T07:27:24.036Z\n';
    write(
      `${BENCH}/donut.yaml`,
      `${read(`${BENCH}/donut.yaml`)}stages:\n  craving:\n${record.replace(/^/gm, '  ').trimEnd()}\n`,
    );
    const task = `${BENCH}/fry/01-export.yaml`;
    write(task, `${read(task)}closedWith:\n${record}`);
    assert.equal(checkPrepCommand('x', { ...options(), approved: true }), 0, err.join('\n'));
    assert.equal(checkTakeoutCommand('x', options()), 0, err.join('\n'));
    assert.equal(await donutMoveCommand('takeout', 'x', { ...options(), yes: true }), 0, err.join('\n'));
    assert.match(read('bakery/rack/x/donut.yaml'), /^status: done$/m);
  });
  it('A24 nothing certifies the call of a skill: no skill runs a command when it opens', () => {
    const skills = join(repo, 'src/skills');
    const names = readdirSync(skills).filter((name) => statSync(join(skills, name)).isDirectory());
    assert.ok(names.length >= STAGE_SKILLS.length);
    for (const name of names) {
      const text = readFileSync(join(skills, name, 'SKILL.md'), 'utf8');
      // Claude Code runs what is in !`…` or in a ```! block, and the hooks of the frontmatter.
      assert.doesNotMatch(text, /(^|\s)!`|^\s*```!/m, name);
      assert.doesNotMatch(text.split(/^---$/m)[1] ?? '', /^hooks:/m, name);
    }
  });
});
