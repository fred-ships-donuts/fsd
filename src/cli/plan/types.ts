import type { Config } from '../core/config.js';
import type { Entry } from '../core/registry.js';
import type { RuleChange, RulePlan } from '../core/rule.js';
import type { Env, Scope } from '../core/scope.js';

// A plan is what a planner decided after reading the disk; the engine (engine/run.ts) carries it out.

export type Action = 'install' | 'upgrade' | 'skip' | 'remove' | 'link';

// One result per skill; the wizard and the update/link commands print this.
export interface ActionResult {
  name: string;
  action: Action;
  version: string;
  destination: string;
  note?: string;
  // Set when the skill was skipped because a skill of the same name that is not ours is in the way.
  conflict?: string[];
}

export type ConflictChoice = 'keep' | 'unlinked' | 'replace';

interface ItemBase {
  name: string;
  result: ActionResult;
  // Conflict paths seen when planning; the Verify phase fails if new ones appear (SPEC 6.9).
  expectConflicts: string[];
  // JSON of the registry entry seen when planning ('' if none).
  entrySnapshot: string;
}

/** Copy a skill from the catalog (`sourceDir`) to its destination, link it and register it. */
export interface InstallItem extends ItemBase {
  kind: 'install';
  sourceDir: string;
  version: string;
  destination: string;
  link: boolean;
  replaceLink: boolean;
}

export interface RemoveItem extends ItemBase {
  kind: 'remove';
  entry: Entry;
}

export interface LinkItem extends ItemBase {
  kind: 'link';
  destination: string;
  replaceLink: boolean;
}

export type PlanItem = InstallItem | RemoveItem | LinkItem;

export type PlanLabel = 'install' | 'upgrade' | 'remove' | 'enable';

export interface Plan {
  scope: Scope;
  env: Env;
  items: PlanItem[];
  // Every result in request order, including skips that need no work.
  results: ActionResult[];
  // Problems found while planning (unknown skill, invalid version...); no work is planned for them.
  errors: string[];
  // Names the action in the failure message: `<label> failed and was undone (...)`.
  label: PlanLabel;
  ensureBase: boolean;
  config?: Config;
  // What the run does to the rule in Apply (core/rule.ts); absent: nothing.
  rule?: RuleChange;
  // Lines printed after the results when the run is done.
  notes: string[];
}

export interface PlanExtras {
  ensureBase?: boolean;
  config?: Config;
}

/**
 * A plan with no work.
 *
 * @param scope The scope of the run.
 * @param env Where the scopes live.
 * @param extras The base structure and the preferences to write with the run.
 * @returns The plan, to be filled by a planner.
 */
export function emptyPlan(scope: Scope, env: Env, extras: PlanExtras = {}): Plan {
  return {
    scope,
    env,
    items: [],
    results: [],
    errors: [],
    notes: [],
    label: 'install',
    ensureBase: extras.ensureBase ?? false,
    ...(extras.config ? { config: extras.config } : {}),
  };
}

/** Adds an item that needs work, and its result. */
export function addItem(plan: Plan, item: PlanItem): void {
  plan.items.push(item);
  plan.results.push(item.result);
}

/** Puts in the plan what was decided about the rule. */
export function addRule(plan: Plan, rule: RulePlan): void {
  if (rule.change) {
    plan.rule = rule.change;
  }
  if (rule.kept) {
    plan.notes.push(rule.kept);
  }
}

export const snapshotOf = (entry: Entry | undefined): string => (entry ? JSON.stringify(entry) : '');

/**
 * One line per result, as the CLI and the wizard print it.
 *
 * @param r The result of one skill.
 * @returns `<action>[ (<note>)] <name> <version> <destination>`.
 */
export const formatResult = (r: ActionResult): string =>
  `${r.action}${r.note ? ` (${r.note})` : ''} ${r.name} ${r.version} ${r.destination}`;
