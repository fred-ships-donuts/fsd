import { join } from 'node:path';
import { APPROVAL_FILES, approvalMessage, approvalState, type ApprovalStage } from './approval.js';
import type { Donut, Task } from './bakery.js';
import { VERDICT, verdictOf } from './cravingCheck.js';
import { PLAN_FILE } from './donutFiles.js';
import { APPROVED, sections, unfenced } from './flavorCheck.js';
import { readTextOrNull } from './fs.js';

// The circuit of a delivery (donut closed-circuit, flavor.md): the six stages in order, the skill of each one, and whether a
// stage is closed. Every refusal of the circuit is made here, with the skill to call.

export const STAGES = ['craving', 'flavor', 'rise', 'prep', 'fry', 'taste'] as const;
export type Stage = (typeof STAGES)[number];

/** The stages as messages name them. */
export const STAGE_NAMES: Record<Stage, string> = {
  craving: 'Craving',
  flavor: 'Flavor',
  rise: 'Rise',
  prep: 'Prep',
  fry: 'Fry',
  taste: 'Taste',
};

/** The skill of a stage. */
export const skillOf = (stage: Stage): string => `fsd-${stage}`;
/** The skills of the six stages, in order. */
export const STAGE_SKILLS: readonly string[] = STAGES.map(skillOf);

const CLOSED = ['done', 'skipped'];
const isClosed = (task: Task): boolean => CLOSED.includes(task.status as string);

const textOf = (donut: Donut, file: string): string => readTextOrNull(join(donut.path, file)) ?? '';

// Whether the document carries the approval that closes its stage: of the verdicts, `smaller` sends the Craving back.
function approved(donut: Donut, stage: ApprovalStage): boolean {
  const lines = unfenced(textOf(donut, APPROVAL_FILES[stage])).map((line) => line.text);
  if (stage !== 'craving') {
    return lines.some((text) => APPROVED.test(text));
  }
  const verdict = lines.map((text) => VERDICT.exec(text)?.[1]).find((word) => word !== undefined);
  return verdict !== undefined && verdictOf(verdict) !== 'smaller';
}

// How many items the Prep delivers: the `### <n>` headings of its `## Delivery order`.
const prepItems = (donut: Donut): number =>
  sections(unfenced(textOf(donut, PLAN_FILE)))
    .get('Delivery order')
    ?.body.filter((line) => /^###\s+\d+\b/.test(line.text)).length ?? 0;

function openFry(donut: Donut): string | null {
  const call = '(call the skill fsd-fry)';
  const tasks = donut.tasks ?? [];
  const open = tasks.filter((task) => !isClosed(task));
  if (open.length > 0) {
    return `not closed: open tasks ${open.map((task) => task.label).join(', ')} ${call}`;
  }
  const items = Math.max(prepItems(donut), 1);
  return tasks.length < items ? `not closed: ${tasks.length} of ${items} items of the Prep have a task ${call}` : null;
}

/**
 * Why a stage of a donut is not closed, to be read after the name of the stage or of its file.
 *
 * @param donut A readable donut.
 * @param stage The stage; the Taste is judged by `fsd check takeout`.
 * @returns The reason with the skill to call, or null when the stage is closed.
 */
export function openReason(donut: Donut, stage: Exclude<Stage, 'taste'>): string | null {
  if (stage === 'fry') {
    return openFry(donut);
  }
  if (!approved(donut, stage)) {
    return `not closed (call the skill ${skillOf(stage)}, then fsd approve ${stage} ${donut.slug})`;
  }
  const text = textOf(donut, APPROVAL_FILES[stage]);
  return approvalMessage(stage, donut.slug, approvalState(text, stage === 'craving' ? VERDICT : APPROVED));
}

/**
 * Why a stage cannot begin: the first of the stages before it that is not closed.
 *
 * @param donut A readable donut.
 * @param stage The stage to begin.
 * @returns The message, or null when every stage before is closed.
 */
export function beforeMessage(donut: Donut, stage: Stage): string | null {
  for (const before of STAGES.slice(0, STAGES.indexOf(stage)) as Exclude<Stage, 'taste'>[]) {
    const reason = openReason(donut, before);
    if (reason !== null) {
      return `${STAGE_NAMES[before]} ${reason}`;
    }
  }
  return null;
}

/** The line that hands over to the skill of a stage. */
export const nextLine = (stage: Stage): string => `next: call the skill ${skillOf(stage)}`;
