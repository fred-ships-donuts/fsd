import { spawnSync } from 'node:child_process';
import { readFileSync, realpathSync, statSync } from 'node:fs';
import { join, sep } from 'node:path';
import { readTextOrNull, writeTextAtomic } from '../core/fs.js';
import { cravingProblems, VERDICT } from '../core/cravingCheck.js';
import { APPROVED, flavorProblems, type FlavorProblem, type ReadSource } from '../core/flavorCheck.js';
import { approvalMessage, approvalState, type ApprovalStage } from '../core/approval.js';
import { takeoutProblems } from '../core/takeoutCheck.js';
import { changedFiles, codeHashes, codeId } from '../core/codeFiles.js';
import { AcceptedStateError, readAccepted, sourceFiles, writeAccepted } from '../core/acceptedState.js';
import { findDonut, donutOrOnly, type Donut } from '../core/bakery.js';
import {
  commandsToRun,
  failedRows,
  judgeProofs,
  parseItems,
  parseProofs,
  proofsSummary,
  renderProofs,
  stripAnsi,
  type CommandResult,
} from '../core/proofs.js';
import { realEnv, type Env } from '../core/scope.js';
import { isSlug } from '../core/slug.js';
import { riseProblems } from '../core/riseCheck.js';
import { fryProblems, TEST_PATH, type AcceptedFiles } from '../core/fryCheck.js';
import { prepProblems } from '../core/prepCheck.js';
import { PLAN_FILE } from '../core/donutFiles.js';
import { beforeMessage, openReason, type Stage } from '../core/stages.js';
import { settledMessage, stageRefusal, stageRel } from '../plan/donut.js';
import { EXIT_FAILED, EXIT_OK } from '../exitCodes.js';
import { withDonutLock } from './guards.js';
import { consoleIo, type Io } from './io.js';

// `fsd check …` (docs/spec/check/flavor.md): a stage of the document chain checked by a script, not by the agent's
// judgement. Non-interactive, project scope, Unix only for now; messages in English; exit 0 when everything passed.

/** Runs one shell command in a folder and returns what it printed and its exit code. */
export type CommandRunner = (command: string, cwd: string) => CommandResult;

/** What a test can replace: where lines are printed, the project, the platform and how a command runs. */
export interface CheckCommandOptions {
  io?: Io;
  /** Also require the user's approval, with a sha equal to the file now (`--approved`). */
  approved?: boolean;
  env?: Env;
  platform?: NodeJS.Platform;
  run?: CommandRunner;
}

/** The message on Windows, where `fsd check` does not run yet. */
export const UNIX_ONLY = 'fsd check runs on Unix only for now';

/**
 * Runs `command` in `/bin/sh` from `cwd`, with no timeout, and keeps stdout followed by stderr without color codes.
 *
 * @param command The command as written in the Prep.
 * @param cwd The project root.
 * @returns The exit code (1 when the shell could not start or a signal ended it) and the output.
 */
