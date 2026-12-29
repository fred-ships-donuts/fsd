import { readdirSync, realpathSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { AcceptedStateError, startAccepted } from '../core/acceptedState.js';
import { createTextFile, exists, FileChangedError, updateTextFile } from '../core/fs.js';
import {
  findTask,
  findDonut,
  hasBakery,
  invalidText,
  isProjectRoot,
  listDonuts,
  locateDonut,
  nextTaskNumber,
  oldLayout,
  bakeryPaths,
  taskCounts,
  DONUT_DIRS,
  type TaskCounts,
  type Donut,
  type DonutDir,
  type DonutPlace,
} from '../core/bakery.js';
import {
  changedMessage,
  invalidMessage,
  LIST_ALL,
  bakeryRel,
  notFoundMessage,
  notInBenchMessage,
  oldLayoutMessage,
  planDonutMove,
  wouldMoveMessage,
  type DonutMoveCommand,
} from '../plan/donut.js';
import { runDonutMove, type DonutMove } from '../engine/donutRun.js';
import { runDonutMigrate } from '../engine/donutMigrate.js';
import { planMigrate, type MigrateItem } from '../core/migrate.js';
import { recoverRuns, Stop } from '../engine/recovery.js';
import { realEnv, scopePaths, type Env } from '../core/scope.js';
import { normalizeTitle, slug } from '../core/slug.js';
import {
  DONUT_FILE,
  FRY_DIR,
  InvalidDonutFileError,
  newDonut,
  newTask,
  setTaskStatus,
  taskFileName,
  taskLabel,
  type TaskStatus,
} from '../core/donutFiles.js';
import { missingSkills } from '../core/reachable.js';
import { beforeMessage, nextLine, openReason } from '../core/stages.js';
import { EXIT_CANCELLED, EXIT_FAILED, EXIT_OK } from '../exitCodes.js';
import { LockBusyError } from '../core/lock.js';
import { checkTakeoutCommand } from './check.js';
import { withDonutLock } from './guards.js';
import { consoleIo, type Io } from './io.js';

// `fsd donut …` (SPEC 5.5): non-interactive commands over `<cwd>/bakery/`, for the user and for the agent. Messages are in
// English; an error goes to stderr with exit 1 and ends with the command that fixes it, when there is one.

export interface DonutCommandOptions {
  io?: Io;
  env?: Env;
  now?: () => Date;
}

interface Context {
  io: Io;
  env: Env;
  now: () => Date;
}

const contextOf = (options: DonutCommandOptions): Context => ({
  io: options.io ?? consoleIo,
  env: options.env ?? realEnv(),
  now: options.now ?? (() => new Date()),
});

/** An expected refusal: printed as is, exit 1. */
class DonutError extends Error {}

const NOT_ROOT = 'no bakery/ or .fsd/ here: run from the project root';

// Runs a command body: a DonutError is the message, anything else is reported in one line, never as a stack trace.
function guarded(io: Io, body: () => number): number {
  try {
    return body();
  } catch (error) {
    if (error instanceof DonutError) {
      io.err(error.message);
    } else {
      io.err(`error: ${error instanceof Error ? error.message : String(error)}`);
    }
    return EXIT_FAILED;
  }
}

/**
 * The slug of a title as typed, or the refusal (SPEC 4.5 and 5.5).
 *
 * @throws {DonutError} When the title produces an empty name or a reserved one.
 */
export function slugOf(rawTitle: string): { title: string; slug: string } {
  const title = normalizeTitle(rawTitle);
  const result = slug(title);
  if (!result.ok && result.reason === 'empty') {
    throw new DonutError('title produces an empty name (use latin letters)');
  }
  if (!result.ok) {
    throw new DonutError(`${result.slug} is a reserved name`);
  }
  return { title, slug: result.slug };
}

// The check and the write of a command, under the project lock; a busy lock is the usual refusal.
function locked<T>(env: Env, body: () => T): T {
  try {
    return withDonutLock(env, body);
  } catch (error) {
    if (error instanceof LockBusyError || error instanceof AcceptedStateError) {
      throw new DonutError(error.message);
    }
    throw error;
  }
}

const alreadyExists = (name: string, dir: DonutDir): DonutError =>
  new DonutError(`donut ${name} already exists in ${bakeryRel(dir)} ${LIST_ALL}`);

// ---------------------------------------------------------------------------------------------------------------
// donut new

export interface DonutNewOptions {
  json?: boolean;
}

// The `--json` contract with the agent (SPEC 5.5): within schema 1, fields are only ever added.
export interface DonutNewJson {
  schema: 1;
  donut: string;
  path: string;
}

/** The `--json` output of `fsd donut new`. */
export const donutNewJson = (donut: string, path: string): DonutNewJson => ({ schema: 1, donut, path });

/**
 * `fsd donut new <title>`: the first step of a delivery (bakery/kitchen/donut-folder/flavor.md A1). Creates only
 * `bakery/bench/<donut>/donut.yaml`, in `planning`; each stage skill writes its document in that folder. Returns the
 * exit code.
 */
export function donutNewCommand(
  rawTitle: string,
  newOptions: DonutNewOptions = {},
  options: DonutCommandOptions = {},
): number {
  const { io, env, now } = contextOf(options);
  return guarded(io, () => {
    const { title, slug: name } = slugOf(rawTitle);
    if (!isProjectRoot(env)) {
      throw new DonutError(NOT_ROOT);
    }
    const folder = join(bakeryPaths(env).dirs.bench, name);
    locked(env, () => {
      if (oldLayout(env, name)) {
        throw new DonutError(oldLayoutMessage(name));
      }
      const found = locateDonut(env, name)[0];
      if (found) {
        throw alreadyExists(name, found);
      }
      try {
        createTextFile(join(folder, DONUT_FILE), newDonut(title, 'planning', now()));
      } catch (error) {
        // Another process created it between the check and the write.
        if (error instanceof FileChangedError) {
          throw alreadyExists(name, 'bench');
        }
        throw error;
      }
    });
    const path = bakeryRel('bench', name, DONUT_FILE);
    io.out(newOptions.json ? JSON.stringify(donutNewJson(name, path), null, 2) : `created ${path}`);
    for (const warning of missingSkills(env)) {
      io.err(warning);
    }
    return EXIT_OK;
  });
}

// ---------------------------------------------------------------------------------------------------------------
// donut list

export interface DonutListOptions {
  all?: boolean;
  json?: boolean;
}

// The `--json` contract with the agent (SPEC 5.5): within schema 2, fields are only ever added. Schema 2 added the
// statuses `planning` and `declined`, and `dir: "kitchen"` for a donut of the old layout.
export interface DonutListJson {
  schema: 2;
  donuts: Array<{ slug: string; status: string | null; dir: DonutPlace; tasks: TaskCounts | null; invalid?: string }>;
}

// Why a donut is invalid, as the list shows it: the old layout names the command that fixes it.
const reasonText = (donut: Donut): string =>
  donut.oldLayout ? oldLayoutMessage(donut.slug) : invalidText(donut.invalid as NonNullable<Donut['invalid']>);

/** The `--json` output of `fsd donut list`; an invalid donut also carries `invalid`, the reason. */
export function donutListJson(donuts: Donut[]): DonutListJson {
  return {
    schema: 2,
    donuts: donuts.map((donut) => ({
      slug: donut.slug,
      status: donut.status ?? null,
      dir: donut.dir,
      tasks: taskCounts(donut),
      ...(donut.invalid ? { invalid: reasonText(donut) } : {}),
    })),
  };
}

// One line per donut in aligned columns: slug, status, closed/total, and the reason when invalid. Free to change.
function donutListText(donuts: Donut[]): string[] {
  const rows = donuts.map((donut) => {
    const counts = taskCounts(donut);
    return [
      donut.slug,
      donut.invalid ? 'invalid' : (donut.status as string),
      counts ? `${counts.done + counts.skipped}/${counts.total}` : '-',
      donut.invalid ? reasonText(donut) : '',
    ];
  });
  const widths = [0, 1, 2].map((column) => Math.max(0, ...rows.map((row) => (row[column] as string).length)));
  return rows.map((row) =>
    row
      .map((cell, column) => (column < 3 ? cell.padEnd(widths[column] as number) : cell))
      .join('  ')
      .trimEnd(),
  );
}

/** `fsd donut list [--all] [--json]`: the donuts on the bench and the rack, or in every folder with `--all`. Returns the exit code. */
export function donutListCommand(listOptions: DonutListOptions, options: DonutCommandOptions = {}): number {
  const { io, env } = contextOf(options);
  return guarded(io, () => {
    const dirs: readonly DonutDir[] = listOptions.all ? DONUT_DIRS : ['bench', 'rack'];
    // Without bakery/ the list is empty (exit 0); listDonuts already returns nothing then.
    const donuts = listDonuts(env, dirs);
    for (const donut of donuts.filter((one) => one.oldLayout)) {
      io.err(oldLayoutMessage(donut.slug));
    }
    if (listOptions.json) {
      io.out(JSON.stringify(donutListJson(donuts), null, 2));
    } else {
      for (const line of donutListText(donuts)) {
        io.out(line);
      }
    }
    return EXIT_OK;
  });
}

// ---------------------------------------------------------------------------------------------------------------
// fry add | start | done | skip

const invalidError = (donut: Donut): DonutError => new DonutError(invalidMessage(donut));

const changedError = (donut: Donut, file: string): DonutError =>
  new DonutError(changedMessage(bakeryRel(donut.dir, donut.slug, file)));

/**
 * The donut the task commands work on: it must exist, be readable and be on the bench (SPEC 4.5 "Ciclo").
 *
 * @throws {DonutError} When there is no `bakery/`, or the donut is missing, invalid or not on the bench.
 */
function benchDonut(env: Env, name: string): Donut {
  if (!hasBakery(env)) {
    throw new DonutError(NOT_ROOT);
  }
  const donut = findDonut(env, name);
  if (!donut) {
    throw new DonutError(notFoundMessage(name));
  }
  if (donut.invalid) {
    throw invalidError(donut);
  }
  if (donut.dir !== 'bench') {
    throw new DonutError(notInBenchMessage(donut));
  }
  return donut;
}

/**
 * `<n>`: a whole number from 1, compared by value (1 = 01).
 *
 * @throws {DonutError} When `raw` is not a whole number from 1.
 */
export function parseTaskNumber(raw: string): number {
  const n = /^\d+$/.test(raw) ? Number(raw) : NaN;
  if (!Number.isSafeInteger(n) || n < 1) {
    throw new DonutError(`invalid task number ${raw}: use a whole number from 1`);
  }
  return n;
}

export interface FryAddOptions {
  description?: string;
  json?: boolean;
}

// The `--json` contract with the agent (SPEC 5.5): within schema 1, fields are only ever added.
export interface FryAddJson {
  schema: 1;
  donut: string;
  task: number;
  path: string;
}

/** The `--json` output of `fsd fry add`. */
export const fryAddJson = (donut: string, task: number, path: string): FryAddJson => ({
  schema: 1,
  donut,
  task,
  path,
});

/** `fsd fry add <donut> <title>`: creates the next task file of a donut on the bench. Returns the exit code. */
export function fryAddCommand(
  name: string,
  rawTitle: string,
  addOptions: FryAddOptions,
  options: DonutCommandOptions = {},
): number {
  const { io, env, now } = contextOf(options);
  return guarded(io, () => {
    const { title, slug: taskSlug } = slugOf(rawTitle);
    // The donut is read inside the lock: the next number must come from the files as they are when we write.
    const { donut, number, file } = locked(env, () => {
      const donut = benchDonut(env, name);
      mustBeginFry(donut);
      startAccepted(env.cwd, donut.path, donut.slug);
      const number = nextTaskNumber(donut);
      const file = taskFileName(number, taskSlug);
      try {
        createTextFile(join(donut.path, FRY_DIR, file), newTask(title, addOptions.description, now()));
      } catch (error) {
        if (error instanceof FileChangedError) {
          throw changedError(donut, `${FRY_DIR}/${file}`);
        }
        throw error;
      }
      return { donut, number, file };
    });
    const path = bakeryRel('bench', donut.slug, FRY_DIR, file);
    io.out(addOptions.json ? JSON.stringify(fryAddJson(donut.slug, number, path), null, 2) : `created ${path}`);
    return EXIT_OK;
  });
}

// The Fry begins when the Prep is closed.
function mustBeginFry(donut: Donut): void {
  const message = beforeMessage(donut, 'fry');
  if (message !== null) {
    throw new DonutError(message);
  }
}

/**
 * `fsd fry start|done|skip <donut> <n>`: sets the status of a task. Setting the status it already has is not an error.
 * Returns the exit code.
 */
export function fryStatusCommand(
  name: string,
  rawNumber: string,
  status: TaskStatus,
  options: DonutCommandOptions = {},
): number {
  const { io, env, now } = contextOf(options);
  return guarded(io, () => {
    const n = parseTaskNumber(rawNumber);
    const donut = benchDonut(env, name);
    const task = findTask(donut, n);
    if (!task) {
      throw new DonutError(`task ${taskLabel(n)} not found in donut ${donut.slug} (run: fsd donut list)`);
    }
    // Before the status, and also for a task already started: a delivery of an older version gets its starting point here.
    if (status === 'in_progress') {
      mustBeginFry(donut);
      locked(env, () => startAccepted(env.cwd, donut.path, donut.slug));
    }
    // Repeating a change is not an error: the agent may retry after a timeout (SPEC 5.5).
    if (task.status === status) {
      io.out(`task ${task.label} already ${status}`);
      return EXIT_OK;
    }

    const result = locked(env, () => {
      try {
        return updateTextFile(task.path, (current) => {
          if (current === null) {
            throw new DonutError(`task ${task.label} not found in donut ${donut.slug} (run: fsd donut list)`);
          }
          return setTaskStatus(current, status, now());
        });
      } catch (error) {
        if (error instanceof FileChangedError) {
          throw changedError(donut, task.file);
        }
        if (error instanceof InvalidDonutFileError) {
          throw invalidError({ ...donut, invalid: { file: task.file, reason: error.reason } });
        }
        throw error;
      }
    });
    io.out(result.changed ? `task ${task.label} ${status}` : `task ${task.label} already ${status}`);
    if (status === 'done' || status === 'skipped') {
      io.out(nextLine(openReason(benchDonut(env, name), 'fry') === null ? 'taste' : 'fry'));
    }
    return EXIT_OK;
  });
}

// ---------------------------------------------------------------------------------------------------------------
// donut takeout | archive

export interface DonutMoveCommandOptions extends DonutCommandOptions {
  run?: Parameters<typeof runDonutMove>[2];
  // The closing gate `takeout` runs before the move; tests replace it.
  gate?: (name: string, io: Io, env: Env) => number;
  // The user said yes: without it, `takeout` only checks.
  yes?: boolean;
}

const takeoutGate = (name: string, io: Io, env: Env): number => checkTakeoutCommand(name, { io, env });

/**
 * `fsd donut takeout|archive <donut>`: moves the donut to the next folder and sets its status. `takeout` moves only
 * when the closing gate passes and with `yes`; without it, it says what it would move, with exit 1. Returns the exit code.
 */
export async function donutMoveCommand(
  command: DonutMoveCommand,
  name: string,
  options: DonutMoveCommandOptions = {},
): Promise<number> {
  const { io, env, now } = contextOf(options);
  let move: DonutMove;
  try {
    if (!hasBakery(env)) {
      throw new DonutError(NOT_ROOT);
    }
    // A repeat after a timeout must see the disk as it is after the recovery of a run that died half way (SPEC 5.5).
    const warnings: string[] = [];
    try {
      recoverRuns(scopePaths('project', env).cache, warnings);
    } finally {
      for (const warning of warnings) {
        io.err(warning);
      }
    }
    const plan = planDonutMove(env, findDonut(env, name), name, command, now());
    if (plan.kind === 'error') {
      throw new DonutError(plan.message);
    }
    if (plan.kind === 'already') {
      io.out(plan.message);
      return EXIT_OK;
    }
    move = plan;
  } catch (error) {
    io.err(
      error instanceof DonutError || error instanceof Stop
        ? error.message
        : `error: ${error instanceof Error ? error.message : String(error)}`,
    );
    return EXIT_FAILED;
  }
  // `fsd donut takeout` moves the donut only when the closing gate passes: the order leaves checked.
  if (command === 'takeout' && (options.gate ?? takeoutGate)(name, io, env) !== EXIT_OK) {
    return EXIT_FAILED;
  }
  if (command === 'takeout' && options.yes !== true) {
    io.err(wouldMoveMessage(move.slug));
    return EXIT_FAILED;
  }
  const outcome = await runDonutMove(env, move, { now, ...options.run });
  for (const warning of outcome.warnings) {
    io.err(warning);
  }
  if (outcome.status === 'done') {
    io.out(outcome.result);
    return EXIT_OK;
  }
  io.err(outcome.message);
  return outcome.status === 'cancelled' ? EXIT_CANCELLED : EXIT_FAILED;
}

// ---------------------------------------------------------------------------------------------------------------
// donut migrate

export interface DonutMigrateCommandOptions extends DonutCommandOptions {
  run?: Parameters<typeof runDonutMigrate>[2];
}

/**
 * `fsd donut migrate`: moves every donut of the old layout to one folder per donut (bakery/kitchen/donut-folder/flavor.md
 * A8, A9, A14), one transaction per donut. A donut that cannot move is undone and named; the others go on.
 *
 * @returns 0 when every donut moved or there was nothing to do, 1 when a donut was not migrated or on an error.
 */
export async function donutMigrateCommand(options: DonutMigrateCommandOptions = {}): Promise<number> {
  const { io, env, now } = contextOf(options);
  let items: MigrateItem[];
  try {
    if (!hasBakery(env)) {
      throw new DonutError(NOT_ROOT);
    }
    const warnings: string[] = [];
    try {
      recoverRuns(scopePaths('project', env).cache, warnings);
    } finally {
      for (const warning of warnings) {
        io.err(warning);
      }
    }
    items = planMigrate(env, now());
  } catch (error) {
    io.err(
      error instanceof DonutError || error instanceof Stop
        ? error.message
        : `error: ${error instanceof Error ? error.message : String(error)}`,
    );
    return EXIT_FAILED;
  }
  if (items.length === 0) {
    io.out('migrate: nothing to do');
    return EXIT_OK;
  }
  let migrated = 0;
  let failed = 0;
  for (const item of items) {
    if (item.kind === 'fail') {
      io.err(`not migrated ${item.slug}: ${item.reason}`);
      failed++;
      continue;
    }
    const outcome = await runDonutMigrate(env, item.plan, { now, ...options.run });
    for (const warning of outcome.warnings) {
      io.err(warning);
    }
    if (outcome.status === 'done') {
      io.out(outcome.result);
      for (const kept of item.plan.kept) {
        io.out(`kept ${kept.from} as ${kept.to}`);
      }
      migrated++;
    } else {
      io.err(`not migrated ${item.plan.slug}: ${outcome.message}`);
      failed++;
    }
  }
  io.out(`migrate: ${migrated} donut(s)`);
  return failed > 0 ? EXIT_FAILED : EXIT_OK;
}

// ---------------------------------------------------------------------------------------------------------------
// donut discard

// The files under a folder, at any depth.
function countFiles(dir: string): number {
  let n = 0;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    n += entry.isDirectory() ? countFiles(join(dir, entry.name)) : 1;
  }
  return n;
}

