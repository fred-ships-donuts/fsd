import { readdirSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { approvalSha } from './approval.js';
import {
  bakeryPaths,
  declined,
  DONUT_DIRS,
  locateDonut,
  oldLayout,
  type BakeryPaths,
  type DonutDir,
} from './bakery.js';
import {
  DONUT_FILE,
  FRY_DIR,
  freeName,
  hasFrontmatter,
  InvalidDonutFileError,
  newDonut,
  oldTaskName,
  PLAN_FILE,
  splitOldPlan,
  type DonutStatus,
} from './donutFiles.js';
import { exists, readTextOrNull } from './fs.js';
import { isSlug } from './slug.js';
import type { Env } from './scope.js';

// What `fsd donut migrate` moves (bakery/kitchen/donut-folder/flavor.md A8, A9, A14): for each donut of the old layout,
// its Kitchen documents into its folder, its root tasks into `fry/`, and its `prep.md` frontmatter into `donut.yaml`.
// Reads the disk and writes nothing; the engine runs each plan as one transaction.

/** One file moved, as paths on disk. */
export interface MigrateMove {
  from: string;
  to: string;
}

/** What one donut needs to leave the old layout. */
export interface MigratePlan {
  slug: string;
  dir: DonutDir;
  // The donut folder, created when it does not exist yet.
  folder: string;
  moves: MigrateMove[];
  // The moves that took a free name, as paths relative to the project (`kept <from> as <to>`).
  kept: MigrateMove[];
  writes: Array<{ path: string; content: string; expected: string | null }>;
  // The Kitchen folder, removed when it is left empty.
  kitchen?: string;
}

export type MigrateItem = { kind: 'plan'; plan: MigratePlan } | { kind: 'fail'; slug: string; reason: string };

class MigrateRefusal extends Error {}

const rel = (paths: BakeryPaths, path: string): string =>
  `bakery/${path
    .slice(paths.root.length + 1)
    .split(/[\\/]/)
    .join('/')}`;

// The names in a folder, dot-files included; none when it does not exist.
function namesIn(folder: string): string[] {
  try {
    return readdirSync(folder);
  } catch {
    return [];
  }
}

// The title of a donut that only has Kitchen documents: the one its Craving heading names, or its slug.
function kitchenTitle(kitchen: string, slug: string): string {
  const heading = /^# [^\n:]*:\s*(.+)$/m.exec(readTextOrNull(join(kitchen, 'craving.md')) ?? '')?.[1]?.trim();
  return heading === undefined || heading === '' ? slug : heading;
}

// The slugs that may hold the old layout: the folders and links of `bakery/kitchen/` and the donut folders.
function candidates(paths: BakeryPaths): string[] {
  const names = new Set<string>();
  for (const folder of [paths.kitchen, ...DONUT_DIRS.map((dir) => paths.dirs[dir])]) {
    try {
      for (const entry of readdirSync(folder, { withFileTypes: true })) {
        if ((entry.isDirectory() || entry.isSymbolicLink()) && isSlug(entry.name)) {
          names.add(entry.name);
        }
      }
    } catch {
      // A folder that does not exist holds nothing to migrate.
    }
  }
  return [...names].sort();
}

function planOne(env: Env, paths: BakeryPaths, slug: string, now: Date): MigratePlan {
  const located = locateDonut(env, slug);
  if (located.length > 1) {
    throw new MigrateRefusal(
      `the donut is in more than one folder: ${located.map((dir) => `bakery/${dir}`).join(', ')}`,
    );
  }
  const kitchen = join(paths.kitchen, slug);
  const kitchenEntry = exists(kitchen);
  if (kitchenEntry?.isSymbolicLink()) {
    throw new MigrateRefusal(`${rel(paths, kitchen)} is a symbolic link`);
  }
  const dir: DonutDir = located[0] ?? (kitchenEntry !== undefined && declined(kitchen) ? 'fridge' : 'bench');
  const folder = join(paths.dirs[dir], slug);
  const folderEntry = exists(folder);
  if (folderEntry !== undefined && !folderEntry.isDirectory()) {
    throw new MigrateRefusal(
      `${rel(paths, folder)} ${folderEntry.isSymbolicLink() ? 'is a symbolic link' : 'is not a folder'}`,
    );
  }
  const plan: MigratePlan = { slug, dir, folder, moves: [], kept: [], writes: [] };
  const move = (from: string, to: string, renamed: boolean): void => {
    plan.moves.push({ from, to });
    if (renamed) {
      plan.kept.push({ from: rel(paths, from), to: rel(paths, to) });
    }
  };

  // The Kitchen documents go to the donut folder; a name already there takes the first free suffix.
  // A task there goes to `fry/` with the ones of the folder root.
  const taken = new Set(namesIn(folder));
  const tasks = [...taken].sort().map((name) => join(folder, name));
  let prepSource = join(folder, PLAN_FILE);
  if (kitchenEntry !== undefined) {
    if (!kitchenEntry.isDirectory()) {
      throw new MigrateRefusal(`${rel(paths, kitchen)} is not a folder`);
    }
    for (const entry of readdirSync(kitchen, { withFileTypes: true })) {
      const from = join(kitchen, entry.name);
      if (entry.isSymbolicLink()) {
        throw new MigrateRefusal(`${rel(paths, from)} is a symbolic link`);
      }
      if (entry.isDirectory()) {
        throw new MigrateRefusal(`${rel(paths, from)} is a folder`);
      }
      if (oldTaskName(entry.name) !== undefined) {
        tasks.push(from);
        continue;
      }
      const name = freeName(entry.name, (candidate) => taken.has(candidate));
      taken.add(name);
      if (name === PLAN_FILE) {
        prepSource = from;
      }
      move(from, join(folder, name), name !== entry.name);
    }
    plan.kitchen = kitchen;
  }

  // The tasks go to `fry/`: the ones at the folder root first, so they keep their name.
  const fry = join(folder, FRY_DIR);
  if (exists(fry)?.isSymbolicLink()) {
    throw new MigrateRefusal(`${rel(paths, fry)} is a symbolic link`);
  }
  const fryTaken = new Set(namesIn(fry));
  for (const from of tasks) {
    const wanted = oldTaskName(basename(from));
    if (wanted === undefined) {
      continue;
    }
    const to = freeName(wanted, (candidate) => fryTaken.has(candidate));
    fryTaken.add(to);
    move(from, join(fry, to), to !== wanted);
  }

  // The status leaves the `prep.md` frontmatter for `donut.yaml`, with the approval of the Prep unchanged. A `donut.yaml`
  // already there is the status of the donut: it stays, and only the frontmatter goes.
  const prepPath = join(folder, PLAN_FILE);
  const prep = taken.has(PLAN_FILE) ? readFileSync(prepSource, 'utf8') : null;
  const hasDonutFile = taken.has(DONUT_FILE);
  if (prep !== null && hasFrontmatter(prep)) {
    let split: { donut: string; plan: string };
    try {
      split = splitOldPlan(prep);
    } catch (error) {
      throw new MigrateRefusal(
        `${rel(paths, prepSource)}: ${error instanceof InvalidDonutFileError ? error.reason : String(error)}`,
      );
    }
    if (approvalSha(split.plan) !== approvalSha(prep)) {
      throw new MigrateRefusal(`${rel(paths, prepSource)}: its approval would change`);
    }
    if (!hasDonutFile) {
      plan.writes.push({ path: join(folder, DONUT_FILE), content: split.donut, expected: null });
    }
    plan.writes.push({ path: prepPath, content: split.plan, expected: prep });
  } else if (!hasDonutFile) {
    const status: DonutStatus = { bench: 'planning', rack: 'done', fridge: 'declined' }[dir] as DonutStatus;
    const title = kitchenEntry !== undefined ? kitchenTitle(kitchen, slug) : slug;
    plan.writes.push({ path: join(folder, DONUT_FILE), content: newDonut(title, status, now), expected: null });
  }
  return plan;
}

/**
 * What `fsd donut migrate` has to do: one plan per donut of the old layout, or the reason it cannot move. A donut
 * already in the new layout is left out, so a second run has nothing to do.
 *
 * @param env The project.
 * @param now The moment written to a new `donut.yaml`.
 * @returns The plans and refusals, by slug.
 */
export function planMigrate(env: Env, now: Date): MigrateItem[] {
  const paths = bakeryPaths(env);
  const items: MigrateItem[] = [];
  for (const slug of candidates(paths)) {
    if (!oldLayout(env, slug)) {
      continue;
    }
    try {
      items.push({ kind: 'plan', plan: planOne(env, paths, slug, now) });
    } catch (error) {
      items.push({ kind: 'fail', slug, reason: error instanceof Error ? error.message : String(error) });
    }
  }
  return items;
}