export const shellRunner: CommandRunner = (command, cwd) => {
  const result = spawnSync('/bin/sh', ['-c', command], { cwd, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
  const output = `${result.stdout ?? ''}${result.stderr ?? ''}${result.error ? `${result.error.message}\n` : ''}`;
  return { code: result.status ?? 1, output: stripAnsi(output) };
};

class CheckError extends Error {}

// The donut named, or the only one in progress when none is (bakery/kitchen/expediter/flavor.md).
function pickDonut(env: Env, typed: string | undefined): string {
  const picked = donutOrOnly(env, typed);
  if ('error' in picked) {
    throw new CheckError(picked.error);
  }
  return picked.name;
}

// The donut whose documents a check reads: found and readable, the old layout refused.
function stageDonut(env: Env, name: string): Donut {
  const donut = findDonut(env, name);
  const refusal = stageRefusal(donut, name);
  if (refusal !== null) {
    throw new CheckError(refusal);
  }
  return donut as Donut;
}

const WRITE_FIRST: Record<string, string> = { 'craving.md': 'Craving', 'flavor.md': 'Flavor', 'rise.md': 'Rise' };

// A stage document of the donut, or the refusal that names the stage to write first.
function stageText(donut: Donut, file: 'craving.md' | 'flavor.md' | 'rise.md'): string {
  const text = readTextOrNull(join(donut.path, file));
  if (text === null) {
    const stage = WRITE_FIRST[file] as string;
    throw new CheckError(`no ${stage} at ${stageRel(donut, file)} (call the skill fsd-${stage.toLowerCase()})`);
  }
  return text;
}

// A stage begins when the ones before it are closed. A donut already handed over is not asked.
function mustBegin(donut: Donut, stage: Stage): void {
  const message = donut.dir === 'bench' ? beforeMessage(donut, stage) : null;
  if (message !== null) {
    throw new CheckError(message);
  }
}

function guarded(io: Io, body: () => number): number {
  try {
    return body();
  } catch (error) {
    io.err(
      error instanceof CheckError || error instanceof AcceptedStateError
        ? error.message
        : `error: ${error instanceof Error ? error.message : String(error)}`,
    );
    return EXIT_FAILED;
  }
}

/**
 * `fsd check taste <donut>`: proves each acceptance item of `bakery/bench/<donut>/flavor.md` with the `## Proofs` of
 * `bakery/bench/<donut>/prep.md`, writes `bakery/bench/<donut>/proofs.md` and prints the summary and one line per failure.
 *
 * @param typed The donut slug, as typed; omitted, the only donut in progress.
 * @param options Where to print, the project, the platform and how commands run (for tests).
 * @returns 0 when every proof passed and no file changed meanwhile, 1 otherwise or on an error.
 */
export function checkTasteCommand(typed: string | undefined, options: CheckCommandOptions = {}): number {
  const io = options.io ?? consoleIo;
  return guarded(io, () => {
    const name = pickDonut(options.env ?? realEnv(), typed);
    if ((options.platform ?? process.platform) === 'win32') {
      throw new CheckError(UNIX_ONLY);
    }
    const env = options.env ?? realEnv();
    const donut = stageDonut(env, name);
    if (donut.dir !== 'bench') {
      io.out(settledMessage(donut));
      return EXIT_OK;
    }
    mustBegin(donut, 'taste');
    const items = parseItems(readTextOrNull(join(donut.path, 'flavor.md')) ?? '');
    if (items.length === 0) {
      throw new CheckError(`no acceptance items in ${stageRel(donut, 'flavor.md')} (call the skill fsd-flavor)`);
    }
    const folder = donut.path;
    const section = parseProofs(readFileSync(join(folder, PLAN_FILE), 'utf8'));
    const run = options.run ?? shellRunner;
    const results = new Map<string, CommandResult>();
    const before = codeHashes(env.cwd);
    for (const command of commandsToRun(section, items)) {
      results.set(command, run(command, env.cwd));
    }
    const after = codeHashes(env.cwd);
    const changed = changedFiles(before, after);
    const report = {
      donut: donut.slug,
      code: changed.length > 0 ? 'none' : codeId(after),
      changed,
      rows: judgeProofs(items, section, results),
      outputs: [...results].map(([command, result]) => ({ command, result })),
    };
    writeTextAtomic(join(folder, 'proofs.md'), renderProofs(report));
    for (const line of proofsSummary(report)) {
      io.out(line);
    }
    for (const row of report.rows.filter((row) => row.result !== 'pass')) {
      io.out(`  ${row.item}: ${row.result} - ${row.proof}`);
    }
    if (report.rows.some((row) => row.result !== 'pass')) {
      io.err('red proofs go back to the Fry (call the skill fsd-fry)');
    }
    if (changed.length > 0) {
      io.err(`code changed while the proofs ran: ${changed.slice(0, 5).join(', ')}`);
    }
    return failedRows(report.rows) === 0 && changed.length === 0 ? EXIT_OK : EXIT_FAILED;
  });
}

/**
 * `fsd check craving <donut>`: checks the structure of `bakery/<dir>/<donut>/craving.md` (docs/spec/check-craving/flavor.md)
 * and prints one line per problem, warnings included. Reads one file: no shell, any platform.
 *
 * @param typed The donut slug, as typed; omitted, the only donut in progress.
 * @param options Where to print and the project (for tests).
 * @returns 0 with `craving check: ok` (warnings alone do not fail), 1 with the problems or on an error.
 */
export function checkCravingCommand(typed: string | undefined, options: CheckCommandOptions = {}): number {
  const io = options.io ?? consoleIo;
  return guarded(io, () => {
    const name = pickDonut(options.env ?? realEnv(), typed);
    if (!isSlug(name)) {
      throw new CheckError(`invalid donut name: ${name}`);
    }
    const donut = stageDonut(options.env ?? realEnv(), name);
    const text = stageText(donut, 'craving.md');
    return report(
      io,
      'craving',
      withApproval(cravingProblems(text), options.approved === true, 'craving', donut, text),
    );
  });
}

/**
 * `fsd check flavor <donut>`: checks the structure of `bakery/<dir>/<donut>/flavor.md` (docs/spec/check-flavor/flavor.md)
 * and prints one line per problem, warnings included. Reads the Flavor and the files its evidence cites: no shell,
 * any platform.
 *
 * @param typed The donut slug, as typed; omitted, the only donut in progress.
 * @param options Where to print and the project (for tests).
 * @returns 0 with `flavor check: ok` (warnings alone do not fail), 1 with the problems or on an error.
 */
export function checkFlavorCommand(typed: string | undefined, options: CheckCommandOptions = {}): number {
  const io = options.io ?? consoleIo;
  return guarded(io, () => {
    const name = pickDonut(options.env ?? realEnv(), typed);
    if (!isSlug(name)) {
      throw new CheckError(`invalid donut name: ${name}`);
    }
    const env = options.env ?? realEnv();
    const donut = stageDonut(env, name);
    mustBegin(donut, 'flavor');
    const text = stageText(donut, 'flavor.md');
    const problems = flavorProblems(text, sourceReader(env));
    return report(io, 'flavor', withApproval(problems, options.approved === true, 'flavor', donut, text));
  });
}

/**
 * The files a `doc` or `test` evidence cites, relative to the project root. A link may not lead outside the project, and
 * only a regular file is read (a FIFO would block the gate).
 *
 * @param env The project.
 * @returns The reader `flavorProblems` takes.
 */
export function sourceReader(env: Env): ReadSource {
  return (path) => {
    try {
      const root = realpathSync(env.cwd);
      const file = realpathSync(join(env.cwd, path));
      if (!file.startsWith(root + sep)) {
        return 'outside';
      }
      return statSync(file).isFile() ? readFileSync(file, 'utf8') : 'missing';
    } catch {
      return 'missing';
    }
  };
}

// With `--approved` and a structure with no error, the stage must be closed: the approval holds with a sha equal to the
// file now and, on the bench, the Craving was not sent back with `smaller`.
function withApproval(
  problems: FlavorProblem[],
  approved: boolean,
  stage: ApprovalStage,
  donut: Donut,
  text: string,
): FlavorProblem[] {
  if (!approved || problems.some((problem) => !problem.warning)) {
    return problems;
  }
  const pattern = stage === 'craving' ? VERDICT : APPROVED;
  const message =
    donut.dir === 'bench' ? openReason(donut, stage) : approvalMessage(stage, donut.slug, approvalState(text, pattern));
  return message === null ? problems : [...problems, { message, warning: false }];
}

/**
 * Prints one line per problem: `<file>:<line>: …`, warnings first marked; the file is the problem's own or `file`.
 *
 * @param io Where to print.
 * @param file The file being checked.
 * @param problems The problems.
 */
export function printProblems(io: Io, file: string, problems: FlavorProblem[]): void {
  for (const problem of problems) {
    const at = problem.file ?? file;
    const where = problem.line === undefined ? `${at}:` : `${at}:${problem.line}:`;
    io.err(`${problem.warning ? 'warning: ' : ''}${where} ${problem.message}`);
  }
}

// One line per problem, then `<stage> check: ok` or the count.
function report(io: Io, stage: 'craving' | 'flavor' | 'rise' | 'prep', problems: FlavorProblem[]): number {
  printProblems(io, stage === 'prep' ? PLAN_FILE : `${stage}.md`, problems);
  const errors = problems.filter((problem) => !problem.warning).length;
  if (errors === 0) {
    io.out(`${stage} check: ok`);
    return EXIT_OK;
  }
  io.err(`${stage} check: ${errors} problem(s)`);
  return EXIT_FAILED;
}

/**
 * `fsd check rise <donut>`: checks `bakery/<dir>/<donut>/rise.md` against an approved `bakery/<dir>/<donut>/flavor.md`
 * (docs/spec/check-rise/flavor.md) and prints one line per problem, warnings included. Reads two files: no shell,
 * any platform.
 *
 * @param typed The donut slug, as typed; omitted, the only donut in progress.
 * @param options Where to print and the project (for tests).
 * @returns 0 with `rise check: ok` (warnings alone do not fail), 1 with the problems or on an error.
 */
export function checkRiseCommand(typed: string | undefined, options: CheckCommandOptions = {}): number {
  const io = options.io ?? consoleIo;
  return guarded(io, () => {
    const name = pickDonut(options.env ?? realEnv(), typed);
    if (!isSlug(name)) {
      throw new CheckError(`invalid donut name: ${name}`);
    }
    const donut = stageDonut(options.env ?? realEnv(), name);
    mustBegin(donut, 'rise');
    const flavor = stageText(donut, 'flavor.md');
    const rise = stageText(donut, 'rise.md');
    const problems = riseProblems(rise, flavor, name);
    return report(io, 'rise', withApproval(problems, options.approved === true, 'rise', donut, rise));
  });
}

/**
 * `fsd check prep <donut>`: checks `bakery/bench/<donut>/prep.md` against an approved `bakery/bench/<donut>/flavor.md`
 * (docs/spec/check-prep/flavor.md) and prints one line per problem. Reads two files: no shell, any platform.
 *
 * @param typed The donut slug, as typed; omitted, the only donut in progress.
 * @param options Where to print and the project (for tests).
 * @returns 0 with `prep check: ok`, 1 with the problems or on an error.
 */
export function checkPrepCommand(typed: string | undefined, options: CheckCommandOptions = {}): number {
  const io = options.io ?? consoleIo;
  return guarded(io, () => {
    const name = pickDonut(options.env ?? realEnv(), typed);
    const env = options.env ?? realEnv();
    const donut = stageDonut(env, name);
    if (donut.dir !== 'bench') {
      io.out(settledMessage(donut));
      return EXIT_OK;
    }
    mustBegin(donut, 'prep');
    const flavor = stageText(donut, 'flavor.md');
    const plan = readTextOrNull(join(donut.path, PLAN_FILE));
    if (plan === null) {
      throw new CheckError(`no Prep at ${stageRel(donut, PLAN_FILE)} (call the skill fsd-prep)`);
    }
    return report(
      io,
      'prep',
      withApproval(prepProblems(plan, flavor, donut.slug), options.approved === true, 'prep', donut, plan),
    );
  });
}

// The name of a test, searched as text in the test files: fsd reads any language and runs none. The name ends there: at a
// quote, a parenthesis, a colon or the end of the line, so a piece of a name is not a test.
function hasTest(root: string, name: string): boolean {
  if (name === '') {
    return false;
  }
  const whole = new RegExp(`${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?=['"\`(:]|\\s*$)`, 'm');
  return sourceFiles(root).some(({ path, text }) => TEST_PATH.test(path) && whole.test(text));
}

/**
 * `fsd check takeout <donut>`: the closing gate of a delivery (docs/spec/check-takeout/flavor.md). Reads the Flavor, the Prep,
 * `proofs.md` and `taste.md` and the code as it is now; runs no project command.
 *
 * @param typed The donut slug, as typed; omitted, the only donut in progress.
 * @param options Where to print and the project (for tests).
 * @returns 0 with `takeout check: ok`, 1 with one line per problem or on a stop.
 */
export function checkTakeoutCommand(typed: string | undefined, options: CheckCommandOptions = {}): number {
  const io = options.io ?? consoleIo;
  return guarded(io, () => {
    const name = pickDonut(options.env ?? realEnv(), typed);
    const env = options.env ?? realEnv();
    const donut = stageDonut(env, name);
    if (donut.dir !== 'bench') {
      io.out(settledMessage(donut));
      return EXIT_OK;
    }
    mustBegin(donut, 'taste');
    const folder = donut.path;
    const flavor = stageText(donut, 'flavor.md');
    const proofs = readTextOrNull(join(folder, 'proofs.md'));
    if (proofs === null) {
      throw new CheckError(`no proofs.md (call the skill fsd-taste, then fsd check taste ${donut.slug})`);
    }
    const taste = readTextOrNull(join(folder, 'taste.md'));
    if (taste === null) {
      throw new CheckError('no taste.md (call the skill fsd-taste)');
    }
    const weakened = fryProblems(acceptedOf(donut), sourceFiles(env.cwd));
    const problems = takeoutProblems(
      donut.slug,
      { flavor, plan: readFileSync(join(folder, PLAN_FILE), 'utf8'), proofs, taste },
      { id: codeId(codeHashes(env.cwd)), hasTest: (name) => hasTest(env.cwd, name) },
    );
    for (const problem of problems) {
      const where =
        problem.file === undefined ? '' : `${problem.file}:${problem.line === undefined ? '' : `${problem.line}:`} `;
      io.err(`${where}${problem.message}`);
    }
    for (const problem of weakened) {
      io.err(problem);
    }
    const count = problems.length + weakened.length;
    if (count === 0) {
      io.out('takeout check: ok');
      return EXIT_OK;
    }
    io.err(`takeout check: ${count} problem(s)`);
    return EXIT_FAILED;
  });
}

/** The flags of `fsd check fry`: each `--test-deleted "<path> - <why>"`. */
export interface CheckFryOptions {
  testDeleted?: string[];
}

const TEST_DELETED = /^(\S.*?)\s+-\s+\S/;

// The accepted state of the donut, or the refusal that says how to get one.
function acceptedOf(donut: Donut): AcceptedFiles {
  const accepted = readAccepted(donut.path, donut.slug);
  if (accepted === null) {
    throw new CheckError(`no starting point for ${donut.slug} (run: fsd fry start ${donut.slug} <n>)`);
  }
  return accepted;
}

/**
 * `fsd check fry [donut]`: refuses a test weakened since the last state this check accepted (docs/spec/check/flavor.md).
 * When nothing is refused, the code now becomes the accepted state.
 *
 * @param typed The donut slug, as typed; omitted, the only donut in progress.
 * @param fryOptions `testDeleted` names the test files that left with their requirement, and why.
 * @param options Where to print, the project and the platform (for tests).
 * @returns 0 with `fry check: ok`, 1 with one line per refusal or on an error.
 */
export function checkFryCommand(
  typed: string | undefined,
  fryOptions: CheckFryOptions = {},
  options: CheckCommandOptions = {},
): number {
  const io = options.io ?? consoleIo;
  return guarded(io, () => {
    if ((options.platform ?? process.platform) === 'win32') {
      throw new CheckError(UNIX_ONLY);
    }
    const env = options.env ?? realEnv();
    const donut = stageDonut(env, pickDonut(env, typed));
    if (donut.dir !== 'bench') {
      io.out(settledMessage(donut));
      return EXIT_OK;
    }
    mustBegin(donut, 'fry');
    const deleted = new Set(
      (fryOptions.testDeleted ?? []).map((text) => {
        const path = TEST_DELETED.exec(text)?.[1];
        if (path === undefined) {
          throw new CheckError(`--test-deleted "${text}": write "<path> - <why>"`);
        }
        return path;
      }),
    );
    return withDonutLock(env, () => {
      const files = sourceFiles(env.cwd);
      const problems = fryProblems(acceptedOf(donut), files, deleted);
      if (problems.length === 0) {
        writeAccepted(donut.path, files);
        io.out('fry check: ok');
        return EXIT_OK;
      }
      for (const problem of problems) {
        io.err(problem);
      }
      io.err(`fry check: ${problems.length} problem(s)`);
      return EXIT_FAILED;
    });
  });
}
