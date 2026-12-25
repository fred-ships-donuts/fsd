import { join } from 'node:path';
import { invalidText, bakeryPaths, openTasks, type Donut, type DonutDir } from '../core/bakery.js';
import type { Env } from '../core/scope.js';
import { setDonutStatus, type DonutStatus } from '../core/donutFiles.js';

// What `fsd donut takeout|archive` decides after reading the disk (SPEC 5.5). Pure: reads nothing, writes nothing. The
// messages of the refusals live here, one copy for the planner and for the task commands.

export type DonutMoveCommand = 'takeout' | 'archive';
/** Every move of a donut folder: the two commands, and `decline`, the move `fsd approve craving` makes. */
export type DonutMoveKind = DonutMoveCommand | 'decline';

export const LIST_ALL = '(run: fsd donut list --all)';

/** A path under `bakery/` for messages: relative to the project, with `/` on every platform. */
export const bakeryRel = (...parts: string[]): string => ['bakery', ...parts].join('/');

/** The refusal for a donut of the old layout (bakery/kitchen/donut-folder/flavor.md A12). */
export const oldLayoutMessage = (slug: string): string => `donut ${slug} uses the old layout (run: fsd donut migrate)`;

/** The refusal for a donut that cannot be read; a donut of the old layout gets {@link oldLayoutMessage}. */
export function invalidMessage(donut: Donut): string {
  if (donut.oldLayout) {
    return oldLayoutMessage(donut.slug);
  }
  const invalid = donut.invalid as NonNullable<Donut['invalid']>;
  const file =
    invalid.file === '.' || invalid.file === donut.slug
      ? bakeryRel(donut.dir, donut.slug)
      : bakeryRel(donut.dir, donut.slug, invalid.file);
  return `donut ${donut.slug} is invalid: ${invalidText(invalid)} (fix ${file} and run again)`;
}

/** The refusal for a donut that does not exist. */
export const notFoundMessage = (name: string): string => `donut ${name} not found ${LIST_ALL}`;

/**
 * The refusal for reading a stage document of a donut: not found, or invalid (the old layout included).
 *
 * @param donut The donut found by its slug, or undefined.
 * @param name The donut as typed.
 * @returns The message, or null when the donut's documents can be read.
 */
export function stageRefusal(donut: Donut | undefined, name: string): string | null {
  if (donut === undefined) {
    return notFoundMessage(name);
  }
  return donut.invalid ? invalidMessage(donut) : null;
}

/** The path of a stage document of a donut for messages, under `bakery/<dir>/<donut>/`. */
export const stageRel = (donut: Donut, file: string): string => bakeryRel(donut.dir, donut.slug, file);

/** The refusal for a task command on a donut that is not on the bench. */
export const notInBenchMessage = (donut: Donut): string =>
  `donut ${donut.slug} is not in bakery/bench: it is in ${bakeryRel(donut.dir)} (run: fsd donut new "<new title>")`;

/** What a check prints for a donut already handed over (in the `rack` or the `fridge`): a fact, with no next step. */
export const settledMessage = (donut: Donut): string =>
  donut.dir === 'fridge'
    ? `donut ${donut.slug} already archived: it is in bakery/fridge, nothing to check`
    : `donut ${donut.slug} already done: it is in bakery/rack, nothing to check`;

/** The refusal for taking out a donut whose Prep is not approved yet (bakery/kitchen/donut-folder/flavor.md A13). */
export const planningMessage = (slug: string): string =>
  `donut ${slug} is planning: approve the Prep first (run: fsd approve prep ${slug})`;

/** The refusal when a file changed between the read and the write. */
export const changedMessage = (path: string): string => `${path} changed while writing, try again`;

export type DonutMovePlan =
  | { kind: 'error'; message: string }
  | { kind: 'already'; message: string }
  | {
      kind: 'move';
      slug: string;
      command: DonutMoveKind;
      from: DonutDir;
      to: DonutDir;
      donutPath: string;
      destination: string;
      metaPath: string;
      // The donut.yaml as it was read, and as it will be written.
      snapshot: string;
      newMetaText: string;
      // Other files written in the same transaction, before the move (the Craving of a declined donut).
      also: Array<{ path: string; content: string; expected: string }>;
      label: string;
    };

