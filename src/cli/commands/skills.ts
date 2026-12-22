import { findSkill, listSkills, skillVersion } from '../core/catalog.js';
import { readRegistry, skillState, type SkillState } from '../core/registry.js';
import type { Scope } from '../core/scope.js';
import { EXIT_FAILED, EXIT_OK } from '../exitCodes.js';
import { planInstall } from '../plan/install.js';
import { planUninstall } from '../plan/uninstall.js';
import { runSkillPlans, skillsContext, type SkillsCommandOptions } from './skillPlans.js';

// `fsd install skill`, `fsd remove skill` and `fsd list skill`: what the wizard does, without a TTY, for scripts and
// agents. Install and remove go through the same plans and run as the wizard (SPEC 6.2 and 6.8).

/** The scope flag of `install skill` and `remove skill`. */
export interface ScopeOption {
  // The global scope (~) instead of the project (the current directory).
  global?: boolean;
}

const scopeOf = (options: ScopeOption): Scope => (options.global === true ? 'global' : 'project');
const NOT_A_PROJECT = 'the current directory is your home: run from a project folder, or use --global';

/**
 * `fsd install skill [name...]`: installs or upgrades skills of the catalog in one scope, with the base structure, as
 * the wizard's Install flow. With no name, every skill of the catalog.
 *
 * @param names The skills to install; empty means every skill of the catalog.
 * @param options `global` for the global scope, `force` to replace a skill of the same name that is not ours.
 * @returns 0, 1 when any skill failed, 130 when cancelled.
 */
export async function installSkillsCommand(
  names: string[],
  options: SkillsCommandOptions & ScopeOption = {},
): Promise<number> {
  const context = skillsContext(options);
  const scope = scopeOf(options);
  if (scope === 'project' && context.env.cwd === context.env.home) {
    context.io.err(NOT_A_PROJECT);
    return EXIT_FAILED;
  }
  const unknown = names.find((name) => !findSkill(name));
  if (unknown) {
    context.io.err(`skill ${unknown} not found in catalog (run: fsd list skill)`);
    return EXIT_FAILED;
  }
  const wanted = names.length > 0 ? names : listSkills().map((skill) => skill.name);
  const onConflict = context.force ? ('replace' as const) : ('keep' as const);
  return runSkillPlans({ ...context, scopes: [scope] }, () =>
    planInstall(
      scope,
      wanted.map((name) => ({ name, onConflict })),
      context.env,
      { ensureBase: true },
    ),
  );
}

/**
 * `fsd remove skill <name...>`: removes installed skills from one scope, as the wizard's Remove flow: the registered
 * folder, our link and the entry.
 *
 * @param names The skills to remove.
 * @param options `global` for the global scope.
 * @returns 0, 1 when any skill failed, 130 when cancelled.
 */
export async function removeSkillsCommand(
  names: string[],
  options: SkillsCommandOptions & ScopeOption = {},
): Promise<number> {
  const context = skillsContext(options);
  const scope = scopeOf(options);
  if (scope === 'project' && context.env.cwd === context.env.home) {
    context.io.err(NOT_A_PROJECT);
    return EXIT_FAILED;
  }
  return runSkillPlans({ ...context, scopes: [scope] }, () => planUninstall(scope, names, context.env));
}

/** One skill of the catalog and its state in each scope, as `fsd list skill --json` prints it. */
export interface SkillListRow {
  name: string;
  version: string | null;
  global: SkillState;
  project: SkillState;
}

/**
 * `fsd list skill`: every skill of the catalog with its version and its state in the global and the project scope.
 *
 * @param options `json` prints one object `{ schema: 1, skills: [...] }`, the format an agent reads.
 * @returns 0.
 */
export function listSkillsCommand(options: SkillsCommandOptions & { json?: boolean } = {}): number {
  const context = skillsContext(options);
  const global = readRegistry('global', context.env).skills;
  const project = context.env.cwd === context.env.home ? {} : readRegistry('project', context.env).skills;
  const rows: SkillListRow[] = listSkills().map((skill) => {
    const version = skillVersion(skill) ?? null;
    return {
      name: skill.name,
      version,
      global: skillState(global[skill.name], version ?? '0.0.0'),
      project: skillState(project[skill.name], version ?? '0.0.0'),
    };
  });
  if (options.json === true) {
    context.io.out(JSON.stringify({ schema: 1, skills: rows }));
    return EXIT_OK;
  }
  const width = Math.max(...rows.map((row) => row.name.length), 4);
  const versionWidth = Math.max(...rows.map((row) => (row.version ?? '-').length), 7);
  for (const row of rows) {
    context.io.out(
      `${row.name.padEnd(width)}  ${(row.version ?? '-').padEnd(versionWidth)}  global: ${row.global.padEnd(13)}  project: ${row.project}`,
    );
  }
  return EXIT_OK;
}