/**
 * `fsd donut discard <donut> [--yes]`: removes a donut of the bench, whole (bakery/kitchen/donut-folder/flavor.md A6).
 * Without `--yes` it only says what it would remove. Nothing outside `bakery/bench/<donut>/` is ever removed: the folder
 * must be a real folder whose real path is inside `bakery/bench/`.
 *
 * @returns 0 with `removed <donut>`, 1 without `--yes`, for a donut that is not on the bench or on an error.
 */
export function donutDiscardCommand(name: string, yes: boolean, options: DonutCommandOptions = {}): number {
  const { io, env } = contextOf(options);
  return guarded(io, () => {
    if (!hasBakery(env)) {
      throw new DonutError(NOT_ROOT);
    }
    return locked(env, () => {
      const donut = findDonut(env, name);
      if (donut === undefined) {
        throw new DonutError(notFoundMessage(name));
      }
      if (donut.oldLayout) {
        throw new DonutError(oldLayoutMessage(donut.slug));
      }
      if (donut.dir !== 'bench') {
        throw new DonutError(`donut ${donut.slug} is in bakery/${donut.dir}: discard works only in bakery/bench`);
      }
      const bench = bakeryPaths(env).dirs.bench;
      const entry = exists(donut.path);
      const real = entry?.isDirectory() === true ? realpathSync(donut.path) : undefined;
      if (real === undefined || dirname(real) !== realpathSync(bench)) {
        throw new DonutError(`${bakeryRel('bench', donut.slug)} is not a real folder of bakery/bench`);
      }
      if (!yes) {
        throw new DonutError(
          `would remove ${bakeryRel('bench', donut.slug)}/ (${countFiles(real)} files) (run: fsd donut discard ${donut.slug} --yes)`,
        );
      }
      rmSync(real, { recursive: true });
      io.out(`removed ${donut.slug}`);
      return EXIT_OK;
    });
  });
}
