import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { VERDICT } from './cravingCheck.js';
import { unfenced } from './flavorCheck.js';
import { exists, readTextOrNull } from './fs.js';
import { isSlug } from './slug.js';
import { scopePaths, type Env } from './scope.js';
import {
  InvalidDonutFileError,
  parsePlan,
  parseTask,
  PLAN_FILE,
  taskLabel,
  taskNumber,
  type TaskStatus,
  type DonutStatus,
} from './donutFiles.js';

// The donuts of `<cwd>/bakery/` (SPEC 4.5): where they live, finding one by slug, and reading a donut into a model.
// Read-only; writing goes through core/fs.ts (one file) or the engine (done/archive).

export const DONUT_DIRS = ['bench', 'rack', 'fridge'] as const;
export type DonutDir = (typeof DONUT_DIRS)[number];

/** The status that belongs to each folder. */
export const DIR_STATUS: Record<DonutDir, DonutStatus> = { bench: 'in_progress', rack: 'done', fridge: 'archived' };

export interface BakeryPaths {
  root: string;
  bakers: string;
  cookbook: string;
  dirs: Record<DonutDir, string>;
}

/** The paths of `bakery/` in the project: its root, `bakers`, `cookbook` and the three donut folders. */
export function bakeryPaths(env: Env): BakeryPaths {
  const root = scopePaths('project', env).bakery;
  return {
    root,
    bakers: join(root, 'bakers'),
    cookbook: join(root, 'cookbook'),
    dirs: { bench: join(root, 'bench'), rack: join(root, 'rack'), fridge: join(root, 'fridge') },
  };
}

/** The project root guard: `donut new` needs `bakery/` or `.fsd/` in the cwd, so an agent does not create `src/bakery/`. */
export function isProjectRoot(env: Env): boolean {
  const paths = scopePaths('project', env);
  return exists(paths.bakery)?.isDirectory() === true || exists(paths.fsd)?.isDirectory() === true;
}

/** Whether the project has a `bakery/` directory. */
export const hasBakery = (env: Env): boolean => exists(bakeryPaths(env).root)?.isDirectory() === true;

export interface Task {
  number: number;
  label: string;
  file: string;
  path: string;
  text: string;
  title?: string;
  status?: TaskStatus;
  // Why the task cannot be read; a task like this makes the whole donut invalid.
  invalid?: string;
}

export interface Invalid {
  // The file to fix, relative to the donut folder: `.` is the folder itself, and the slug is the folder's own entry in
  // bakery/<dir> (a link or a file).
  file: string;
  reason: string;
}

export interface Donut {
  slug: string;
  dir: DonutDir;
  path: string;
  planPath: string;
  // The prep.md text as read (undefined when it could not be read).
  planText?: string;
  title?: string;
  status?: DonutStatus;
  // In number order. Undefined when the folder could not be listed.
  tasks?: Task[];
  invalid?: Invalid;
}

/** Why a donut is invalid, as `<file>: <reason>`. */
export const invalidText = (invalid: Invalid): string => `${invalid.file}: ${invalid.reason}`;

const reasonOf = (error: unknown): string =>
  error instanceof InvalidDonutFileError
    ? error.reason
    : `cannot be read (${(error as NodeJS.ErrnoException).code ?? String(error)})`;

// The entries of a folder that are visible (names starting with `.` are temporaries or the user's own). Throws when
// the folder cannot be listed.
function visibleEntries(dir: string): Array<{ name: string; isDir: boolean; isLink: boolean }> {
  return readdirSync(dir, { withFileTypes: true })
    .filter((entry) => !entry.name.startsWith('.'))
    .map((entry) => ({ name: entry.name, isDir: entry.isDirectory(), isLink: entry.isSymbolicLink() }));
}

const SYMLINK = 'is a symbolic link';

// The entries of bakery/<dir> that can be donuts: folders, links and files named like a donut (a link or a file is shown as
// invalid, never followed), so the list shows every name that `donut new` refuses. Other loose files (README.md) are
// ignored (SPEC 4.5). None when the folder does not exist or cannot be listed.
function donutFolders(dir: string): string[] {
  try {
    return visibleEntries(dir)
      .filter((entry) => entry.isDir || entry.isLink || isSlug(entry.name))
      .map((entry) => entry.name)
      .sort();
  } catch {
    return [];
  }
}