const TARGET: Record<DonutMoveCommand, { from: DonutDir; to: DonutDir; status: DonutStatus }> = {
  takeout: { from: 'bench', to: 'rack', status: 'done' },
  archive: { from: 'rack', to: 'fridge', status: 'archived' },
};

/** Order of the checks: not found, invalid, already, wrong folder, then for `takeout` a `planning` donut and open tasks. */
export function planDonutMove(
  env: Env,
  donut: Donut | undefined,
  name: string,
  command: DonutMoveCommand,
  now: Date,
): DonutMovePlan {
  const target = TARGET[command];
  if (!donut) {
    return { kind: 'error', message: notFoundMessage(name) };
  }
  if (donut.invalid) {
    return { kind: 'error', message: invalidMessage(donut) };
  }
  if (donut.dir === target.to) {
    return {
      kind: 'already',
      message: `donut ${donut.slug} already ${command === 'takeout' ? 'taken out' : 'archived'}`,
    };
  }
  if (donut.dir !== target.from) {
    const hint =
      command === 'archive'
        ? donut.dir === 'bench'
          ? `run: fsd donut takeout ${donut.slug}`
          : 'run: fsd donut list --all'
        : 'run: fsd donut new "<new title>"';
    return {
      kind: 'error',
      message: `donut ${donut.slug} is not in ${bakeryRel(target.from)}: it is in ${bakeryRel(donut.dir)} (${hint})`,
    };
  }
  if (command === 'takeout' && donut.status === 'planning') {
    return { kind: 'error', message: planningMessage(donut.slug) };
  }
  if (command === 'takeout') {
    const open = openTasks(donut);
    const first = open[0];
    if (first) {
      return {
        kind: 'error',
        message: `donut ${donut.slug} has open tasks: ${open.map((task) => task.label).join(', ')} (run: fsd fry done ${donut.slug} ${first.label})`,
      };
    }
  }
  const dirs = bakeryPaths(env).dirs;
  const snapshot = donut.metaText as string;
  return {
    kind: 'move',
    slug: donut.slug,
    command,
    from: target.from,
    to: target.to,
    donutPath: donut.path,
    destination: join(dirs[target.to], donut.slug),
    metaPath: donut.metaPath,
    snapshot,
    newMetaText: setDonutStatus(snapshot, target.status, now),
    also: [],
    label: `donut ${donut.slug}`,
  };
}

/** The refusal for the Craving of a donut already in the fridge (bakery/kitchen/donut-folder/flavor.md A4). */
export const inFridgeMessage = (slug: string): string =>
  `donut ${slug} is in bakery/fridge (run: fsd donut new "<new title>")`;

/**
 * The move of a declined Craving (bakery/kitchen/donut-folder/flavor.md A4): the Verdict written, `declined` set and
 * the folder moved from the bench to the fridge, in one transaction.
 *
 * @param env The project.
 * @param donut A readable donut on the bench.
 * @param craving The Craving's path, its text as read and its text with the Verdict.
 * @param now The moment written to `updatedAt`.
 * @returns The move for the engine.
 */
export function planDecline(
  env: Env,
  donut: Donut,
  craving: { path: string; content: string; expected: string },
  now: Date,
): Extract<DonutMovePlan, { kind: 'move' }> {
  const snapshot = donut.metaText as string;
  return {
    kind: 'move',
    slug: donut.slug,
    command: 'decline',
    from: 'bench',
    to: 'fridge',
    donutPath: donut.path,
    destination: join(bakeryPaths(env).dirs.fridge, donut.slug),
    metaPath: donut.metaPath,
    snapshot,
    newMetaText: setDonutStatus(snapshot, 'declined', now),
    also: [craving],
    label: `donut ${donut.slug}`,
  };
}
