import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { exists } from './fs.js';
import type { Registry } from './registry.js';
import { scopeRoot, type Env, type Scope } from './scope.js';

// The one rule fsd installs with the skills: a file Claude Code loads at the start of every session
// (bakery/bench/the-user-owns-versioning/flavor.md). `installed.json` keeps the hash of what fsd wrote, so a file the
// user wrote or edited is never changed or deleted.

/** Where the rule goes, relative to the root of the scope. */
export const RULE_FILE = '.claude/rules/versioning.md';

// Typed as string: with a literal type, the declaration file would carry the text a second time.
const ruleText: string = 'Never do versioning (git) on your own. The user decides.\n';

/** What a run does to the rule. `content` null deletes it; `expected` is what the file held when planned (null: no file). */
export interface RuleChange {
  path: string;
  expected: string | null;
  content: string | null;
}

/** The change to make, or the line that says the file is the user's; neither when there is nothing to do. */
export interface RulePlan {
  change?: RuleChange;
  kept?: string;
}

/** The path of the rule in a scope. */
export const rulePath = (scope: Scope, env: Env): string => join(scopeRoot(scope, env), RULE_FILE);

/** The hash `installed.json` keeps of the rule. */
export const ruleHash = (text: string): string => `sha256:${createHash('sha256').update(text).digest('hex')}`;

/**
 * What the rule file holds: its text, null when there is no file, undefined when it is not a file fsd can have written
 * (a link, a folder, or one that cannot be read). Never throws.
 */
export function readRule(path: string): string | null | undefined {
  const stats = exists(path);
  if (!stats) {
    return null;
  }
  try {
    return stats.isFile() ? readFileSync(path, 'utf8') : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Decides what a run does to the rule. Reads the disk only.
 *
 * @param scope The scope of the run.
 * @param env Where the scopes live.
 * @param registry The registry of the scope, before the run.
 * @param wanted True when a skill is installed after the run; false when the last one leaves.
 * @returns The change, or the line for a file that is the user's.
 */
export function planRule(scope: Scope, env: Env, registry: Registry, wanted: boolean): RulePlan {
  const path = rulePath(scope, env);
  const found = readRule(path);
  const content = wanted ? ruleText : null;
  if (found === content) {
    return {};
  }
  if (found === null) {
    return { change: { path, expected: null, content } };
  }
  if (found !== undefined && registry.rule !== undefined && ruleHash(found) === registry.rule) {
    return { change: { path, expected: found, content } };
  }
  // The same text with no hash kept: the user's own copy, which nobody changed.
  return found === ruleText ? {} : { kept: `rule kept: ${RULE_FILE} was changed` };
}
