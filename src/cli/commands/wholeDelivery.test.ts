import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, it } from 'node:test';

// A whole delivery through the real command line, from `fsd donut new` to the takeout
// (donut the-user-owns-versioning, flavor.md A1 and A2).

const repo = join(import.meta.dirname, '..', '..', '..');
const shipped = (file: string): string => readFileSync(join(repo, 'src/skills', file), 'utf8');

let base: string;
let calls: string;

beforeEach(() => {
  base = realpathSync(mkdtempSync(join(tmpdir(), 'fsd-whole-')));
  calls = join(base, 'calls');
  // First in PATH: any use of it is recorded and fails.
  mkdirSync(join(base, 'bin'));
  writeFileSync(join(base, 'bin', 'git'), `#!/bin/sh\necho "$@" >> '${calls}'\nexit 127\n`);
  chmodSync(join(base, 'bin', 'git'), 0o755);
});
afterEach(() => rmSync(base, { recursive: true, force: true }));

interface Step {
  command: string;
  code: number | null;
  output: string;
}

// Runs the delivery in `<base>/<name>` and returns what each step printed. `between` runs after every step.
function deliver(name: string, between: (cwd: string) => void = () => {}): Step[] {
  const cwd = join(base, name);
  mkdirSync(join(cwd, 'bakery'), { recursive: true });
  const write = (rel: string, text: string): void => {
    mkdirSync(dirname(join(cwd, rel)), { recursive: true });
    writeFileSync(join(cwd, rel), text);
  };
  // The shipped examples, with no approval: each one is approved here.
  const doc = (stage: string, change = (text: string): string => text): void =>
    write(
      `bakery/bench/export-report/${stage}.md`,
      change(shipped(`fsd-${stage}/templates/${stage}.example.md`)).replace(/\*\*(Approved|Verdict)\*\*.*\n\n?/, ''),
    );
  const steps: Step[] = [];
  const fsd = (...args: string[]): void => {
    const result = spawnSync(
      process.execPath,
      ['--import', import.meta.resolve('tsx'), join(repo, 'src/cli/fsd.ts'), ...args],
      {
        cwd,
        encoding: 'utf8',
        env: {
          ...process.env,
          HOME: base,
          PATH: `${join(base, 'bin')}${delimiter}${process.env.PATH}`,
        },
      },
    );
    steps.push({ command: args.join(' '), code: result.status, output: result.stdout + result.stderr });
    between(cwd);
  };

  write('test.sh', 'cat test/*.test.txt\n');
  fsd('donut', 'new', 'Export report');
  doc('craving');
  fsd('check', 'craving', 'export-report');
  fsd('approve', 'craving', 'export-report', '--verdict', 'bake', '--why', 'worth it');
  doc('flavor');
  fsd('check', 'flavor', 'export-report');
  fsd('approve', 'flavor', 'export-report');
  doc('rise');
  fsd('check', 'rise', 'export-report');
  fsd('approve', 'rise', 'export-report');
  doc('prep', (text) =>
    text.replace('Run unit: `npm test`', 'Run unit: `sh test.sh`').replace(/Build: .*/, 'Build: none - no build step'),
  );
  fsd('check', 'prep', 'export-report');
  fsd('approve', 'prep', 'export-report');
  fsd('fry', 'add', 'export-report', 'Add the export command');
  fsd('fry', 'add', 'export-report', 'Refuse an empty report');
  fsd('fry', 'start', 'export-report', '1');
  write('src/export.js', 'export const x = 1;\n');
  write('test/export.test.txt', '✔ A1 export writes a CSV file assert.ok(x)\n✔ A2 empty report is refused\n');
  fsd('check', 'fry', 'export-report');
  fsd('fry', 'done', 'export-report', '1');
  fsd('fry', 'done', 'export-report', '2');
  fsd('check', 'taste', 'export-report');
  const code = /\*\*Code\*\*: (\S+)/.exec(readFileSync(join(cwd, 'bakery/bench/export-report/proofs.md'), 'utf8'));
  doc('taste', (text) => text.replace('3f2a9c1b7d04', code?.[1] ?? ''));
  fsd('check', 'takeout', 'export-report');
  fsd('donut', 'takeout', 'export-report', '--yes');
  return steps;
}

describe('a whole delivery', () => {
  it('A1 a delivery reaches the takeout with no git', () => {
    const steps = deliver('plain');
    assert.deepEqual(
      steps.filter((step) => step.code !== 0),
      [],
    );
    assert.equal(steps.at(-2)?.output, 'takeout check: ok\n');
    assert.ok(existsSync(join(base, 'plain/bakery/rack/export-report/proofs.md')));
    assert.ok(!existsSync(calls), 'the product started git');
  });

  it('A2 a commit changes no result', () => {
    const git = (cwd: string, ...args: string[]): void => {
      execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', ...args], {
        cwd,
      });
    };
    const committed = deliver('committed', (cwd) => {
      if (!existsSync(join(cwd, '.git'))) {
        git(cwd, 'init', '-q');
      }
      git(cwd, 'add', '-A');
      git(cwd, 'commit', '-q', '--allow-empty', '-m', 'x');
    });
    const plain = deliver('plain');
    assert.deepEqual(committed, plain);
    assert.ok(!existsSync(calls), 'the product started git');
  });
});
