import { existsSync, readFileSync } from 'node:fs';
import { compareVersions } from './semver.js';
import { realEnv, scopePaths, type Env, type Scope } from './scope.js';

// installed.json of a scope (SPEC 4.4): what fsd installed there. Only the run (engine/run.ts) writes it.

export interface Entry {
  scope: Scope;
  version: string;
  path: string;
  installedAt: string;
  updatedAt: string;
  // false = installed without the link in .claude/skills (an original was kept there); absent = linked.
  linked?: boolean;
}

export interface Registry {
  schema: 1;
  skills: Record<string, Entry>;
}

export type SkillState = 'not installed' | 'up to date' | 'outdated' | 'missing';

const empty = (): Registry => ({ schema: 1, skills: {} });

/**
 * Reads `installed.json` of a scope. Never throws: a missing or unreadable file is an empty registry. The `lang` of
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
    return { schema: 1, skills };
  } catch {
    return empty();
  }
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