// The real folders of a directory named like a donut; none when it does not exist or cannot be listed.
function slugFolders(dir: string): string[] {
  try {
    return visibleEntries(dir)
      .filter((entry) => entry.isDir && isSlug(entry.name))
      .map((entry) => entry.name);
  } catch {
    return [];
  }
}

// Whether the Craving of a Kitchen folder carries a `not now` or `do not build` verdict.
function declined(kitchen: string): boolean {
  const text = readTextOrNull(join(kitchen, 'craving.md')) ?? '';
  const verdict = unfenced(text)
    .map((line) => VERDICT.exec(line.text)?.[1])
    .find((value) => value !== undefined);
  return verdict !== undefined && /^(not now|do not build)$/i.test(verdict);
}

/**
 * The donuts in progress (bakery/kitchen/expediter/flavor.md): a folder in `bakery/kitchen/` or `bakery/bench/`, none in
 * `bakery/rack/` or `bakery/fridge/`, and no declined verdict in the Craving.
 *
 * @param env The project.
 * @returns Their slugs, sorted.
 */
export function donutsInProgress(env: Env): string[] {
  const paths = bakeryPaths(env);
  const kitchen = join(paths.root, 'kitchen');
  const done = new Set([...slugFolders(paths.dirs.rack), ...slugFolders(paths.dirs.fridge)]);
  const names = new Set([...slugFolders(kitchen), ...slugFolders(paths.dirs.bench)]);
  return [...names].filter((name) => !done.has(name) && !declined(join(kitchen, name))).sort();
}

/**
 * The donut a command works on: the one named, or the only donut in progress when none is.
 *
 * @param env The project.
 * @param name The donut as typed, or undefined when it was omitted.
 * @returns The name, or the message that stops the command.
 */
export function donutOrOnly(env: Env, name: string | undefined): { name: string } | { error: string } {
  if (name !== undefined) {
    return { name };
  }
  const names = donutsInProgress(env);
  if (names.length === 1) {
    return { name: names[0]! };
  }
  return {
    error:
      names.length === 0
        ? 'no donut in progress: name one'
        : `more than one donut in progress (${names.join(', ')}): name one`,
  };
}

// Throws when the donut folder cannot be listed: "no tasks" must never stand for "tasks not read".
function readTasks(donutPath: string): Task[] {
  const tasks: Task[] = [];
  for (const { name, isDir, isLink } of visibleEntries(donutPath)) {
    const number = taskNumber(name);
    if (number === undefined || isDir) {
      continue;
    }
    const path = join(donutPath, name);
    const task: Task = { number, label: taskLabel(number), file: name, path, text: '' };
    // A link would make the CLI read and rewrite a file outside the donut; numbering starts at 01.
    if (isLink) {
      task.invalid = SYMLINK;
    } else if (number === 0) {
      task.invalid = 'task numbers start at 01';
    }
    if (task.invalid) {
      tasks.push(task);
      continue;
    }
    try {
      task.text = readFileSync(path, 'utf8');
      const fields = parseTask(task.text);
      task.title = fields.title;
      task.status = fields.status;
    } catch (error) {
      task.invalid = reasonOf(error);
    }
    tasks.push(task);
  }
  return tasks.sort((a, b) => a.number - b.number || (a.file < b.file ? -1 : 1));
}

/**
 * Reads the donut in `bakery/<dir>/<slug>/`. Never throws: what is wrong goes in `invalid`. A name that is not a slug is
 * not read at all (`../x` would leave bakery/), only reported.
 */
