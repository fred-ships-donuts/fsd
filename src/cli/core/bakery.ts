import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { VERDICT } from './cravingCheck.js';
import { unfenced } from './flavorCheck.js';
import { exists, readTextOrNull } from './fs.js';
import { isSlug } from './slug.js';
import { scopePaths, type Env } from './scope.js';
import {
  DONUT_FILE,
  FRY_DIR,
  hasFrontmatter,
  InvalidDonutFileError,
  oldTaskName,
  parseDonut,
  parseTask,
  PLAN_FILE,
  taskLabel,
  taskNumber,
  type TaskStatus,
  type DonutStatus,
} from './donutFiles.js';

// The donuts of `<cwd>/bakery/` (bakery/kitchen/donut-folder/flavor.md): one folder per donut, in `bench`, `rack` or
// `fridge`, that holds every document of the delivery. Finding one by slug, and reading a donut into a model.
// Read-only; writing goes through core/fs.ts (one file) or the engine (moves and migrate).

export const DONUT_DIRS = ['bench', 'rack', 'fridge'] as const;
export type DonutDir = (typeof DONUT_DIRS)[number];
/** Where a donut was found: one of its folders, or `kitchen` for a donut of the old layout that lives only there. */
export type DonutPlace = DonutDir | 'kitchen';

/** The statuses that belong to each folder. */
export const DIR_STATUSES: Record<DonutDir, readonly DonutStatus[]> = {
  bench: ['planning', 'in_progress'],
  rack: ['done'],
  fridge: ['archived', 'declined'],
};

/** The reason of a donut in the old layout: Kitchen documents, a `prep.md` frontmatter or tasks at the folder root. */
export const OLD_LAYOUT = 'uses the old layout';

export interface BakeryPaths {
  root: string;
  bakers: string;
  cookbook: string;
  kitchen: string;
  dirs: Record<DonutDir, string>;
}

