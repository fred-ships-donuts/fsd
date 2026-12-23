import { spawnSync } from 'node:child_process';
import { readFileSync, realpathSync, statSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import { readTextOrNull, writeTextAtomic } from '../core/fs.js';
import { cravingProblems, VERDICT } from '../core/cravingCheck.js';
import { APPROVED, flavorProblems, type FlavorProblem, type ReadSource } from '../core/flavorCheck.js';
import { approvalMessage, approvalState, type ApprovalStage } from '../core/approval.js';
import { takeoutProblems } from '../core/takeoutCheck.js';
import { commitChanges, dirtyPaths, git, gitHead, gitRoot } from '../core/git.js';
import { findDonut, bakeryPaths, donutOrOnly } from '../core/bakery.js';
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
import { fryProblems } from '../core/fryCheck.js';
import { prepProblems } from '../core/prepCheck.js';
import { PLAN_FILE } from '../core/donutFiles.js';
import { invalidMessage, notFoundMessage, settledMessage } from '../plan/donut.js';
import { EXIT_FAILED, EXIT_OK } from '../exitCodes.js';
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

function guarded(io: Io, body: () => number): number {
  try {
    return body();
  } catch (error) {
    io.err(
      error instanceof CheckError ? error.message : `error: ${error instanceof Error ? error.message : String(error)}`,
    );
    return EXIT_FAILED;
  }
}

/**
 * `fsd check taste <donut>`: proves each acceptance item of `bakery/kitchen/<donut>/flavor.md` with the `## Proofs` of
 * `bakery/bench/<donut>/prep.md`, writes `bakery/bench/<donut>/proofs.md` and prints the summary and one line per failure.
 *
 * @param typed The donut slug, as typed; omitted, the only donut in progress.
 * @param options Where to print, the project, the platform and how commands run (for tests).
 * @returns 0 when every proof passed on a clean tree, 1 otherwise or on an error.
 */
export function checkTasteCommand(typed: string | undefined, options: CheckCommandOptions = {}): number {
  const io = options.io ?? consoleIo;
  return guarded(io, () => {
    const name = pickDonut(options.env ?? realEnv(), typed);
    if ((options.platform ?? process.platform) === 'win32') {
      throw new CheckError(UNIX_ONLY);
    }
    const env = options.env ?? realEnv();
    const donut = findDonut(env, name);
    if (donut === undefined) {
      throw new CheckError(notFoundMessage(name));
    }
    if (donut.invalid) {
      throw new CheckError(invalidMessage(donut));
    }
    if (donut.dir !== 'bench') {
      io.out(settledMessage(donut));
      return EXIT_OK;
    }
    const bakery = bakeryPaths(env);
    const flavorRel = `bakery/kitchen/${donut.slug}/flavor.md`;
    const items = parseItems(readTextOrNull(join(bakery.root, 'kitchen', donut.slug, 'flavor.md')) ?? '');
    if (items.length === 0) {
      throw new CheckError(`no acceptance items in ${flavorRel} (run: write the Flavor first)`);
    }
    const folder = join(bakery.dirs.bench, donut.slug);
    const section = parseProofs(readFileSync(join(folder, PLAN_FILE), 'utf8'));
    const run = options.run ?? shellRunner;
    const results = new Map<string, CommandResult>();
    for (const command of commandsToRun(section, items)) {
      results.set(command, run(command, env.cwd));
    }
    const root = gitRoot(env.cwd);
    const report = {
      donut: donut.slug,
      head: (root && gitHead(root.top)) ?? 'none',
      dirty: root ? dirtyPaths(root.top, `${root.prefix}bakery/`) : [],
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
    return failedRows(report.rows) === 0 && report.dirty.length === 0 ? EXIT_OK : EXIT_FAILED;
  });
}

/**
 * `fsd check craving <donut>`: checks the structure of `bakery/kitchen/<donut>/craving.md` (docs/spec/check-craving/flavor.md)
 * and prints one line per problem, warnings included. Reads one file: no shell, no git, any platform.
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
    const text = readTextOrNull(join(bakeryPaths(options.env ?? realEnv()).root, 'kitchen', name, 'craving.md'));
    if (text === null) {
      throw new CheckError(`no Craving at bakery/kitchen/${name}/craving.md (run: write the Craving first)`);
    }
    return report(io, 'craving', withApproval(cravingProblems(text), options.approved === true, 'craving', name, text));
  });
}

/**
 * `fsd check flavor <donut>`: checks the structure of `bakery/kitchen/<donut>/flavor.md` (docs/spec/check-flavor/flavor.md)
 * and prints one line per problem, warnings included. Reads the Flavor and the files its evidence cites: no shell, no git,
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
    const rel = `bakery/kitchen/${name}/flavor.md`;
    const text = readTextOrNull(join(bakeryPaths(env).root, 'kitchen', name, 'flavor.md'));
    if (text === null) {
      throw new CheckError(`no Flavor at ${rel} (run: write the Flavor first)`);
    }
    const problems = flavorProblems(text, sourceReader(env));
    return report(io, 'flavor', withApproval(problems, options.approved === true, 'flavor', name, text));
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

// With `--approved` and a structure with no error, the approval must hold with a sha equal to the file now.
function withApproval(
  problems: FlavorProblem[],
  approved: boolean,
  stage: ApprovalStage,
  name: string,
  text: string,
): FlavorProblem[] {
  if (!approved || problems.some((problem) => !problem.warning)) {
    return problems;
  }
  const pattern = stage === 'craving' ? VERDICT : APPROVED;
  const message = approvalMessage(stage, name, approvalState(text, pattern));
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
 * `fsd check rise <donut>`: checks `bakery/kitchen/<donut>/rise.md` against an approved `bakery/kitchen/<donut>/flavor.md`
 * (docs/spec/check-rise/flavor.md) and prints one line per problem, warnings included. Reads two files: no shell, no
 * git, any platform.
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
    const kitchen = join(bakeryPaths(options.env ?? realEnv()).root, 'kitchen', name);
    const flavor = readTextOrNull(join(kitchen, 'flavor.md'));
    if (flavor === null) {
      throw new CheckError(`no Flavor at bakery/kitchen/${name}/flavor.md (run: write the Flavor first)`);
    }
    const rise = readTextOrNull(join(kitchen, 'rise.md'));
    if (rise === null) {
      throw new CheckError(`no Rise at bakery/kitchen/${name}/rise.md (run: write the Rise first)`);
    }
    return report(io, 'rise', riseProblems(rise, flavor, name));
  });
}

/**
 * `fsd check prep <donut>`: checks `bakery/bench/<donut>/prep.md` against an approved `bakery/kitchen/<donut>/flavor.md`
 * (docs/spec/check-prep/flavor.md) and prints one line per problem. Reads two files: no shell, no git, any platform.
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
    const donut = findDonut(env, name);
    if (donut === undefined) {
      throw new CheckError(notFoundMessage(name));
    }
    if (donut.invalid) {
      throw new CheckError(invalidMessage(donut));
    }
    if (donut.dir !== 'bench') {
      io.out(settledMessage(donut));
      return EXIT_OK;
    }
    const bakery = bakeryPaths(env);
    const flavor = readTextOrNull(join(bakery.root, 'kitchen', donut.slug, 'flavor.md'));
    if (flavor === null) {
      throw new CheckError(`no Flavor at bakery/kitchen/${donut.slug}/flavor.md (run: write the Flavor first)`);
    }
    const plan = readFileSync(join(bakery.dirs.bench, donut.slug, PLAN_FILE), 'utf8');
    return report(
      io,
      'prep',
      withApproval(prepProblems(plan, flavor, donut.slug), options.approved === true, 'prep', donut.slug, plan),
    );
  });
}

/**
 * `fsd check takeout <donut>`: the closing gate of a delivery (docs/spec/check-takeout/flavor.md). Reads the Flavor, the Prep,
 * `proofs.md` and `taste.md` and asks git; runs no project command.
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
    const donut = findDonut(env, name);
    if (donut === undefined) {
      throw new CheckError(notFoundMessage(name));
    }
    if (donut.invalid) {
      throw new CheckError(invalidMessage(donut));
    }
    if (donut.dir !== 'bench') {
      io.out(settledMessage(donut));
      return EXIT_OK;
    }
    const bakery = bakeryPaths(env);
    const folder = join(bakery.dirs.bench, donut.slug);
    const flavor = readTextOrNull(join(bakery.root, 'kitchen', donut.slug, 'flavor.md'));
    if (flavor === null) {
      throw new CheckError(`no Flavor at bakery/kitchen/${donut.slug}/flavor.md (run: write the Flavor first)`);
    }
    const proofs = readTextOrNull(join(folder, 'proofs.md'));
    if (proofs === null) {
      throw new CheckError(`no proofs.md (run: fsd check taste ${donut.slug})`);
    }
    const taste = readTextOrNull(join(folder, 'taste.md'));
    if (taste === null) {
      throw new CheckError('no taste.md (run: write the Taste)');
    }
    const root = gitRoot(env.cwd);
    if (root === null) {
      throw new CheckError('not a git repository (run: git init)');
    }
    const bakeryPath = `${root.prefix}bakery`;
    const problems = takeoutProblems(
      donut.slug,
      { flavor, plan: readFileSync(join(folder, PLAN_FILE), 'utf8'), proofs, taste },
      {
        lastCode: git(root.top, ['log', '-1', '--format=%H', '--', '.', `:(exclude)${bakeryPath}`])?.trim() || null,
        dirty: dirtyPaths(root.top, `${bakeryPath}/`),
        resolve: (ref) => git(root.top, ['rev-parse', '--verify', '--quiet', `${ref}^{commit}`])?.trim() || null,
      },
    );
    for (const problem of problems) {
      const where =
        problem.file === undefined ? '' : `${problem.file}:${problem.line === undefined ? '' : `${problem.line}:`} `;
      io.err(`${where}${problem.message}`);
    }
    if (problems.length === 0) {
      io.out('takeout check: ok');
      return EXIT_OK;
    }
    io.err(`takeout check: ${problems.length} problem(s)`);
    return EXIT_FAILED;
  });
}

/** The flags of `fsd check fry`: `--staged`, `--message` and `--message-file`. */
export interface CheckFryOptions {
  staged?: boolean;
  message?: string;
  messageFile?: string;
}

/**
 * `fsd check fry`: refuses a commit that weakens a test (docs/spec/check/flavor.md), against HEAD.
 *
 * @param fryOptions `staged` reads only the index; `message` or `messageFile` carries the `Test deleted:` lines.
 * @param options Where to print, the project and the platform (for tests).
 * @returns 0 with `fry check: ok`, 1 with one line per refusal or on an error.
 */
export function checkFryCommand(fryOptions: CheckFryOptions = {}, options: CheckCommandOptions = {}): number {
  const io = options.io ?? consoleIo;
  return guarded(io, () => {
    if ((options.platform ?? process.platform) === 'win32') {
      throw new CheckError(UNIX_ONLY);
    }
    const env = options.env ?? realEnv();
    const root = gitRoot(env.cwd);
    if (root === null) {
      throw new CheckError('not a git repository (run: git init)');
    }
    const message =
      fryOptions.messageFile !== undefined
        ? readFileSync(resolve(env.cwd, fryOptions.messageFile), 'utf8')
        : (fryOptions.message ?? '');
    const changes = commitChanges(root.top, fryOptions.staged === true);
    if (changes === null) {
      io.out('fry check: ok (no HEAD to compare with)');
      return EXIT_OK;
    }
    const problems = fryProblems(changes, message, `${root.prefix}bakery/`);
    if (problems.length === 0) {
      io.out('fry check: ok');
      return EXIT_OK;
    }
    for (const problem of problems) {
      io.err(problem);
    }
    io.err(`fry check: ${problems.length} problem(s)`);
    return EXIT_FAILED;
  });
}