export function readDonut(env: Env, dir: DonutDir, slug: string): Donut {
  const path = join(bakeryPaths(env).dirs[dir], slug);
  const planPath = join(path, PLAN_FILE);
  const donut: Donut = { slug, dir, path, planPath };
  const fail = (file: string, reason: string): Donut => {
    donut.invalid ??= { file, reason };
    return donut;
  };
  if (!isSlug(slug)) {
    return fail('.', 'the folder name is not a donut name (lowercase letters, digits and -)');
  }
  // A linked folder would make the CLI read and write outside bakery/.
  const entry = exists(path);
  if (entry?.isSymbolicLink()) {
    return fail(slug, SYMLINK);
  }
  if (entry && !entry.isDirectory()) {
    return fail(slug, 'is not a folder');
  }

  try {
    if (exists(planPath)?.isSymbolicLink()) {
      throw new InvalidDonutFileError(SYMLINK);
    }
    donut.planText = readFileSync(planPath, 'utf8');
    const plan = parsePlan(donut.planText);
    donut.title = plan.title;
    donut.status = plan.status;
  } catch (error) {
    const missing = (error as NodeJS.ErrnoException).code === 'ENOENT';
    fail(PLAN_FILE, missing ? 'is missing' : reasonOf(error));
  }

  try {
    donut.tasks = readTasks(path);
  } catch (error) {
    fail('.', `the donut folder ${reasonOf(error)}`);
  }
  if (donut.invalid || !donut.tasks) {
    return donut;
  }

  if (donut.status !== DIR_STATUS[dir]) {
    return fail(PLAN_FILE, `status ${donut.status} does not match bakery/${dir}`);
  }
  const broken = donut.tasks.find((task) => task.invalid !== undefined);
  if (broken) {
    return fail(broken.file, broken.invalid as string);
  }
  const repeated = donut.tasks.find((task, index) => index > 0 && donut.tasks?.[index - 1]?.number === task.number);
  if (repeated) {
    return fail(repeated.file, `task number ${repeated.label} is used by more than one file`);
  }
  return donut;
}

/**
 * The folders that hold an entry with this slug, in bench, rack, fridge order. Any entry counts (a folder, a link, a
 * file), so `donut new` never writes through a link and a link is reported instead of ignored.
 */
export function locateDonut(env: Env, slug: string): DonutDir[] {
  if (!isSlug(slug)) {
    return [];
  }
  const { dirs } = bakeryPaths(env);
  return DONUT_DIRS.filter((dir) => exists(join(dirs[dir], slug)) !== undefined);
}

/**
 * The donut with this slug, or undefined when there is none (or `slug` is not a slug, so it can never leave bakery/). A slug in more than one folder is invalid (the folder
 * names are unique in all of bakery/).
 */
export function findDonut(env: Env, slug: string): Donut | undefined {
  const found = locateDonut(env, slug);
  const first = found[0];
  if (first === undefined) {
    return undefined;
  }
  const donut = readDonut(env, first, slug);
  if (found.length > 1) {
    donut.invalid = {
      file: PLAN_FILE,
      reason: `the donut is in more than one folder: ${found.map((dir) => `bakery/${dir}`).join(', ')}`,
    };
  }
  return donut;
}

/** The donuts of the given folders, in that folder order and by slug inside each. Never throws. */
export function listDonuts(env: Env, dirs: readonly DonutDir[]): Donut[] {
  const paths = bakeryPaths(env);
  const donuts: Donut[] = [];
  for (const dir of dirs) {
    for (const slug of donutFolders(paths.dirs[dir])) {
      const donut = readDonut(env, dir, slug);
      const elsewhere = locateDonut(env, slug).filter((other) => other !== dir);
      if (elsewhere.length > 0) {
        donut.invalid = {
          file: PLAN_FILE,
          reason: `the donut is also in ${elsewhere.map((other) => `bakery/${other}`).join(', ')}`,
        };
      }
      donuts.push(donut);
    }
  }
  return donuts;
}

export interface TaskCounts {
  total: number;
  done: number;
  skipped: number;
  pending: number;
  inProgress: number;
}

/** The task counts of a donut, or null when its prep.md or any of its tasks could not be read (SPEC 5.5, `--json`). */
export function taskCounts(donut: Donut): TaskCounts | null {
  if (donut.status === undefined || !donut.tasks || donut.tasks.some((task) => task.status === undefined)) {
    return null;
  }
  const counts: TaskCounts = { total: donut.tasks.length, done: 0, skipped: 0, pending: 0, inProgress: 0 };
  for (const task of donut.tasks) {
    if (task.status === 'done') {
      counts.done++;
    } else if (task.status === 'skipped') {
      counts.skipped++;
    } else if (task.status === 'pending') {
      counts.pending++;
    } else {
      counts.inProgress++;
    }
  }
  return counts;
}

/** The tasks that are neither done nor skipped (what blocks `donut takeout`). */
export const openTasks = (donut: Donut): Task[] =>
  (donut.tasks ?? []).filter((task) => task.status !== 'done' && task.status !== 'skipped');

/** The next task number: the highest one plus one (numbers left free are not reused). */
export const nextTaskNumber = (donut: Donut): number =>
  Math.max(0, ...(donut.tasks ?? []).map((task) => task.number)) + 1;

/** The task with number `n` (1 and 01 are the same). */
export const findTask = (donut: Donut, n: number): Task | undefined => donut.tasks?.find((task) => task.number === n);