/** The paths of `bakery/` in the project: its root, `bakers`, `cookbook`, `kitchen` and the three donut folders. */
export function bakeryPaths(env: Env): BakeryPaths {
  const root = scopePaths('project', env).bakery;
  return {
    root,
    bakers: join(root, 'bakers'),
    cookbook: join(root, 'cookbook'),
    kitchen: join(root, 'kitchen'),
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
  dir: DonutPlace;
  path: string;
  // The donut.yaml, and its text as read (undefined when it could not be read).
  metaPath: string;
  metaText?: string;
  title?: string;
  status?: DonutStatus;
  // In number order. Undefined when the folder could not be listed.
  tasks?: Task[];
  invalid?: Invalid;
  // True when the donut is in the old layout: every command but `fsd donut migrate` and `list` refuses it.
  oldLayout?: boolean;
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

/**
 * Whether the Craving of a folder carries a `not now` or `do not build` verdict.
 *
 * @param folder The folder that holds the `craving.md`.
 * @returns True when the delivery was declined.
 */
export function declined(folder: string): boolean {
  const text = readTextOrNull(join(folder, 'craving.md')) ?? '';
  const verdict = unfenced(text)
    .map((line) => VERDICT.exec(line.text)?.[1])
    .find((value) => value !== undefined);
  return verdict !== undefined && /^(not now|do not build)$/i.test(verdict);
}

/**
 * The donuts in progress (bakery/kitchen/expediter/flavor.md): a folder in `bakery/bench/`, or in `bakery/kitchen/` for
 * the old layout, none in `bakery/rack/` or `bakery/fridge/`, and no declined verdict in a Kitchen Craving.
 *
 * @param env The project.
 * @returns Their slugs, sorted.
 */
export function donutsInProgress(env: Env): string[] {
  const paths = bakeryPaths(env);
  const done = new Set([...slugFolders(paths.dirs.rack), ...slugFolders(paths.dirs.fridge)]);
  const names = new Set([...slugFolders(paths.kitchen), ...slugFolders(paths.dirs.bench)]);
  return [...names].filter((name) => !done.has(name) && !declined(join(paths.kitchen, name))).sort();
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

// The tasks in `fry/`; none when there is no `fry/`. Throws when `fry/` cannot be listed or is not a real folder: "no
// tasks" must never stand for "tasks not read".
function readTasks(donutPath: string): Task[] {
  const fryPath = join(donutPath, FRY_DIR);
  const entry = exists(fryPath);
  if (entry === undefined) {
    return [];
  }
  if (entry.isSymbolicLink()) {
    throw new InvalidDonutFileError(`${FRY_DIR} ${SYMLINK}`);
  }
  if (!entry.isDirectory()) {
    throw new InvalidDonutFileError(`${FRY_DIR} is not a folder`);
  }
  const tasks: Task[] = [];
  for (const { name, isDir, isLink } of visibleEntries(fryPath)) {
    const number = taskNumber(name);
    if (number === undefined || isDir) {
      continue;
    }
    const path = join(fryPath, name);
    const task: Task = { number, label: taskLabel(number), file: `${FRY_DIR}/${name}`, path, text: '' };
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
  const metaPath = join(path, DONUT_FILE);
  const donut: Donut = { slug, dir, path, metaPath };
  const fail = (file: string, reason: string): Donut => {
    donut.invalid ??= { file, reason };
    return donut;
  };
  if (!isSlug(slug)) {
    return fail('.', 'the folder name is not a donut name (lowercase letters, numbers and -)');
  }
  // A linked folder would make the CLI read and write outside bakery/.
  const entry = exists(path);
  if (entry?.isSymbolicLink()) {
    return fail(slug, SYMLINK);
  }
  if (entry && !entry.isDirectory()) {
    return fail(slug, 'is not a folder');
  }
  if (oldLayout(env, slug)) {
    donut.oldLayout = true;
    return fail('.', OLD_LAYOUT);
  }

  try {
    if (exists(metaPath)?.isSymbolicLink()) {
      throw new InvalidDonutFileError(SYMLINK);
    }
    donut.metaText = readFileSync(metaPath, 'utf8');
    const fields = parseDonut(donut.metaText);
    donut.title = fields.title;
    donut.status = fields.status;
  } catch (error) {
    const missing = (error as NodeJS.ErrnoException).code === 'ENOENT';
    fail(DONUT_FILE, missing ? 'is missing' : reasonOf(error));
  }

  try {
    donut.tasks = readTasks(path);
  } catch (error) {
    if (error instanceof InvalidDonutFileError) {
      fail(FRY_DIR, error.reason.replace(`${FRY_DIR} `, ''));
    } else {
      fail('.', `the donut folder ${reasonOf(error)}`);
    }
  }
  if (donut.invalid || !donut.tasks) {
    return donut;
  }

  if (!DIR_STATUSES[dir].includes(donut.status as DonutStatus)) {
    return fail(DONUT_FILE, `status ${donut.status} does not match bakery/${dir}`);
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

// Whether a donut folder holds the old layout: a task at its root, or a `prep.md` with no `donut.yaml` or with a
// frontmatter.
function oldFolder(folder: string): boolean {
  let names: string[];
  try {
    names = readdirSync(folder);
  } catch {
    return false;
  }
  if (names.some((name) => oldTaskName(name) !== undefined)) {
    return true;
  }
  if (!names.includes(PLAN_FILE)) {
    return false;
  }
  if (!names.includes(DONUT_FILE)) {
    return true;
  }
  try {
    return hasFrontmatter(readFileSync(join(folder, PLAN_FILE), 'utf8'));
  } catch {
    return false;
  }
}

// A real folder or a link named after the donut in `bakery/kitchen/`: its documents of the old layout.
function kitchenEntry(env: Env, slug: string): boolean {
  const entry = exists(join(bakeryPaths(env).kitchen, slug));
  return entry !== undefined && (entry.isDirectory() || entry.isSymbolicLink());
}

/**
 * Whether a donut is in the old layout (bakery/kitchen/donut-folder/flavor.md A12): a folder `bakery/kitchen/<slug>/`,
 * or a donut folder with a `prep.md` frontmatter, a `prep.md` and no `donut.yaml`, or a `fry-<NN>-<slug>.yaml` at its
 * root. Checked before anything else is read, by every command that reads a donut.
 *
 * @param env The project.
 * @param slug The donut.
 * @returns True when `fsd donut migrate` still has to move it.
 */
export function oldLayout(env: Env, slug: string): boolean {
  if (!isSlug(slug)) {
    return false;
  }
  if (kitchenEntry(env, slug)) {
    return true;
  }
  const { dirs } = bakeryPaths(env);
  return DONUT_DIRS.some((dir) => {
    const folder = join(dirs[dir], slug);
    return exists(folder)?.isDirectory() === true && oldFolder(folder);
  });
}

// A donut of the old layout that lives only in `bakery/kitchen/`.
function kitchenDonut(env: Env, slug: string): Donut {
  const path = join(bakeryPaths(env).kitchen, slug);
  return {
    slug,
    dir: 'kitchen',
    path,
    metaPath: join(path, DONUT_FILE),
    oldLayout: true,
    invalid: { file: '.', reason: OLD_LAYOUT },
  };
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
    return isSlug(slug) && kitchenEntry(env, slug) ? kitchenDonut(env, slug) : undefined;
  }
  const donut = readDonut(env, first, slug);
  if (found.length > 1 && !donut.oldLayout) {
    donut.invalid = {
      file: DONUT_FILE,
      reason: `the donut is in more than one folder: ${found.map((dir) => `bakery/${dir}`).join(', ')}`,
    };
  }
  return donut;
}

/**
 * The donuts of the given folders, in that folder order and by slug inside each, then the donuts of the old layout that
 * live only in `bakery/kitchen/`. Never throws.
 */
export function listDonuts(env: Env, dirs: readonly DonutDir[]): Donut[] {
  const paths = bakeryPaths(env);
  const donuts: Donut[] = [];
  for (const dir of dirs) {
    for (const slug of donutFolders(paths.dirs[dir])) {
      const donut = readDonut(env, dir, slug);
      const elsewhere = locateDonut(env, slug).filter((other) => other !== dir);
      if (elsewhere.length > 0 && !donut.oldLayout) {
        donut.invalid = {
          file: DONUT_FILE,
          reason: `the donut is also in ${elsewhere.map((other) => `bakery/${other}`).join(', ')}`,
        };
      }
      donuts.push(donut);
    }
  }
  for (const slug of slugFolders(paths.kitchen).sort()) {
    if (locateDonut(env, slug).length === 0) {
      donuts.push(kitchenDonut(env, slug));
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

/** The task counts of a donut, or null when its donut.yaml or any of its tasks could not be read (SPEC 5.5, `--json`). */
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
