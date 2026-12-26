import { resolve } from 'node:path';
import { defaultSkillPath } from '../core/claudeLink.js';
import { readRegistry, skillState } from '../core/registry.js';
import { planRule } from '../core/rule.js';
import { realEnv, type Env, type Scope } from '../core/scope.js';
import { addItem, addRule, emptyPlan, snapshotOf, type Plan } from './types.js';

/**
 * Removal rules (SPEC 6.8): only what the registry knows, the registered folder, our link and the entry; with the last
 * skill, the rule too.
 *
 * @param scope The scope the skills leave.
 * @param names The skills to remove.
 * @param env Where the scopes live.
 * @returns The plan: items with work, every result, and the errors found.
 */
export function planUninstall(scope: Scope, names: string[], env: Env = realEnv()): Plan {
  const plan = emptyPlan(scope, env);
  plan.label = 'remove';
  const registry = readRegistry(scope, env);
  for (const name of names) {
    const entry = registry.skills[name];
    if (!entry) {
      plan.errors.push(`skill ${name} is not installed`);
      continue;
    }
    if (resolve(entry.path) !== defaultSkillPath(scope, name, env)) {
      // A tampered registry must not make the removal delete another folder.
      plan.errors.push(`skill ${name} is registered at ${entry.path}, not at its own folder; nothing removed`);
      continue;
    }
    const missing = skillState(entry, entry.version) === 'missing';
    addItem(plan, {
      kind: 'remove',
      name,
      entry,
      expectConflicts: [],
      entrySnapshot: snapshotOf(entry),
      result: {
        name,
        action: 'remove',
        version: entry.version,
        destination: entry.path,
        ...(missing ? { note: 'folder already missing; entry cleared' } : {}),
      },
    });
  }
  // The rule leaves with the last skill.
  const removed = new Set(plan.items.map((item) => item.name));
  if (removed.size > 0 && Object.keys(registry.skills).every((name) => removed.has(name))) {
    addRule(plan, planRule(scope, env, registry, false));
  }
  return plan;
}
