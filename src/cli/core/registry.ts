import { existsSync, readFileSync } from 'node:fs';
import { compareVersions } from './semver.js';
import { realEnv, scopePaths, type Env, type Scope } from './scope.js';

// installed.json of a scope (SPEC 4.4): what fsd installed there. Only the run (engine/run.ts) writes it.

/** One installed skill in `installed.json`: where it is, its version, when, its link and its fingerprint. */
export interface Entry {
  scope: Scope;
  version: string;
  path: string;
  installedAt: string;
  updatedAt: string;
  // false = installed without the link in .claude/skills (an original was kept there); absent = linked.
  linked?: boolean;
  // The contentHash of the folder as fsd wrote it; absent in entries written before it existed.
  contentHash?: string;
}

export interface Registry {
  schema: 1;
  skills: Record<string, Entry>;
  // The hash of the rule as fsd wrote it (core/rule.ts); absent when fsd wrote none.
  rule?: string;
}

export type SkillState = 'not installed' | 'up to date' | 'outdated' | 'missing';

const empty = (): Registry => ({ schema: 1, skills: {} });

/**
 * Reads `installed.json` of a scope. Never throws: a missing or unreadable file is an empty registry (a run refuses
 * to write over an unreadable one, see {@link registryProblem}). The `lang` of
 * entries written by older versions is dropped on read, so it is never written back.
 *
 * @param scope The scope whose registry is read.
 * @param env Where the scopes live.
 * @returns The registry, `schema: 1`.
 */
export function readRegistry(scope: Scope, env: Env = realEnv()): Registry {
  try {
    const data = JSON.parse(readFileSync(scopePaths(scope, env).installed, 'utf8')) as Partial<Registry>;
    if (data.schema !== 1 || typeof data.skills !== 'object' || data.skills === null) {
      return empty();
    }
    const skills: Record<string, Entry> = {};
    for (const [name, entry] of Object.entries(data.skills)) {
      const { lang: _lang, ...rest } = entry as Entry & { lang?: unknown };
      skills[name] = rest;
    }
    return { schema: 1, skills, ...(typeof data.rule === 'string' ? { rule: data.rule } : {}) };
  } catch {
    return empty();
  }
}

/**
 * Why `installed.json` of a scope cannot be written over, or `undefined` when it can. A missing file is fine; a file
 * that is not JSON, has no `skills` map, or was written by a newer fsd (`schema` above 1) would be replaced by a
 * registry rebuilt from the plan alone, and every other entry would be lost.
 *
 * @param scope The scope whose registry is checked.
 * @param env Where the scopes live.
 * @returns The reason, written to be shown as is, or `undefined`.
 */
export function registryProblem(scope: Scope, env: Env = realEnv()): string | undefined {
  const file = scopePaths(scope, env).installed;
  let text: string;
  try {
    text = readFileSync(file, 'utf8');
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === 'ENOENT' ? undefined : `${file} cannot be read`;
  }
  let data: Partial<Registry> & { schema?: unknown };
  try {
    data = JSON.parse(text) as Partial<Registry>;
  } catch {
    return `${file} is not valid JSON; fix it or remove it by hand`;
  }
  if (typeof data.schema === 'number' && data.schema > 1) {
    return `${file} was written by a newer fsd; update fsd or remove it by hand`;
  }
  if (data.schema !== 1 || typeof data.skills !== 'object' || data.skills === null) {
    return `${file} is not an fsd registry (schema 1 with skills); fix it or remove it by hand`;
  }
  return undefined;
}

export function skillState(entry: Entry | undefined, catalogVersion: string): SkillState {
  if (!entry) {
    return 'not installed';
  }
  if (!existsSync(entry.path)) {
    return 'missing';
  }
  return compareVersions(entry.version, catalogVersion) < 0 ? 'outdated' : 'up to date';
}
